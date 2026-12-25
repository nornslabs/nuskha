// The copy of a prescription kept on the phone, to and from an explanation.
import { getSavedPrescription, savePrescriptionOnDevice, type DeviceSavedPrescription } from "@/lib/saved/device-store";
import type * as api from "../scan-api";

/** Keeps an explained prescription on the phone. Reading it again keeps its name and date. */
export function keepOnDevice({ id, secret }: api.Scan, result: api.Explanation): DeviceSavedPrescription[] {
  const known = getSavedPrescription(id);
  return savePrescriptionOnDevice({
    id,
    secret,
    createdAt: known?.createdAt ?? new Date().toISOString(),
    person: known?.person ?? null,
    language: result.language,
    summary: result.summary,
    safetyLine: result.safetyLine,
    medicines: result.medicines,
    notSurePrescription: result.notSurePrescription,
    partial: result.partial,
    clips: {},
    messages: [],
  });
}

/** A saved copy, as the explanation it was saved from. */
export function explanationOf(item: DeviceSavedPrescription): api.Explanation {
  return {
    language: item.language,
    summary: item.summary ?? "",
    safetyLine: item.safetyLine,
    medicines: item.medicines,
    notSurePrescription: item.notSurePrescription ?? false,
    partial: item.partial ?? false,
  };
}
