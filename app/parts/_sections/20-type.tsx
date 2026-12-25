import { Section } from "../_components/Section";

const HOME = { lead: "Your prescription,", faded: "explained" };
const STYLES = [
  { name: "screen", className: "text-screen", sample: "3 medicines" },
  { name: "section", className: "text-section", sample: "Saved prescriptions" },
  { name: "medicine", className: "text-medicine", sample: "Pantoprazole 40 mg" },
  { name: "body", className: "text-body", sample: "One tablet every morning, before food." },
  { name: "label", className: "text-label text-ink-secondary", sample: "Speaking speed" },
  { name: "safety", className: "text-safety text-ink-secondary", sample: "Confirm doses with your doctor or pharmacist." },
  { name: "paper", className: "text-paper font-paper", sample: "Metformin 500  1-0-1 PC × 30 d" },
];
const ACCENTS = [
  { className: "text-coral-text", sample: "Coral small text: 15 days" },
  { className: "text-warning", sample: "Warning text: days unclear, ask" },
  { className: "rounded-2xl bg-tint px-4 py-2", sample: "Is Pantoprazole before food?" },
];

export default function Type() {
  return (
    <Section title="Type">
      <p data-testid="type-home" className="text-home break-words">
        {HOME.lead} <span className="text-ink-faded">{HOME.faded}</span>
      </p>
      {STYLES.map(({ name, className, sample }) => (
        <div key={name}>
          <span className="text-safety text-ink-secondary">{name}</span>
          <p data-testid={`type-${name}`} className={`break-words ${className}`}>
            {sample}
          </p>
        </div>
      ))}
      {ACCENTS.map(({ className, sample }) => (
        <p key={sample} className={`text-body ${className}`}>
          {sample}
        </p>
      ))}
    </Section>
  );
}
