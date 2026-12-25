export type DocumentClassification = { category: string; confidence: number };
export type ExtractedDocument = Record<string, unknown>;

// TODO: Submit, poll, and return the document classification.
export async function classify(_document: Blob): Promise<DocumentClassification> {
  throw new Error('TODO: implement Sarvam DocAI classify');
}

// TODO: Submit, poll, and return the extracted document data.
export async function extract(_document: Blob): Promise<ExtractedDocument> {
  throw new Error('TODO: implement Sarvam DocAI extract');
}
