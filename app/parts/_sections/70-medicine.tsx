import { MedicineCard } from "@/components/design/MedicineCard";
import { TabletDot } from "@/components/design/TabletDot";
import type { Medicine } from "@/lib/records";
import { Section } from "../_components/Section";

// Sample values only, never real prescription data.
const ok = <T,>(value: T) => ({ value, state: "ok" as const });
const notWritten = { value: null, state: "missing" as const };

const SAMPLE: Medicine = {
  name: ok("Pantoprazole"),
  genericName: notWritten,
  strength: ok("40 mg"),
  form: ok("Tablet"),
  dose: notWritten,
  frequency: ok("1-0-0"),
  timesPerDay: ok(1),
  boxes: ok<[number, number, number]>([1, 0, 0]),
  whenNeeded: ok(false),
  foodTiming: ok("Before"),
  days: ok(15),
  otherInstructions: notWritten,
  originalLine: ok("Pantoprazole 40 1-0-0 BF x 15 d"),
  spokenSentence: null,
  clipPath: null,
};

const CARDS: { id: string; medicine: Medicine; playing?: boolean }[] = [
  { id: "boxes", medicine: SAMPLE },
  {
    id: "unclear",
    medicine: { ...SAMPLE, name: ok("Telmisartan"), days: notWritten, foodTiming: { value: "After", state: "check" } },
  },
  {
    id: "sentence",
    medicine: { ...SAMPLE, name: ok("Metformin"), strength: ok("500 mg"), frequency: ok("BD"), timesPerDay: ok(2), boxes: notWritten, foodTiming: ok("After"), days: ok(30) },
  },
  { id: "playing", medicine: { ...SAMPLE, name: ok("Atorvastatin"), strength: ok("10 mg") }, playing: true },
];

const DOTS = [
  { id: "filled", amount: 1, pulsing: false },
  { id: "empty", amount: 0, pulsing: false },
  { id: "pulsing", amount: 1, pulsing: true },
];

export default function Medicines() {
  return (
    <Section title="Medicine cards">
      {CARDS.map(({ id, medicine, playing }, index) => (
        <div key={id} data-testid={`card-${id}`}>
          <MedicineCard medicine={medicine} index={index} playing={playing} />
        </div>
      ))}
      <div className="flex flex-wrap gap-6">
        {DOTS.map(({ id, amount, pulsing }) => (
          <div key={id} data-testid={`dot-${id}`} className="flex flex-col items-center gap-1">
            <TabletDot time="morning" amount={amount} pulsing={pulsing} />
            <span className="text-safety text-ink-secondary">{id}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}
