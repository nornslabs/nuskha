import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import type { PreparedDocument } from './types';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;
const MAX_LONG_SIDE = 1_600;

export class ScanInputError extends Error {
  constructor(readonly code: 'file_too_large' | 'unsupported_file' | 'invalid_image' | 'invalid_pdf') {
    super(code);
    this.name = 'ScanInputError';
  }
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, i) => bytes[i] === byte);
}

function isWebp(bytes: Uint8Array): boolean {
  return bytes.length >= 12 &&
    Buffer.from(bytes.subarray(0, 4)).toString('ascii') === 'RIFF' &&
    Buffer.from(bytes.subarray(8, 12)).toString('ascii') === 'WEBP';
}

function isPdf(bytes: Uint8Array): boolean {
  return Buffer.from(bytes.subarray(0, 5)).toString('ascii') === '%PDF-';
}

async function prepareImage(bytes: Uint8Array): Promise<PreparedDocument> {
  try {
    const data = await sharp(Buffer.from(bytes), {
      failOn: 'error',
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .rotate()
      .resize({ width: MAX_LONG_SIDE, height: MAX_LONG_SIDE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
    return { data, contentType: 'image/jpeg', firstPageOnly: false };
  } catch {
    throw new ScanInputError('invalid_image');
  }
}

async function preparePdf(bytes: Uint8Array): Promise<PreparedDocument> {
  try {
    const source = await PDFDocument.load(bytes, { updateMetadata: false });
    if (source.getPageCount() < 1) throw new Error('empty_pdf');
    const firstPage = await PDFDocument.create();
    const [page] = await firstPage.copyPages(source, [0]);
    firstPage.addPage(page);
    const saved = await firstPage.save({ useObjectStreams: false });
    const data = new Uint8Array(saved.length);
    data.set(saved);
    return {
      data,
      contentType: 'application/pdf',
      firstPageOnly: true,
    };
  } catch {
    throw new ScanInputError('invalid_pdf');
  }
}

/** Resize/orient images and strip metadata; PDFs are reduced to page one. */
export async function prepareDocument(file: File): Promise<PreparedDocument> {
  if (file.size < 1) throw new ScanInputError('unsupported_file');
  if (file.size > MAX_UPLOAD_BYTES) throw new ScanInputError('file_too_large');

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isJpeg(bytes) || isPng(bytes) || isWebp(bytes)) return prepareImage(bytes);
  if (isPdf(bytes)) return preparePdf(bytes);
  throw new ScanInputError('unsupported_file');
}

export const scanUploadLimitBytes = MAX_UPLOAD_BYTES;
