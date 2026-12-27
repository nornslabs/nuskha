// Common Indian brand names mapped to their generic ingredient(s), sorted and using
// American (openFDA) names where they differ. Checked by hand.
// When a prescription lists only a brand name (e.g. "Telma", "Augmentin"), resolving
// it here lets `lookup.ts` fetch the official generic label and share its cache entry.

const INDIAN_BRAND_INGREDIENTS: Readonly<Record<string, readonly string[]>> = {
  // Antibiotics / antivirals / antifungals
  augmentin: ["amoxicillin", "clavulanate"],
  azee: ["azithromycin"],
  azithral: ["azithromycin"],
  ciplox: ["ciprofloxacin"],
  clavam: ["amoxicillin", "clavulanate"],
  flagyl: ["metronidazole"],
  forcan: ["fluconazole"],
  moxikind: ["amoxicillin"],
  norflox: ["norfloxacin"],
  taxim: ["cefixime"],
  zifi: ["cefixime"],
  zovirax: ["acyclovir"],

  // Blood pressure & heart
  aldactone: ["spironolactone"],
  amlokind: ["amlodipine"],
  amlong: ["amlodipine"],
  atorva: ["atorvastatin"],
  betaloc: ["metoprolol"],
  cardace: ["ramipril"],
  clopilet: ["clopidogrel"],
  clopitab: ["clopidogrel"],
  concor: ["bisoprolol"],
  crestor: ["rosuvastatin"],
  deplatt: ["clopidogrel"],
  ecosprin: ["aspirin"],
  lanoxin: ["digoxin"],
  lasix: ["furosemide"],
  lipitor: ["atorvastatin"],
  losar: ["losartan"],
  metolar: ["metoprolol"],
  rosuvas: ["rosuvastatin"],
  stamlo: ["amlodipine"],
  storvas: ["atorvastatin"],
  telma: ["telmisartan"],
  warf: ["warfarin"],

  // Diabetes
  amaryl: ["glimepiride"],
  galvus: ["vildagliptin"],
  glimestar: ["glimepiride"],
  gluconorm: ["metformin"],
  glycomet: ["metformin"],
  glyciphage: ["metformin"],
  jalra: ["vildagliptin"],
  januvia: ["sitagliptin"],
  janumet: ["metformin", "sitagliptin"],

  // Pain, fever, inflammation
  brufen: ["ibuprofen"],
  calpol: ["acetaminophen"],
  combiflam: ["acetaminophen", "ibuprofen"],
  crocin: ["acetaminophen"],
  disprin: ["aspirin"],
  dolo: ["acetaminophen"],
  meftal: ["mefenamic acid"],
  saridon: ["acetaminophen"],
  ultracet: ["acetaminophen", "tramadol"],
  voveran: ["diclofenac"],
  zerodol: ["aceclofenac"],

  // Allergy, cough, respiratory
  allegra: ["fexofenadine"],
  ascoril: ["ambroxol", "guaifenesin", "levosalbutamol"],
  asthalin: ["albuterol"],
  avil: ["pheniramine"],
  cetzine: ["cetirizine"],
  deriphyllin: ["theophylline"],
  levocet: ["levocetirizine"],
  montair: ["montelukast"],
  "montair lc": ["levocetirizine", "montelukast"],

  // Stomach / acid / nausea
  aciloc: ["ranitidine"],
  domstal: ["domperidone"],
  emeset: ["ondansetron"],
  nexium: ["esomeprazole"],
  omez: ["omeprazole"],
  pantocid: ["pantoprazole"],
  pantop: ["pantoprazole"],
  rantac: ["ranitidine"],
  vomikind: ["ondansetron"],
  zinetac: ["ranitidine"],

  // Thyroid, bone, vitamins, urology, neurology, steroids
  eltroxin: ["levothyroxine"],
  folvite: ["folate"],
  levipil: ["levetiracetam"],
  limcee: ["ascorbic acid"],
  lyrica: ["pregabalin"],
  nexito: ["escitalopram"],
  omnacortil: ["prednisolone"],
  rivotril: ["clonazepam"],
  shelcal: ["calcium carbonate", "cholecalciferol"],
  tegretol: ["carbamazepine"],
  thyronorm: ["levothyroxine"],
  urimax: ["tamsulosin"],
  wysolone: ["prednisolone"],
  zyloric: ["allopurinol"],
};

/** Returns sorted generic ingredients when the sole paper name is a known Indian brand. */
export function brandIngredients(ingredients: readonly string[]): string[] | null {
  if (ingredients.length !== 1) return null;
  const key = ingredients[0].trim().toLowerCase().replace(/\s+/gu, " ");
  const mapped = INDIAN_BRAND_INGREDIENTS[key];
  return mapped ? [...mapped].sort() : null;
}
