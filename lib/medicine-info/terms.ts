// The only words of general information a patient can hear: plain names of conditions
// and of side effects, written by hand, each with what labels call the same thing.
// A label or a model can choose among these and add nothing to them.
//
// To add one: the plain name comes first, and the others must mean exactly the same,
// never something wider. A medicine must never be said to treat what is only here
// because it lowers the risk of it, so heart attack and stroke are left out. So are
// cancers, type 1 diabetes (no tablet treats it), and grave or fatal side effects,
// which would sound harmless in a list.
type Terms = Readonly<Record<string, readonly string[]>>;

const USES: Terms = {
  "high blood pressure": ["hypertension", "arterial hypertension", "elevated blood pressure"],
  "type 2 diabetes": ["type 2 diabetes mellitus", "type ii diabetes mellitus", "type 2 diabetes mellitus (t2dm)"],
  "high cholesterol": ["hypercholesterolemia"],
  "high levels of fats in the blood": ["hyperlipidemia", "mixed dyslipidemia", "combined hyperlipidemia"],
  "high triglycerides": ["hypertriglyceridemia"],
  "angina": ["angina pectoris", "chronic stable angina", "vasospastic angina"],
  "heart failure": ["congestive heart failure", "chronic heart failure"],
  "fluid retention": ["edema"],
  "blood clots in the veins": ["venous thrombosis", "deep vein thrombosis"],
  "gout": ["gouty arthritis", "gout flares"],
  "osteoarthritis": [],
  "rheumatoid arthritis": [],
  "ankylosing spondylitis": [],
  "osteoporosis": [],
  "psoriasis": [],
  "lupus": ["systemic lupus erythematosus"],
  "pain": ["aches and pains", "minor aches and pains"],
  "fever": [],
  "headache": ["headaches"],
  "migraine": ["migraines", "migraine headaches", "migraine with or without aura"],
  "toothache": [],
  "backache": [],
  "menstrual cramps": ["dysmenorrhea", "primary dysmenorrhea"],
  "muscle spasms": ["muscle spasm"],
  "cough": [],
  "hay fever": ["allergic rhinitis", "seasonal allergic rhinitis", "perennial allergic rhinitis"],
  "hives": ["urticaria", "chronic idiopathic urticaria", "chronic urticaria"],
  "asthma": ["bronchial asthma"],
  "narrowing of the airways": ["bronchospasm"],
  "chronic obstructive pulmonary disease": ["chronic obstructive pulmonary disease (copd)"],
  "heartburn": ["frequent heartburn"],
  "acid reflux disease": ["gastroesophageal reflux disease", "gastroesophageal reflux disease (gerd)", "gerd"],
  "acid damage to the food pipe": ["erosive esophagitis"],
  "ulcer in the upper intestine": ["duodenal ulcer", "duodenal ulcers"],
  "stomach ulcer": ["gastric ulcer", "benign gastric ulcer", "gastric ulcers"],
  "constipation": ["occasional constipation", "chronic idiopathic constipation"],
  "irritable bowel syndrome": [],
  "ulcerative colitis": [],
  "epilepsy": [],
  "seizures": ["partial seizures", "partial onset seizures", "partial-onset seizures", "epileptic seizures"],
  "depression": ["major depressive disorder", "major depressive disorder (mdd)"],
  "anxiety": ["anxiety disorder", "anxiety disorders", "generalized anxiety disorder", "generalized anxiety disorder (gad)"],
  "panic disorder": ["panic disorder with or without agoraphobia"],
  "obsessive-compulsive disorder": ["obsessive compulsive disorder", "obsessive-compulsive disorder (ocd)", "obsessive compulsive disorder (ocd)"],
  "schizophrenia": [],
  "bipolar disorder": [],
  "insomnia": [],
  "nerve pain": ["neuropathic pain"],
  "nerve pain after shingles": ["postherpetic neuralgia"],
  "fibromyalgia": [],
  "trigeminal neuralgia": [],
  "Parkinson's disease": ["parkinson’s disease", "parkinsonism"],
  "underactive thyroid": ["hypothyroidism"],
  "overactive thyroid": ["hyperthyroidism"],
  "enlarged prostate": ["benign prostatic hyperplasia", "benign prostatic hyperplasia (bph)"],
  "male pattern hair loss": ["male pattern hair loss (androgenetic alopecia)"],
  "erectile dysfunction": ["erectile dysfunction (ed)"],
  "overactive bladder": [],
  "megaloblastic anemia": ["megaloblastic anemias"],
  "iron deficiency anemia": [],
  "shingles": ["herpes zoster", "herpes zoster (shingles)"],
  "genital herpes": [],
  "chickenpox": ["chickenpox (varicella)", "varicella"],
  "malaria": ["uncomplicated malaria"],
  "tuberculosis": [],
  "typhoid fever": ["typhoid fever (enteric fever)"],
  "urinary tract infections": ["urinary tract infection"],
  "ear infection": ["otitis media", "acute otitis media", "acute bacterial otitis media"],
  "sinus infection": ["acute bacterial sinusitis", "bacterial sinusitis"],
  "pneumonia": ["community acquired pneumonia", "community-acquired pneumonia"],
  "throat infection": ["pharyngitis/tonsillitis", "pharyngitis and tonsillitis", "tonsillitis/pharyngitis"],
  "skin infections": ["skin and skin structure infections", "skin and skin structure infection"],
  "vaginal yeast infection": ["vaginal candidiasis"],
  "bacterial vaginosis": [],
  "threadworm infection": ["strongyloidiasis"],
};

