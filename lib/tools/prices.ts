// Reference medicine prices (Jan Aushadhi / NPPA style indicative INR prices per strip/bottle).
export type MedicinePriceRow = {
  name: string;
  generic: string;
  brandPrice: number;
  genericPrice: number;
  source: string;
};

export const SEEDED_MEDICINE_PRICES: readonly MedicinePriceRow[] = [
  { name: "telma 40", generic: "Telmisartan 40 mg", brandPrice: 220, genericPrice: 28, source: "Jan Aushadhi / NPPA" },
  { name: "dolo 650", generic: "Paracetamol 650 mg", brandPrice: 34, genericPrice: 12, source: "Jan Aushadhi / NPPA" },
  { name: "crocin 500", generic: "Paracetamol 500 mg", brandPrice: 20, genericPrice: 8, source: "Jan Aushadhi / NPPA" },
  { name: "augmentin 625", generic: "Amoxicillin 500 mg + Clavulanic Acid 125 mg", brandPrice: 204, genericPrice: 62, source: "Jan Aushadhi / NPPA" },
  { name: "montair lc", generic: "Montelukast 10 mg + Levocetirizine 5 mg", brandPrice: 210, genericPrice: 32, source: "Jan Aushadhi / NPPA" },
  { name: "shelcal 500", generic: "Calcium Carbonate 500 mg + Vitamin D3 250 IU", brandPrice: 144, genericPrice: 24, source: "Jan Aushadhi / NPPA" },
  { name: "ascoril ls", generic: "Ambroxol + Levosalbutamol + Guaifenesin", brandPrice: 132, genericPrice: 48, source: "Jan Aushadhi / NPPA" },
  { name: "pantocid 40", generic: "Pantoprazole 40 mg", brandPrice: 155, genericPrice: 18, source: "Jan Aushadhi / NPPA" },
  { name: "pan 40", generic: "Pantoprazole 40 mg", brandPrice: 155, genericPrice: 18, source: "Jan Aushadhi / NPPA" },
  { name: "omez 20", generic: "Omeprazole 20 mg", brandPrice: 62, genericPrice: 16, source: "Jan Aushadhi / NPPA" },
  { name: "glycomet 500", generic: "Metformin 500 mg", brandPrice: 24, genericPrice: 10, source: "Jan Aushadhi / NPPA" },
  { name: "amlong 5", generic: "Amlodipine 5 mg", brandPrice: 30, genericPrice: 8, source: "Jan Aushadhi / NPPA" },
  { name: "atorva 10", generic: "Atorvastatin 10 mg", brandPrice: 92, genericPrice: 16, source: "Jan Aushadhi / NPPA" },
  { name: "rosuvas 10", generic: "Rosuvastatin 10 mg", brandPrice: 148, genericPrice: 25, source: "Jan Aushadhi / NPPA" },
  { name: "ecosprin 75", generic: "Aspirin 75 mg", brandPrice: 6, genericPrice: 4, source: "Jan Aushadhi / NPPA" },
  { name: "thyronorm 50", generic: "Levothyroxine 50 mcg", brandPrice: 110, genericPrice: 42, source: "Jan Aushadhi / NPPA" },
  { name: "azithral 500", generic: "Azithromycin 500 mg", brandPrice: 132, genericPrice: 45, source: "Jan Aushadhi / NPPA" },
  { name: "cetzine 10", generic: "Cetirizine 10 mg", brandPrice: 21, genericPrice: 5, source: "Jan Aushadhi / NPPA" },
  { name: "allegra 120", generic: "Fexofenadine 120 mg", brandPrice: 228, genericPrice: 38, source: "Jan Aushadhi / NPPA" },
  { name: "zerodol p", generic: "Aceclofenac 100 mg + Paracetamol 325 mg", brandPrice: 72, genericPrice: 18, source: "Jan Aushadhi / NPPA" },
];
