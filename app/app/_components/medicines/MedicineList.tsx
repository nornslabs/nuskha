import { MedicineCard } from "@/components/design/MedicineCard";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { clipKey } from "../../_audio/prescription-clips";

type MedicineListProps = {
  medicines: readonly Medicine[];
  /** Language of the explanations, for their font and line height. */
  lang: string;
  /** The clip being heard, whose card is picked out. */
  playingKey: string | null;
  onOpen: (index: number) => void;
};

/** One card per medicine, each with its explanation (R3.12). */
export function MedicineList({ medicines, lang, playingKey, onOpen }: MedicineListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {medicines.map((medicine, index) => (
        // The list never changes order, and two lines can name the same medicine.
        <li key={index}>
          <MedicineCard
            medicine={medicine}
            index={index}
            onOpen={() => onOpen(index)}
            playing={playingKey === clipKey({ kind: "medicine", index })}
          >
            <p lang={medicine.spokenSentence ? lang : undefined} className="text-body">
              {medicine.spokenSentence ?? TEXT.explanation.notReady}
            </p>
          </MedicineCard>
        </li>
      ))}
    </ul>
  );
}
