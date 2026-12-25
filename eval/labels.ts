import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { languageSchema } from "@/lib/records";

/** Nothing is written on the paper for this. */
export const NOT_WRITTEN = "";
/** Something is written, but the person labelling cannot read it either. */
export const UNREADABLE = "?";

const unknown = z.enum([NOT_WRITTEN, UNREADABLE]);

const medicineLabel = z.strictObject({
  name: z.string().min(1),
  strength: z.string(),
  /** Morning-noon-night amounts, a count a day, "sos", or one of the two above. */
  timesADay: z.union([z.number().positive(), z.literal("sos"), z.string().regex(/^\d+(\/\d+)?(-\d+(\/\d+)?){2}$/), unknown]),
  food: z.string(),
  days: z.union([z.number().int().positive(), unknown]),
});

const photoName = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}-\\d+\\.(jpe?g|png|webp|pdf)$`, "i"), `name the photo like ${prefix}-01.jpg`);

// Strict objects, and numbered photo names, leave no place for a person's or clinic's name.
const labelsSchema = z.strictObject({
  prescriptions: z
    .array(
      z.strictObject({
        photo: photoName("rx"),
        language: languageSchema.default("en-IN"),
        medicines: z.array(medicineLabel).min(1),
      }),
    )
    .min(1),
  // Only the gate sees these, so there is nothing to label but what each is.
  bills: z.array(photoName("bill")).default([]),
  labReports: z.array(photoName("lab")).default([]),
  junk: z.array(photoName("junk")).default([]),
});

export type MedicineLabel = z.infer<typeof medicineLabel>;
export type Labels = z.infer<typeof labelsSchema>;

export function parseLabels(json: string): Labels {
  return labelsSchema.parse(JSON.parse(json));
}

/** Every photo is opened before the first call, so a typing slip costs no credits. */
export async function loadLabels(dir: string): Promise<Labels> {
  const labels = parseLabels(await readFile(join(dir, "labels.json"), "utf8"));
  const photos = [...labels.prescriptions.map(({ photo }) => photo), ...labels.bills, ...labels.labReports, ...labels.junk];
  await Promise.all(photos.map((photo) => readFile(join(dir, photo))));
  return labels;
}
