// Sample audio: a second of silence, as a WAV, for data that no server can speak.
const RATE = 8000;
const HEADER = 44;

export function silentWav(): Blob {
  const view = new DataView(new ArrayBuffer(HEADER + RATE));
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, HEADER - 8 + RATE, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE, true); // bytes a second
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // bits a sample
  text(36, "data");
  view.setUint32(40, RATE, true);
  new Uint8Array(view.buffer, HEADER).fill(128);
  return new Blob([view], { type: "audio/wav" });
}

export const silentClip = () => Promise.resolve(silentWav());
