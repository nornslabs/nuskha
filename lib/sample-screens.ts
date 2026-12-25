import sample from "@/fixtures/demo-result.json";
import { savedPrescriptionSchema } from "@/lib/records";

const sampleSchema = savedPrescriptionSchema.omit({
  secretHash: true,
  photoPath: true,
});

export const SAMPLE_PRESCRIPTION = sampleSchema.parse(sample);

export type TestScreenId = "language" | "home" | "medicines";

export type TestScreenEntry = {
  id: TestScreenId;
  title: string;
  description: string;
};

/**
 * Shared registry of screens for the Phase 3 test menu (#74).
 * Later Phase 3 tickets append their screens and states here.
 */
export const SAMPLE_SCREENS: readonly TestScreenEntry[] = [
  {
    id: "language",
    title: "Language",
    description: "11 languages with native scripts and English preselected",
  },
  {
    id: "home",
    title: "Home",
    description: "Take photo, Upload, and safety line",
  },
  {
    id: "medicines",
    title: "Medicines (sample)",
    description: `${SAMPLE_PRESCRIPTION.medicines.length} sample medicines with explanation`,
  },
];
