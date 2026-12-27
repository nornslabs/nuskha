// Names of medicines common in India, only to notice that a question or a line of the
// paper is about another medicine than the one being looked up. It is not complete and
// cannot be: a name that is missing here is not known to be one.
import { baseOf } from "./names";

const GENERIC_NAMES = `
  abacavir aceclofenac acenocoumarol acetaminophen acitretin acyclovir albendazole albuterol alendronate alfuzosin
  allopurinol alprazolam ambroxol amiodarone amitriptyline amlodipine amoxicillin apixaban aripiprazole aspirin
  atenolol atorvastatin azathioprine azithromycin baclofen benidipine betahistine bilastine bisoprolol bromhexine
  budesonide bumetanide buspirone cabergoline calcitriol candesartan carbamazepine carbimazole carvedilol cefadroxil
  cefixime cefpodoxime cefuroxime celecoxib cephalexin cetirizine chlordiazepoxide chloroquine chlorpheniramine
  chlorthalidone cholecalciferol cilnidipine cinnarizine ciprofloxacin citalopram clarithromycin clindamycin clobazam
  clonazepam clonidine clopidogrel clotrimazole clozapine codeine colchicine cyanocobalamin cyclosporine dabigatran
  dapagliflozin deflazacort desloratadine desvenlafaxine dexamethasone dextromethorphan diazepam diclofenac
  dicyclomine digoxin diltiazem domperidone donepezil doxofylline doxycycline drotaverine duloxetine dutasteride
  empagliflozin enalapril entecavir erythromycin escitalopram esomeprazole ethambutol etizolam etoricoxib ezetimibe
  famotidine febuxostat fenofibrate fexofenadine finasteride flavoxate fluconazole flunarizine fluoxetine flupentixol
  folate formoterol furosemide gabapentin glibenclamide gliclazide glimepiride glipizide glyburide haloperidol
  hydrochlorothiazide hydroxychloroquine hydroxyzine ibuprofen indapamide indomethacin insulin irbesartan isoniazid
  isosorbide itraconazole ivabradine ivermectin ketoconazole ketorolac labetalol lacosamide lactulose lamotrigine
  lansoprazole letrozole levetiracetam levocetirizine levofloxacin levosalbutamol levothyroxine linagliptin linezolid
  liraglutide lisinopril lithium loperamide loratadine lorazepam losartan mebendazole mebeverine meclizine mefenamic
  meloxicam memantine metformin methimazole methotrexate methylcobalamin methylprednisolone metoclopramide metolazone
  metoprolol metronidazole minoxidil mirtazapine montelukast moxifloxacin mycophenolate naproxen nebivolol nicorandil
  nifedipine nimesulide nitrofurantoin nitroglycerin norfloxacin nortriptyline ofloxacin olanzapine olmesartan
  omeprazole ondansetron ornidazole oseltamivir oxcarbazepine pantoprazole paracetamol paroxetine penicillin
  pentoxifylline perindopril phenobarbital phenytoin pioglitazone piracetam prasugrel prazosin prednisolone prednisone
  pregabalin progesterone propranolol propylthiouracil pyrazinamide quetiapine rabeprazole racecadotril ramipril
  ranitidine ranolazine repaglinide rifampicin rifampin rifaximin risperidone rivaroxaban rosuvastatin salbutamol
  saxagliptin semaglutide sertraline sildenafil silodosin simvastatin sitagliptin solifenacin spironolactone
  sucralfate sulfasalazine sumatriptan tacrolimus tadalafil tamoxifen tamsulosin telmisartan teneligliptin
  terbinafine theophylline thiocolchicoside thyroxine ticagrelor tinidazole tizanidine tolterodine topiramate
  torasemide torsemide tramadol tranexamic trazodone trihexyphenidyl trimetazidine ursodeoxycholic valproate
  valsartan venlafaxine verapamil vildagliptin voglibose warfarin zolpidem zonisamide
`
  .trim()
  .split(/\s+/u);

const BRANDS = `
  aciloc aldactone allegra alprax amaryl amlokind amlong ascoril asthalin ativan atorva augmentin avil azee azithral becosules
  betaloc brufen calpol cardace cetzine ciplox clavam clopilet clopitab combiflam concor cremaffin crestor crocin
  cyclopam deplatt deriphyllin digene disprin dolo domstal duolin ecosprin eltroxin emeset eptoin evion flagyl folvite
  forcan galvus gelusil gemer glimestar gluconorm glycomet glyciphage istamet jalra janumet januvia lanoxin lasix
  levipil levocet limcee lipitor losar lyrica meftal metolar montair moxikind neurobion nexito nexium norflox
  omez omnacortil pantocid pantop rantac rivotril rosuvas saridon seroflo shelcal sinarest stamlo storvas taxim
  tegretol telma thyronorm ultracet urimax vomikind voveran warf wysolone zerodol zifi zinetac zincovit zovirax zyloric
`
  .trim()
  .split(/\s+/u);

const GENERIC: ReadonlySet<string> = new Set(GENERIC_NAMES);

/** All of them, in small letters. */
export const KNOWN_MEDICINES: readonly string[] = [
  ...new Set([...GENERIC_NAMES, ...BRANDS]),
];

/** Whether it is what a medicine is made of, and not a brand. */
export const isKnownIngredient = (ingredient: string): boolean =>
  GENERIC.has(baseOf(ingredient));
