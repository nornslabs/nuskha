export type SpeechOptions = { language: string; text: string };

// TODO: Speak with bulbul:v4-flash and cache audio on disk.
export async function speak(_options: SpeechOptions): Promise<Buffer> {
  throw new Error('TODO: implement Sarvam TTS');
}
