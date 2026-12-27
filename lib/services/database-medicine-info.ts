// What was read from medicine labels. It belongs to no user and names none.
import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/db";
import { camelKeys, check, parse, toRow } from "./database-rows";
import type { DatabaseService } from "./types";

const recordSchema = z.object({
  name: z.string(),
  labelId: z.string().nullable(),
  uses: z.array(z.string()),
  sideEffects: z.array(z.string()),
  fetchedAt: z.iso.datetime({ offset: true }).transform((time) => new Date(time).toISOString()),
});

export const supabaseMedicineInfo: Pick<DatabaseService, "findMedicineInfo" | "saveMedicineInfo"> = {
  async findMedicineInfo(name) {
    const result = await createAdminClient().from("medicine_info").select("*").eq("name", name).maybeSingle();
    check("find medicine info", result);
    return result.data ? parse("find medicine info", recordSchema, camelKeys(result.data)) : null;
  },

  async saveMedicineInfo(record) {
    check("save medicine info", await createAdminClient().from("medicine_info").upsert(toRow(record)));
  },
};
