// Which medicine a name on the paper means on an American label, by its ingredients.
// Only exact names match (R12.16): one that is merely similar is never looked up.

/** Indian or international names, and what American labels call the same ingredient. Checked by hand. */
const AMERICAN_NAMES: Readonly<Record<string, string>> = {
  paracetamol: "acetaminophen",
  salbutamol: "albuterol",
  glibenclamide: "glyburide",
  frusemide: "furosemide",
  amoxycillin: "amoxicillin",
  "clavulanic acid": "clavulanate",
  aciclovir: "acyclovir",
  cefalexin: "cephalexin",
  ciclosporin: "cyclosporine",
  rifampicin: "rifampin",
  thyroxine: "levothyroxine",
  torasemide: "torsemide",
  "acetylsalicylic acid": "aspirin",
};

/** The salt a medicine is made as. Labels name it and prescriptions often do not. */
const SALTS = [
  "hydrochloride", "sodium", "potassium", "calcium", "magnesium", "maleate", "besylate", "mesylate",
  "tartrate", "succinate", "fumarate", "phosphate", "sulfate",
] as const;
const SALTS_AS_WRITTEN: ReadonlySet<string> = new Set([...SALTS, "hcl", "besilate", "mesilate", "sulphate"]);

/** For these the salt is the medicine: calcium acetate is not calcium carbonate. */
const MINERALS: ReadonlySet<string> = new Set([
  "calcium", "magnesium", "potassium", "sodium", "zinc", "iron", "ferrous", "ferric", "aluminium", "aluminum", "lithium",
]);

const FORM_OR_STANDARD = /\b(?:tab(?:let)?s?|cap(?:sule)?s?|syp|syrup|suspension|oral|i\.?p|b\.?p|u\.?s\.?p)\b\.?/giu;
const STRENGTH = /\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|ml|gm?|iu|%)(?![a-z])(?:\s*\/\s*\d*\s*(?:ml|mg))?/giu;
/** Only medicines taken by mouth are looked up: a cream is not used for what a tablet of the same name is. */
const NOT_BY_MOUTH =
  /\b(?:inj(?:ection)?|vial|amp(?:oule)?|infusion|cream|ointment|oint|gel|lotion|shampoo|drops?|spray|inhaler|inhalation|rotacaps?|respules?|nebuli[sz]\w*|patch|suppository|pessary|mouthwash|powder)\b/iu;
const BETWEEN_INGREDIENTS = /\s*(?:\+|\/|&|,|\band\b|\bwith\b)\s*/iu;
/** Letters only, and few words: anything else is not a name, and is not sent anywhere. */
const NAME = /^[a-z]{3,}(?:[ -][a-z]+){0,2}$/u;

const isMineral = (name: string) => MINERALS.has(name.split(" ")[0]);

function withoutSalt(name: string): string {
  const words = name.split(" ");
  if (words.length < 2 || isMineral(name) || !SALTS_AS_WRITTEN.has(words[words.length - 1])) return name;
  return withoutSalt(words.slice(0, -1).join(" "));
}

function ingredient(written: string): string | null {
  const name = withoutSalt(written.replace(/\s+/gu, " ").trim());
  return NAME.test(name) ? AMERICAN_NAMES[name] ?? name : null;
}

/** The ingredients a name lists, sorted, as American labels call them. Null when any of it is not a plain name. */
export function ingredientsIn(written: string): string[] | null {
  if (NOT_BY_MOUTH.test(written)) return null;
  const names = written.toLowerCase().replace(STRENGTH, " ").replace(FORM_OR_STANDARD, " ")
    .split(BETWEEN_INGREDIENTS).map(ingredient);
  const known = names.filter((name) => name !== null);
  return known.length === names.length ? [...new Set(known)].sort() : null;
}

/** The name as it is said, since a strength in it would sound like a dose. */
export const withoutStrength = (name: string) => name.replace(STRENGTH, " ").replace(/\s+/gu, " ").trim();

export const isTakenByMouth = (form: string | null) => !form || !NOT_BY_MOUTH.test(form);

/** Every way a label may name one ingredient by itself. */
export const labelNames = (name: string): string[] =>
  (isMineral(name) ? [name] : [name, ...SALTS.map((salt) => `${name} ${salt}`)]).map((written) => written.toUpperCase());
