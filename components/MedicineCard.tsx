'use client'

export type MedicineCardProps = {
  name: string;
  strength: string;
  spokenText: string;
  onPlay?: () => void;
};

// TODO: Render medicine details and a play control.
export default function MedicineCard(_props: MedicineCardProps) {
  return null;
}