const SIDE_EFFECTS: Terms = {
  "nausea": [],
  "vomiting": [],
  "diarrhea": [],
  "constipation": [],
  "stomach pain": ["abdominal pain", "upper abdominal pain"],
  "indigestion": ["dyspepsia"],
  "stomach gas": ["flatulence"],
  "heartburn": [],
  "headache": ["headaches"],
  "dizziness": [],
  "drowsiness": ["somnolence", "sleepiness"],
  "tiredness": ["fatigue"],
  "weakness": ["asthenia"],
  "trouble sleeping": ["insomnia"],
  "dry mouth": [],
  "loss of appetite": ["decreased appetite"],
  "rash": ["skin rash"],
  "itching": ["pruritus"],
  "cough": [],
  "sore throat": [],
  "muscle pain": ["myalgia"],
  "joint pain": ["arthralgia"],
  "back pain": [],
  "swelling": ["edema", "peripheral edema"],
  "flushing": [],
  "palpitations": [],
  "sweating": ["increased sweating"],
  "blurred vision": [],
  "weight gain": ["weight increase", "weight increased"],
  "weight loss": ["weight decrease", "weight decreased"],
  "taste changes": ["dysgeusia", "taste disturbance"],
  "low blood sugar": ["hypoglycemia"],
  "low blood pressure": ["hypotension"],
  "slow heartbeat": ["bradycardia"],
};

const LISTS = { uses: USES, sideEffects: SIDE_EFFECTS } as const;

/** What a patient may ask of a medicine, and what is said of it. */
export type Topic = keyof typeof LISTS;

const plainNames = (terms: Terms): ReadonlyMap<string, string> =>
  new Map(Object.entries(terms).flatMap(([plain, others]) => [plain, ...others].map((name) => [name.toLowerCase(), plain])));

const PLAIN: Readonly<Record<Topic, ReadonlyMap<string, string>>> = {
  uses: plainNames(LISTS.uses), sideEffects: plainNames(LISTS.sideEffects),
};

const normalised = (phrase: string) => phrase.replace(/\s+/gu, " ").replace(/[\s.,;:]+$/u, "").trim().toLowerCase();

/** The plain name of exactly this condition or side effect, or null when it is not on the list. */
export const plainTerm = (topic: Topic, phrase: string): string | null => PLAIN[topic].get(normalised(phrase)) ?? null;

/** Everything a label may call one of them, longest first. */
export const namesOnLabels = (topic: Topic): string[] => [...PLAIN[topic].keys()].sort((a, b) => b.length - a.length);

/** Every name that may be said. */
export const everyTerm = (topic: Topic): string[] => Object.keys(LISTS[topic]);
