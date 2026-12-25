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

// Strict objects, and numbered photo names, leave no place for a person's or clinic's name.
const labelsSchema = z.strictObject({
  prescriptions: z
    .array(
      z.strictObject({
        photo: z.string().regex(/^rx-\d+\.(jpe?g|png|webp|pdf)$/i, "name the photo like rx-01.jpg"),
        language: languageSchema.default("en-IN"),
        medicines: z.array(medicineLabel).min(1),
      }),
    )
    .min(1),
});

export type MedicineLabel = z.infer<typeof medicineLabel>;
export type Labels = z.infer<typeof labelsSchema>;

export function parseLabels(json: string): Labels {
  return labelsSchema.parse(JSON.parse(json));
}

export async function loadLabels(dir: string): Promise<Labels> {
  return parseLabels(await readFile(join(dir, "labels.json"), "utf8"));
}
