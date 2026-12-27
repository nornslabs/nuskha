import { applyAlias } from "@/lib/medicine-info/aliases";
import type { MedicineInfoRecord, MedicineInfoService } from "@/lib/services/types";
import { respond, state } from "./state";

const SEEDED: readonly MedicineInfoRecord[] = [
  {
    key: "metformin",
    name: "Metformin",
    uses: ["Commonly used for managing high blood sugar in type 2 diabetes alongside diet and exercise."],
    sideEffects: ["Common side effects may include nausea, upset stomach, or diarrhea."],
    food: ["Often taken with meals to reduce stomach upset."],
    patientInfo: ["Do not crush or chew extended-release forms unless directed."],
  },
  {
    key: "telmisartan",
    name: "Telmisartan",
    uses: ["Commonly used for treating high blood pressure."],
    sideEffects: ["Common side effects may include dizziness or back pain."],
    food: ["May be taken with or without food."],
    patientInfo: ["Rise slowly from sitting or lying positions if you feel dizzy."],
  },
  {
    key: "pantoprazole",
    name: "Pantoprazole",
    uses: ["Commonly used for reducing stomach acid and treating acid reflux or heartburn."],
    sideEffects: ["Common side effects may include headache or mild stomach discomfort."],
    food: ["Usually taken before a meal."],
    patientInfo: ["Swallow delayed-release tablets whole."],
  },
  {
    key: "glimepiride",
    name: "Glimepiride",
    uses: ["Commonly used for lowering blood sugar in type 2 diabetes."],
    sideEffects: ["Common side effects may include low blood sugar or dizziness."],
    food: ["Usually taken with breakfast or the first main meal."],
    patientInfo: ["Know the signs of low blood sugar such as sweating or shakiness."],
  },
  {
    key: "acetaminophen",
    name: "Paracetamol",
    uses: ["Commonly used for relieving mild to moderate pain and reducing fever."],
    sideEffects: ["Generally well tolerated; rare allergic skin reactions can occur."],
    food: ["May be taken with or without food."],
    patientInfo: ["Check other medicines so you do not take duplicate ingredients."],
  },
];

export const fakeMedicineInfo: MedicineInfoService = {
  ping: () => respond("medicineInfo"),

  async lookup(medicineName: string): Promise<MedicineInfoRecord | null> {
    await respond("medicineInfo");
    const key = applyAlias(medicineName);
    if (!key) return null;
    const cached = state.medicineInfo.get(key);
    if (cached !== undefined) return structuredClone(cached);
    const seeded = SEEDED.find((item) => item.key === key) ?? null;
    return seeded ? structuredClone(seeded) : null;
  },
};
