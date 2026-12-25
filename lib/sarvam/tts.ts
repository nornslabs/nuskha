export type SpeechOptions = { language: string; text: string };

// TODO: Speak with bulbul:v4-flash and cache clips in file storage.
export async function speak(_options: SpeechOptions): Promise<Buffer> {
  throw new Error('TODO: implement Sarvam TTS');
}
