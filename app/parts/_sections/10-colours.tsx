import { Section } from "../_components/Section";

const COLOURS = [
  { name: "page", swatch: "bg-page", use: "Page" },
  { name: "ink", swatch: "bg-ink", use: "Text and main buttons" },
  { name: "ink-secondary", swatch: "bg-ink-secondary", use: "Secondary text" },
  { name: "ink-faded", swatch: "bg-ink-faded", use: "Faded headline word, large only" },
  { name: "coral", swatch: "bg-coral", use: "Dots, waves, ticks" },
  { name: "coral-text", swatch: "bg-coral-text", use: "Coral small text" },
  { name: "warning", swatch: "bg-warning", use: "Warning text" },
  { name: "tint", swatch: "bg-tint", use: "Your message, selected time" },
  { name: "dot-empty", swatch: "bg-dot-empty", use: "Empty dot" },
  { name: "card", swatch: "bg-card", use: "Cards" },
  { name: "hairline", swatch: "bg-hairline", use: "Card edge" },
];

export default function Colours() {
  return (
    <Section title="Colours">
      <ul className="grid grid-cols-2 gap-3">
        {COLOURS.map(({ name, swatch, use }) => (
          <li key={name} className="min-w-0 rounded-2xl border border-hairline bg-card p-3">
            <span data-testid={`colour-${name}`} className={`block h-10 rounded-lg border border-hairline ${swatch}`} />
            <strong className="text-label mt-2 block">{name}</strong>
            <span className="text-safety block text-ink-secondary">{use}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
