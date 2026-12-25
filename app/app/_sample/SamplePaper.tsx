// A made-up prescription, never a real one.
const PAPER = {
  symbol: "\u211e",
  clinic: "Sample Clinic, Pune",
  date: "24/12/26",
  medicines: [
    ["Pantoprazole 40 mg", "1-0-0 BF \u00d7 15 days"],
    ["Metformin 500 mg", "1-0-1 PC \u00d7 30 days"],
    ["Telmisartan 40 mg", "1-0-0 \u00d7 ~~"],
  ],
};

/** The sample prescription as a picture, where a photo would be. */
export function SamplePaper() {
  return (
    <div className="flex flex-col gap-2 bg-card p-4">
      <p className="text-label flex flex-wrap justify-between gap-x-3 border-b border-ink pb-1">
        <span>{PAPER.clinic}</span>
        <span>{PAPER.date}</span>
      </p>
      <p className="text-section">{PAPER.symbol}</p>
      {PAPER.medicines.map(([name, dose]) => (
        <p key={name} className="text-paper font-paper text-[#1f2a6b]">
          {name}
          <br />
          {dose}
        </p>
      ))}
    </div>
  );
}
