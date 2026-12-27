import { MedicineCard } from "@/components/design/MedicineCard";
import type { Medicine } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { clipKey } from "../../_audio/saved-audio";

type MedicineListProps = {
  medicines: readonly Medicine[];
  /** Language of the explanations, for their font and line height. */
  lang: string;
  /** The clip being heard, whose card is picked out. */
  playingKey: string | null;
  onOpen: (index: number) => void;
  showPageLabels?: boolean;
};

/** One card per medicine, each with its explanation (R3.12). */
export function MedicineList({ medicines, lang, playingKey, onOpen, showPageLabels = false }: MedicineListProps) {
  const hasMultiplePages = showPageLabels || medicines.some((m) => (m.pageIndex ?? 0) > 0);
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
            pageLabel={
              hasMultiplePages && typeof medicine.pageIndex === "number"
                ? TEXT.scan.pageLabel(medicine.pageIndex + 1)
                : undefined
            }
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
