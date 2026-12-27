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
  "potassium clavulanate": "clavulanate potassium",
};

/**
 * The salt a medicine is made as. A label must have the one the paper names, since
 * metoprolol succinate and metoprolol tartrate are not for all of the same things.
 */
const SALTS: Readonly<Record<string, string>> = {
  ...Object.fromEntries([
    "hydrochloride", "sodium", "potassium", "calcium", "magnesium", "maleate", "besylate", "mesylate",
    "tartrate", "succinate", "fumarate", "phosphate", "sulfate", "oxalate", "bisulfate", "citrate", "hyclate", "dihydrochloride", "medoxomil",
  ].map((salt) => [salt, salt])),
  hcl: "hydrochloride", besilate: "besylate", mesilate: "mesylate", sulphate: "sulfate", bisulphate: "bisulfate",
};
const HOW_MUCH_WATER = /\b(?:mono|di|tri)hydrate\b|\banhydrous\b/giu;

/** For these the salt is the medicine: calcium acetate is not calcium carbonate. */
const MINERALS: ReadonlySet<string> = new Set([
  "calcium", "magnesium", "potassium", "sodium", "zinc", "iron", "ferrous", "ferric", "aluminium", "aluminum", "lithium",
]);

// Not "MR", which also stands for a second ingredient.
const FORM_OR_STANDARD = /\b(?:[sxec]r|xl|tab(?:let)?s?|cap(?:sule)?s?|syp|syrup|suspension|oral|i\.?p|b\.?p|u\.?s\.?p)\b\.?/giu;
const STRENGTH = /\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|ml|gm?|iu|%)(?![a-z])(?:\s*\/\s*\d*\s*(?:ml|mg))?/giu;
/** "Metformin 500". Not the 12 of B12, which is part of the name. */
const BARE_NUMBER = /(?<![\p{L}\p{N}.-])\d+(?:\.\d+)?(?![\p{L}\p{N}])/gu;
/** "40/12.5": the strengths of two ingredients. "250 mg/5 ml" is that of one. */
const SEVERAL_STRENGTHS = /\d+(?:\.\d+)?\s*(?:mg)?(?:\s*[/+]\s*\d+(?:\.\d+)?\s*(?:mg)?(?!\s*(?:ml|\d|\.)))+/giu;
/** Only medicines taken by mouth are looked up: a cream is not used for what a tablet of the same name is. */
const NOT_BY_MOUTH =
  /\b(?:inj(?:ection)?|vial|amp(?:oule)?|infusion|cream|ointment|oint|gel|lotion|shampoo|drops?|spray|inhaler|inhalation|rotacaps?|respules?|nebuli[sz]\w*|patch|suppository|pessary|mouthwash|powder)\b/iu;
const BETWEEN_INGREDIENTS = /\s*(?:\+|\/|&|,|\band\b|\bwith\b|\bplus\b)\s*/iu;
/** Letters only, and few words: anything else is not a name, and is not sent anywhere. */
const NAME = /^[a-z]{3,}(?:[ -][a-z]+){0,2}$/u;

const isMineral = (name: string) => MINERALS.has(name.split(" ")[0]);

/** The name and the salt, if it ends in one: "metoprolol" and "succinate". */
function partsOf(name: string): { base: string; salt: string | null } {
  const words = name.split(" ");
  const salt = words.length > 1 && !isMineral(name) ? SALTS[words[words.length - 1]] : undefined;
  return salt ? { base: words.slice(0, -1).join(" "), salt } : { base: name, salt: null };
}

/** The ingredient without its salt. */
export const baseOf = (ingredient: string): string => partsOf(ingredient).base;
export const hasSalt = (ingredient: string): boolean => partsOf(ingredient).salt !== null;

function ingredient(written: string): string | null {
  const name = written.replace(/\s+/gu, " ").trim();
  if (AMERICAN_NAMES[name]) return AMERICAN_NAMES[name];
  const { base, salt } = partsOf(name);
  if (!NAME.test(base)) return null;
  return [AMERICAN_NAMES[base] ?? base, salt].filter(Boolean).join(" ");
}

/** How many strengths are written side by side, or 0 for none or one. */
export const strengthsIn = (written: string): number =>
  Math.max(0, ...[...written.matchAll(SEVERAL_STRENGTHS)].map(([several]) => several.split(/[/+]/u).length));

/** The name alone, as written: no strength, form or other number. */
export const withoutStrength = (written: string): string =>
  [SEVERAL_STRENGTHS, STRENGTH, BARE_NUMBER, FORM_OR_STANDARD, /\(\s*\)/gu, HOW_MUCH_WATER]
    .reduce((left, extra) => left.replace(extra, " "), written)
    .replace(/\s+/gu, " ").replace(/^[\s.,+/-]+|[\s.,+/-]+$/gu, "");

/**
 * The ingredients a name lists, sorted, as American labels call them, each with its
 * salt if that is written. Null when any of it is not a plain name, and when it gives
 * more strengths than ingredients, which means that one was left out.
 */
export function ingredientsIn(written: string): string[] | null {
  if (NOT_BY_MOUTH.test(written)) return null;
  const names = withoutStrength(written.toLowerCase()).split(BETWEEN_INGREDIENTS).map(ingredient);
  const known = names.filter((name) => name !== null);
  if (known.length !== names.length || strengthsIn(written) > known.length) return null;
  return [...new Set(known)].sort();
}

export const isTakenByMouth = (form: string | null) => !form || !NOT_BY_MOUTH.test(form);

/** Every way a label may name one ingredient by itself. */
export const labelNames = (name: string): string[] =>
  (isMineral(name) ? [name] : [name, ...[...new Set(Object.values(SALTS))].map((salt) => `${name} ${salt}`)])
    .map((written) => written.toUpperCase());

/** Whether a label for these ingredients is for exactly the wanted ones, in the salts that are wanted. */
export function isSameMedicine(wanted: readonly string[], names: readonly string[], substances: readonly string[]): boolean {
  const bases = (ingredients: readonly string[]) => ingredients.map(baseOf).sort().join("+");
  const listed = names.map(ingredientsIn);
  if (!listed.every((one) => one !== null && bases(one) === bases(wanted))) return false;
  const written = new Set([...names, ...substances].flatMap((name) => ingredientsIn(name) ?? []));
  return wanted.every((ingredient) => !hasSalt(ingredient) || written.has(ingredient));
}
