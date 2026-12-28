import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getPhones, PUT as putPhones } from "@/app/api/auth/phones/route";
import { getUserPhonesDecrypted, resetFakeUserPhones } from "@/lib/auth/phones";

const getSessionUser = vi.fn();

vi.mock("@/lib/auth/session", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/session")>("@/lib/auth/session");
  return {
    ...actual,
    getSessionUser: (...args: unknown[]) => getSessionUser(...args),
  };
});

describe("Auth phone numbers API", () => {
  beforeEach(() => {
    process.env.NUSKHA_FAKES = "1";
    resetFakeUserPhones();
    getSessionUser.mockReset();
  });

  it("rejects unauthenticated requests", async () => {
    getSessionUser.mockResolvedValue(null);
    expect((await getPhones(new Request("http://localhost/api/auth/phones"))).status).toBe(401);
    expect(
      (
        await putPhones(
          new Request("http://localhost/api/auth/phones", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ patientPhone: "9876543210" }),
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("validates, encrypts, masks, and normalizes 10-digit Indian phone numbers", async () => {
    getSessionUser.mockResolvedValue({ id: "user-1", email: "one@example.com" });

    const bad = await putPhones(
      new Request("http://localhost/api/auth/phones", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ patientPhone: "123" }),
      }),
    );
    expect(bad.status).toBe(400);

    const saved = await putPhones(
      new Request("http://localhost/api/auth/phones", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ patientPhone: "9876543210", familyPhone: "+91 91234 56789" }),
      }),
    );
    expect(saved.status).toBe(200);
    const json = await saved.json();
    expect(json).toEqual({
      patientPhoneMasked: "••••3210",
      familyPhoneMasked: "••••6789",
      hasPatientPhone: true,
      hasFamilyPhone: true,
      onboarded: true,
    });

    // Server-only helper decrypts the normalized E.164 values for outbound calls.
    const decrypted = await getUserPhonesDecrypted("user-1");
    expect(decrypted).toEqual({
      patientPhone: "+919876543210",
      familyPhone: "+919123456789",
    });
  });

  it("isolates phone numbers strictly per userId and supports skip onboarding", async () => {
    getSessionUser.mockResolvedValue({ id: "user-a", email: "a@example.com" });
    await putPhones(
      new Request("http://localhost/api/auth/phones", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ patientPhone: "9876543210" }),
      }),
    );

    getSessionUser.mockResolvedValue({ id: "user-b", email: "b@example.com" });
    const bGet = await (await getPhones(new Request("http://localhost/api/auth/phones"))).json();
    expect(bGet).toEqual({
      patientPhoneMasked: null,
      familyPhoneMasked: null,
      hasPatientPhone: false,
      hasFamilyPhone: false,
      onboarded: false,
    });

    const bSkip = await (
      await putPhones(
        new Request("http://localhost/api/auth/phones", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ skip: true }),
        }),
      )
    ).json();
    expect(bSkip.onboarded).toBe(true);
    expect(bSkip.hasPatientPhone).toBe(false);
  });
});
