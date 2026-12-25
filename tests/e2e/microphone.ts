import type { Page } from "@playwright/test";

type Mic = {
  /** While true, the phone refuses the microphone. */
  refused: boolean;
  /** How loud the voice is, 0 to 1. */
  loudness: number;
  /** Tracks still being recorded from. */
  open: number;
};

/** A stand-in for the phone's microphone, recorder and level meter. */
export async function fakeMicrophone(page: Page, { refused = false } = {}) {
  await page.addInitScript((refused) => {
    const mic: Mic = { refused, loudness: 0, open: 0 };
    (window as unknown as { mic: Mic }).mic = mic;
    class MockRecorder {
      state = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["voice"]) });
        this.onstop?.();
      }
    }
    class MockAudioContext {
      createAnalyser() {
        return {
          fftSize: 256,
          getByteTimeDomainData: (samples: Uint8Array) => samples.fill(128 + Math.round(mic.loudness * 40)),
        };
      }
      createMediaStreamSource() {
        return { connect() {} };
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }
    const track = () => {
      mic.open += 1;
      let live = true;
      return {
        stop() {
          if (live) mic.open -= 1;
          live = false;
        },
      };
    };
    const getUserMedia = () => {
      if (mic.refused) return Promise.reject(new DOMException("refused", "NotAllowedError"));
      const tracks = [track()];
      return Promise.resolve({ getTracks: () => tracks });
    };
    Object.defineProperty(window, "MediaRecorder", { value: MockRecorder });
    Object.defineProperty(window, "AudioContext", { value: MockAudioContext });
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia } });
  }, refused);

  const set = (change: Partial<Mic>) =>
    page.evaluate((change) => Object.assign((window as unknown as { mic: Mic }).mic, change), change);
  return {
    set,
    open: () => page.evaluate(() => (window as unknown as { mic: Mic }).mic.open),
  };
}
