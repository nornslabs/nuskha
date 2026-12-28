// Encrypted per-user patient & family phone numbers stored on `prefs` (RLS: auth.uid() = user_id).
// Raw phone numbers never leave the server; clients receive masked values (`••••1234`) only.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decryptPhone, encryptPhone, maskEncryptedPhone, normalizePhone } from "@/lib/calls/crypto";

export type UserPhoneStatus = {
  patientPhoneMasked: string | null;
  familyPhoneMasked: string | null;
  hasPatientPhone: boolean;
  hasFamilyPhone: boolean;
  onboarded: boolean;
};

export type DecryptedUserPhones = {
  patientPhone: string | null;
  familyPhone: string | null;
};

export type SaveUserPhonesInput = {
  patientPhone?: string | null;
  familyPhone?: string | null;
  skip?: boolean;
};

type FakePhoneRow = {
  patientPhoneEncrypted: string | null;
  familyPhoneEncrypted: string | null;
  onboarded: boolean;
};

const fakePhones = new Map<string, FakePhoneRow>();

export function resetFakeUserPhones(): void {
  fakePhones.clear();
}

const isFakeMode = () => process.env.NUSKHA_FAKES === "1";

let cachedClient: SupabaseClient | null = null;
function supabase(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  cachedClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cachedClient;
}

const EMPTY_STATUS: UserPhoneStatus = {
  patientPhoneMasked: null,
  familyPhoneMasked: null,
  hasPatientPhone: false,
  hasFamilyPhone: false,
  onboarded: false,
};

function toStatus(row: FakePhoneRow | null): UserPhoneStatus {
  if (!row) return EMPTY_STATUS;
  const patientPhoneMasked = maskEncryptedPhone(row.patientPhoneEncrypted);
  const familyPhoneMasked = maskEncryptedPhone(row.familyPhoneEncrypted);
  return {
    patientPhoneMasked,
    familyPhoneMasked,
    hasPatientPhone: Boolean(row.patientPhoneEncrypted),
    hasFamilyPhone: Boolean(row.familyPhoneEncrypted),
    onboarded: row.onboarded,
  };
}

async function readRow(userId: string): Promise<FakePhoneRow | null> {
  if (!userId) return null;
  if (isFakeMode()) return fakePhones.get(userId) ?? null;

  const { data, error } = await supabase()
    .from("prefs")
    .select("patient_phone_encrypted, family_phone_encrypted, phones_onboarded")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    patientPhoneEncrypted: (data.patient_phone_encrypted as string | null) ?? null,
    familyPhoneEncrypted: (data.family_phone_encrypted as string | null) ?? null,
    onboarded: Boolean(data.phones_onboarded),
  };
}

export async function getUserPhoneStatus(userId: string): Promise<UserPhoneStatus> {
  const row = await readRow(userId);
  return toStatus(row);
}

export async function getUserPhonesDecrypted(userId: string | null | undefined): Promise<DecryptedUserPhones> {
  if (!userId) return { patientPhone: null, familyPhone: null };
  const row = await readRow(userId);
  if (!row) return { patientPhone: null, familyPhone: null };
  const safeDecrypt = (payload: string | null) => {
    if (!payload) return null;
    try {
      return decryptPhone(payload);
    } catch {
      return null;
    }
  };
  return {
    patientPhone: safeDecrypt(row.patientPhoneEncrypted),
    familyPhone: safeDecrypt(row.familyPhoneEncrypted),
  };
}

export class InvalidPhoneError extends Error {
  constructor(public readonly field: "patientPhone" | "familyPhone") {
    super(`invalid_${field}`);
  }
}

export async function saveUserPhones(userId: string, input: SaveUserPhonesInput): Promise<UserPhoneStatus> {
  const existing = (await readRow(userId)) ?? {
    patientPhoneEncrypted: null,
    familyPhoneEncrypted: null,
    onboarded: false,
  };

  let patientPhoneEncrypted = existing.patientPhoneEncrypted;
  if (input.patientPhone !== undefined) {
    if (input.patientPhone === null || input.patientPhone.trim() === "") {
      patientPhoneEncrypted = null;
    } else {
      const normalized = normalizePhone(input.patientPhone);
      if (!normalized) throw new InvalidPhoneError("patientPhone");
      patientPhoneEncrypted = encryptPhone(normalized);
    }
  }

  let familyPhoneEncrypted = existing.familyPhoneEncrypted;
  if (input.familyPhone !== undefined) {
    if (input.familyPhone === null || input.familyPhone.trim() === "") {
      familyPhoneEncrypted = null;
    } else {
      const normalized = normalizePhone(input.familyPhone);
      if (!normalized) throw new InvalidPhoneError("familyPhone");
      familyPhoneEncrypted = encryptPhone(normalized);
    }
  }

  const next: FakePhoneRow = {
    patientPhoneEncrypted,
    familyPhoneEncrypted,
    onboarded: true,
  };

  if (isFakeMode()) {
    fakePhones.set(userId, next);
    return toStatus(next);
  }

  const { error } = await supabase()
    .from("prefs")
    .upsert(
      {
        user_id: userId,
        patient_phone_encrypted: next.patientPhoneEncrypted,
        family_phone_encrypted: next.familyPhoneEncrypted,
        phones_onboarded: next.onboarded,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  if (error) throw new Error(`prefs phone upsert failed: ${error.message}`);
  return toStatus(next);
}
