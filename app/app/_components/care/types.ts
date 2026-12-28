export type CareReading = {
  id: string;
  kind: "bp" | "sugar";
  value: string;
  takenAt: string;
  createdAt: string;
};

export type CarePurchase = {
  id: string;
  prescriptionId: string;
  medicineKey: string;
  medicineName: string;
  requiredQty: number | null;
  boughtQty: number;
  unit: string;
  updatedAt: string;
};

export type CareOverview = {
  reminderTimes: string[];
  calls: Array<{
    attemptId: string;
    prescriptionId: string;
    person: string | null;
    kind: string;
    status: string;
    duration: number | null;
    familyAcknowledged: boolean;
    summary: string | null;
    createdAt: string;
  }>;
  refills: Array<{
    id: string;
    medicine: string;
    quantity: string | null;
    status: string;
    createdAt: string;
  }>;
  appointments: Array<{
    id: string;
    type: "doctor" | "lab";
    item: string;
    appointmentDate: string;
    slot: string | null;
    status: string;
    createdAt: string;
  }>;
  sideEffects: Array<{
    id: string;
    medicine: string;
    symptom: string;
    createdAt: string;
  }>;
  readings: CareReading[];
  purchases?: CarePurchase[];
};
