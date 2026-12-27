import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POST as askRoute } from "@/app/api/ask/route";
import { DELETE as deleteScanRoute } from "@/app/api/scan/[id]/route";
import { GET as getShareRoute, POST as createShareRoute } from "@/app/api/scan/[id]/share/route";
import { GET as publicShareRoute } from "@/app/s/[token]/route";
import { hashSecret } from "@/lib/access";
import { fakeServices, fakes } from "@/lib/fakes";
import { state } from "@/lib/fakes/state";
import {
  clearPendingServerDelete,
  clearSavedPrescriptions,
  countDetailsToConfirm,
  getSavedPrescription,
  listPendingServerDeletes,
  listSavedPrescriptions,
  queuePendingServerDelete,
  removeSavedPrescription,
  savePrescriptionOnDevice,
  setSavedPerson,
} from "@/lib/saved/device-store";
import { buildFamilyIntro } from "@/lib/share/intro";
import { aMedicine, aPrescription } from "../contract/records";

const SECRET = "patient-device-secret";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

let tempDir: string | null = null;

beforeEach(() => {
  vi.stubEnv("NUSKHA_FAKES", "1");
  vi.stubEnv("DEMO_MODE", "0");
  vi.stubEnv("FFMPEG_PATH", "/nonexistent-ffmpeg-binary");
  fakes.reset();
});

afterEach(async () => {
  vi.useRealTimers();
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true });
    tempDir = null;
  }
});

describe("Phase 7 device prescription store", () => {
  test("saves prescriptions newest first without photos, counts confirm details, and handles offline delete queue", () => {
    const store = memoryStorage();
    const older = {
      id: "rx-older",
      secret: "sec-1",
      createdAt: "2026-12-24T10:00:00.000Z",
      person: "Mom",
      language: "en-IN" as const,
      summary: "One medicine.",
      safetyLine: "Safety line",
      medicines: [aMedicine("Aspirin")],
      clips: { aspirin: "ZmFrZQ==" },
      messages: [],
    };
    const newer = {
      ...older,
      id: "rx-newer",
      createdAt: "2026-12-25T10:00:00.000Z",
      person: null,
    };

    savePrescriptionOnDevice(older, store);
    savePrescriptionOnDevice(newer, store);

    const list = listSavedPrescriptions(store);
    expect(list.map((i) => i.id)).toEqual(["rx-newer", "rx-older"]);
    expect(countDetailsToConfirm(older.medicines)).toBe(3); // genericName, dose, otherInstructions

    const updated = setSavedPerson("rx-newer", "Aunt Meera", store);
    expect(updated?.person).toBe("Aunt Meera");
    expect(getSavedPrescription("rx-newer", store)?.person).toBe("Aunt Meera");

    queuePendingServerDelete("rx-older", "sec-1", store);
    removeSavedPrescription("rx-older", store);
    expect(listSavedPrescriptions(store).map((i) => i.id)).toEqual(["rx-newer"]);
    expect(listPendingServerDeletes(store)).toHaveLength(1);

    clearPendingServerDelete("rx-older", store);
    expect(listPendingServerDeletes(store)).toEqual([]);

    clearSavedPrescriptions(store);
    expect(listSavedPrescriptions(store)).toEqual([]);
  });
});

