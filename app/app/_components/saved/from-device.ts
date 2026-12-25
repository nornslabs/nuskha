import type { SavedPrescription } from "@/lib/records";
import type { DeviceSavedPrescription } from "@/lib/saved/device-store";

/** A prescription kept on the phone, in the shape the list draws. */
export function toListItem(item: DeviceSavedPrescription): SavedPrescription {
  const { id, createdAt, person, language, medicines, summary, safetyLine, messages } = item;
  return {
    id, createdAt, person, language, medicines, summary, safetyLine, messages,
    explanationSummary: summary,
    status: "ready",
    notSurePrescription: item.notSurePrescription ?? false,
    // Neither the photo nor the server's hash of the secret is kept on the phone.
    photoPath: null,
    secretHash: "",
  };
}
