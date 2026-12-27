// Seeds verified Indian brand rows into `public.medicine_info` so `lookup_medicine`
// returns them without waiting on openFDA. Every phrase is filtered through `terms.ts`
// (via `plainTerm`) so only approved plain names are written.
//
// Usage:
//   pnpm exec tsx --env-file=.env scripts/seed-medicine-info.ts --starter --dry-run
//   pnpm exec tsx --env-file=.env scripts/seed-medicine-info.ts --starter
//   pnpm exec tsx --env-file=.env scripts/seed-medicine-info.ts --file data/indian-brands.json
//   pnpm exec tsx --env-file=.env scripts/seed-medicine-info.ts --file data/indian-brands.csv
//
// JSON format:  [{ "name": "telma", "uses": ["high blood pressure"], "side_effects": ["dizziness"] }]
// CSV format:   name,uses,side_effects   (uses and side_effects separated by |)
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { plainTerm, type Topic } from "../lib/medicine-info/terms";

type RawRow = {
  name: string;
  uses: string[];
  side_effects: string[];
};

const STARTER_ROWS: RawRow[] = [
  { name: "montair lc", uses: ["hay fever", "asthma", "hives"], side_effects: ["drowsiness", "headache", "dry mouth", "tiredness"] },
  { name: "shelcal", uses: ["osteoporosis"], side_effects: ["constipation", "nausea", "indigestion"] },
  { name: "augmentin", uses: ["throat infection", "sinus infection", "skin infections"], side_effects: ["diarrhea", "nausea", "vomiting", "rash"] },
  { name: "ascoril", uses: ["cough", "narrowing of the airways"], side_effects: ["nausea", "vomiting", "dizziness", "headache", "palpitations"] },
  { name: "telma", uses: ["high blood pressure"], side_effects: ["dizziness", "back pain", "diarrhea", "low blood pressure"] },
];

const BATCH_SIZE = 200;

function parseList(value: string): string[] {
  return value.split("|").map((item) => item.trim()).filter(Boolean);
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; } else { inQuotes = !inQuotes; }
    } else if (ch === "," && !inQuotes) {
      out.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

function loadRowsFromFile(filePath: string): RawRow[] {
  const raw = readFileSync(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) throw new Error("JSON file must be an array of { name, uses, side_effects }");
    return parsed.map((entry) => {
      const row = entry as Record<string, unknown>;
      return {
        name: String(row.name ?? ""),
        uses: Array.isArray(row.uses) ? row.uses.map(String) : [],
        side_effects: Array.isArray(row.side_effects ?? row.sideEffects)
          ? ((row.side_effects ?? row.sideEffects) as unknown[]).map(String)
          : [],
      };
    });
  }
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const nameIdx = headers.indexOf("name");
  const usesIdx = headers.indexOf("uses");
  const sideIdx = headers.indexOf("side_effects") >= 0 ? headers.indexOf("side_effects") : headers.indexOf("sideeffects");
  if (nameIdx < 0 || usesIdx < 0) throw new Error("CSV must have at least 'name' and 'uses' columns");
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    return {
      name: cols[nameIdx] ?? "",
      uses: parseList(cols[usesIdx] ?? ""),
      side_effects: sideIdx >= 0 ? parseList(cols[sideIdx] ?? "") : [],
    };
  });
}

function filterTerms(topic: Topic, values: readonly string[]): string[] {
  const mapped = values.map((v) => plainTerm(topic, v)).filter((v): v is string => v !== null);
  return [...new Set(mapped)];
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const useStarter = args.includes("--starter");
  const fileFlag = args.indexOf("--file");
  const filePath = fileFlag >= 0 ? args[fileFlag + 1] : null;

  if (!useStarter && !filePath) {
    console.error("Usage: seed-medicine-info.ts (--starter | --file <path.json|path.csv>) [--dry-run]");
    process.exit(1);
  }

  const inputRows = [...(useStarter ? STARTER_ROWS : []), ...(filePath ? loadRowsFromFile(filePath) : [])];
  const now = new Date().toISOString();
  const validRows: Array<{ name: string; label_id: null; uses: string[]; side_effects: string[]; fetched_at: string }> = [];
  let skipped = 0;

  for (const row of inputRows) {
    const name = row.name.trim().toLowerCase();
    const uses = filterTerms("uses", row.uses);
    const side_effects = filterTerms("sideEffects", row.side_effects);
    if (!name || (!uses.length && !side_effects.length)) {
      skipped += 1;
      continue;
    }
    validRows.push({ name, label_id: null, uses, side_effects, fetched_at: now });
  }

  console.info(`seed-medicine-info: ${validRows.length} valid, ${skipped} skipped (no name or no listed terms)`);
  if (dryRun || !validRows.length) return;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let written = 0;
  for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
    const batch = validRows.slice(i, i + BATCH_SIZE);
    const { error } = await supabase.from("medicine_info").upsert(batch, { onConflict: "name" });
    if (error) {
      console.error(`seed-medicine-info: batch at ${i} failed: ${error.message}`);
      process.exit(1);
    }
    written += batch.length;
  }
  console.info(`seed-medicine-info: upserted ${written} rows into public.medicine_info`);
}

void main();
