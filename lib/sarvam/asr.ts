export type Transcription = { text: string };

// TODO: Transcribe with saaras:v4 and the supplied keyterms.
export async function transcribe(_audio: Blob, _keyterms: string[] = []): Promise<Transcription> {
  throw new Error('TODO: implement Sarvam ASR');
}