describe("Phase 7 ask after 24h server expiry (R7.6)", () => {
  test("answers using validated device medicine list when server copy expired", async () => {
    fakes.sarvamChatResponse({
      id: "fake-ask",
      created: 0,
      model: "sarvam-105b",
      object: "chat.completion",
      choices: [{
        index: 0,
        finish_reason: "stop",
        message: {
          role: "assistant",
          content: JSON.stringify({
            action: "answer",
            answer: "Metformin is written for 30 days.",
            medicineIndexes: [0],
          }),
        },
      }],
    });

    const medicine = aMedicine("Metformin");
    const res = await askRoute(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: {
          "x-real-ip": "203.0.113.10",
          "x-prescription-secret": SECRET,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          id: "expired-server-id",
          question: "How many days for Metformin?",
          language: "en-IN",
          medicines: [medicine],
        }),
      }),
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.kind).toBe("answer");
    expect(body.sources).toEqual([{ medicine: "Metformin", originalLine: medicine.originalLine.value }]);
  });

  test("rejects malformed device medicine payloads", async () => {
    const res = await askRoute(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: {
          "x-real-ip": "203.0.113.11",
          "x-prescription-secret": SECRET,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          id: "expired-server-id",
          question: "How many days?",
          language: "en-IN",
          medicines: [{ bad: true }],
        }),
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe("Phase 7 family audio, expiring share link, and confirmed delete", () => {
  test("builds intro without numbering for one medicine", () => {
    expect(buildFamilyIntro("Mom", 1, "en-IN")).toBe("This is Mom's prescription with one medicine.");
    expect(buildFamilyIntro("Mom", 3, "en-IN")).toBe("This is Mom's prescription with 3 medicines.");
    expect(buildFamilyIntro(null, 1, "hi-IN")).toBe("इस पर्चे में एक दवा है।");
    expect(buildFamilyIntro("அம்மா", 1, "ta-IN")).toBe("அம்மா மருந்துச் சீட்டில் ஒரு மருந்து உள்ளது.");
  });

  test("combines real WAV clips into one WAV when ffmpeg is unavailable", async () => {
    const makeWav = (pcm: number[]) => {
      const header = Buffer.alloc(44);
      header.write("RIFF", 0, "ascii");
      header.writeUInt32LE(36 + pcm.length, 4);
      header.write("WAVE", 8, "ascii");
      header.write("fmt ", 12, "ascii");
      header.writeUInt32LE(16, 16);
      header.writeUInt16LE(1, 20); // PCM
      header.writeUInt16LE(1, 22); // mono
      header.writeUInt32LE(16000, 24);
      header.writeUInt32LE(32000, 28);
      header.writeUInt16LE(2, 32);
      header.writeUInt16LE(16, 34);
      header.write("data", 36, "ascii");
      header.writeUInt32LE(pcm.length, 40);
      return Buffer.concat([header, Buffer.from(pcm)]);
    };

    const med = {
      ...aMedicine("Pantoprazole"),
      clipPath: "prescriptions/rx-wav/clip-0.wav",
      spokenSentence: "Pantoprazole 40 mg before food.",
    };
    await fakeServices.storage.save(med.clipPath, new Uint8Array(makeWav([1, 2, 3, 4])), "audio/wav");

    const rx = aPrescription({
      id: "rx-wav",
      secretHash: hashSecret(SECRET),
      language: "en-IN",
      status: "ready",
      person: "Mom",
      medicines: [med],
    });
    await fakeServices.database.savePrescription(rx);

    // Override fake speak to return valid WAV buffers for intro and safety line
    const originalSpeak = fakeServices.sarvam.speak;
    fakeServices.sarvam.speak = async (req, opts) => {
      await originalSpeak(req, opts);
      return { request_id: "wav", audios: [makeWav([5, 6]).toString("base64")] };
    };

    try {
      const res = await getShareRoute(
        new Request(`http://localhost/api/scan/${rx.id}/share`, {
          headers: { "x-real-ip": "203.0.113.19", "x-prescription-person": encodeURIComponent('"Mom"'), "x-prescription-secret": SECRET },
        }),
        { params: Promise.resolve({ id: rx.id }) },
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mode).toBe("combined");
      expect(body.filename).toBe("nuskha-prescription.wav");
      expect(body.contentType).toBe("audio/wav");
      expect(body.bytes).toBe(44 + 8); // 44-byte WAV header + 2 (intro) + 4 (med) + 2 (safety)
    } finally {
      fakeServices.sarvam.speak = originalSpeak;
    }
  });

  test("falls back to separate clips when audio stitching is unavailable", async () => {
    const med = { ...aMedicine("Pantoprazole"), spokenSentence: "Pantoprazole 40 mg before food." };
    const rx = aPrescription({
      secretHash: hashSecret(SECRET),
      language: "en-IN",
      status: "ready",
      person: "Mom",
      medicines: [med],
    });
    await fakeServices.database.savePrescription(rx);

    const res = await getShareRoute(
      new Request(`http://localhost/api/scan/${rx.id}/share`, {
        headers: { "x-real-ip": "203.0.113.12", "x-prescription-secret": SECRET },
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mode).toBe("separate");
    expect(body.clips).toHaveLength(3); // Intro, Pantoprazole, Safety line
  });

  test("creates combined M4A share link, serves noindex player without names, expires at 48h, and deletes immediately", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T12:00:00.000Z"));

    tempDir = await mkdtemp(join(tmpdir(), "fake-ffmpeg-"));
    const fakeFfmpeg = join(tempDir, "ffmpeg");
    await writeFile(
      fakeFfmpeg,
      "#!/bin/sh\nout=\"\"\nfor arg in \"$@\"; do out=\"$arg\"; done\nprintf 'fake-m4a-bytes' > \"$out\"\n",
      "utf8",
    );
    await chmod(fakeFfmpeg, 0o755);
    vi.stubEnv("FFMPEG_PATH", fakeFfmpeg);

    const med = {
      ...aMedicine("Metformin"),
      clipPath: "prescriptions/rx-share/clip-0.wav",
      spokenSentence: "Metformin 500 mg after food.",
    };
    await fakeServices.storage.save(med.clipPath, new Uint8Array(Buffer.from("fake-wav-data")), "audio/wav");

    const rx = aPrescription({
      id: "rx-share",
      secretHash: hashSecret(SECRET),
      language: "en-IN",
      status: "ready",
      person: "Dad",
      photoPath: "prescriptions/rx-share/photo.jpg",
      medicines: [med],
    });
    await fakeServices.storage.save(rx.photoPath!, new Uint8Array(Buffer.from("fake-jpg")), "image/jpeg");
    await fakeServices.database.savePrescription(rx);

    // Create share link
    const createRes = await createShareRoute(
      new Request(`http://localhost/api/scan/${rx.id}/share`, {
        method: "POST",
        headers: {
          "x-real-ip": "203.0.113.13",
          "x-prescription-secret": SECRET,
          "content-type": "application/json",
        },
        body: JSON.stringify({ person: "Dad" }),
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(createRes.status).toBe(200);
    const created = await createRes.json();
    expect(created.mode).toBe("combined");
    expect(created.filename).toBe("nuskha-prescription.m4a");
    expect(created.token.length).toBeGreaterThanOrEqual(22);

    // Public player page: noindex, safety line, expiry, and NO patient/medicine names
    const pageRes = await publicShareRoute(
      new Request(`http://localhost/s/${created.token}`),
      { params: Promise.resolve({ token: created.token }) },
    );
    expect(pageRes.status).toBe(200);
    expect(pageRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const html = await pageRes.text();
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).toContain("<audio controls");
    expect(html).toContain(rx.safetyLine!);
    expect(html).not.toContain("Dad");
    expect(html).not.toContain("Metformin");

    // Audio stream works
    const audioRes = await publicShareRoute(
      new Request(`http://localhost/s/${created.token}?audio=1`),
      { params: Promise.resolve({ token: created.token }) },
    );
    expect(audioRes.status).toBe(200);
    expect(audioRes.headers.get("Content-Type")).toBe("audio/mp4");

    // Changing one character of the share token shows nothing
    const tamperedToken = `${created.token.slice(0, -1)}${created.token.endsWith("a") ? "b" : "a"}`;
    const tamperedRes = await publicShareRoute(
      new Request(`http://localhost/s/${tamperedToken}`),
      { params: Promise.resolve({ token: tamperedToken }) },
    );
    expect(tamperedRes.status).toBe(404);

    // Wrong secret on DELETE shows nothing and leaves data intact
    const wrongDelete = await deleteScanRoute(
      new Request(`http://localhost/api/scan/${rx.id}`, {
        method: "DELETE",
        headers: { "x-real-ip": "203.0.113.14", "x-prescription-secret": "wrong-secret" },
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(wrongDelete.status).toBe(404);

    // Advance 48h + 1s -> share link expires and file is deleted
    vi.advanceTimersByTime(48 * 60 * 60 * 1000 + 1000);
    const expiredRes = await publicShareRoute(
      new Request(`http://localhost/s/${created.token}`),
      { params: Promise.resolve({ token: created.token }) },
    );
    expect(expiredRes.status).toBe(410);
    expect(await expiredRes.text()).toContain("This link has expired");

    // Re-create share link and test immediate deletion via DELETE /api/scan/[id]
    const createAgain = await createShareRoute(
      new Request(`http://localhost/api/scan/${rx.id}/share`, {
        method: "POST",
        headers: { "x-real-ip": "203.0.113.15", "x-prescription-secret": SECRET },
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    const { token: token2 } = await createAgain.json();

    const delRes = await deleteScanRoute(
      new Request(`http://localhost/api/scan/${rx.id}`, {
        method: "DELETE",
        headers: { "x-real-ip": "203.0.113.16", "x-prescription-secret": SECRET },
      }),
      { params: Promise.resolve({ id: rx.id }) },
    );
    expect(delRes.status).toBe(200);
    expect(await fakeServices.database.findPrescription(rx.id)).toBeNull();
    expect(state.files.size).toBe(0);

    const afterDeleteShare = await publicShareRoute(
      new Request(`http://localhost/s/${token2}`),
      { params: Promise.resolve({ token: token2 }) },
    );
    expect(afterDeleteShare.status).toBe(404);
  });
});
