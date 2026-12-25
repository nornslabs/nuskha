import type { ReactNode } from "react";
import { Icon } from "@/components/design/Icon";
import { ReadingPhoto } from "@/components/design/ReadingPhoto";
import { StatusIcon, StatusScreen, type StatusScreenProps } from "@/components/design/StatusScreen";
import { StepList } from "@/components/design/StepList";
import { TEXT } from "@/lib/text";
import { Section } from "../_components/Section";

const { steps } = TEXT.reading;
const { notPrescription, micOff, offline } = TEXT.status;

const CAMERA = "M4 8h3l2-2.5h6L17 8h3v11H4V8Zm8 2.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z";
const MIC = "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4";
const MIC_OFF = `${MIC}M4 4l16 16`;
const OFFLINE = "M3 9a13 13 0 0 1 18 0M6.5 12.5a8 8 0 0 1 11 0M10 16a3 3 0 0 1 4 0M12 19h.01M4 4l16 16";

// A made-up receipt, never a real document.
const RECEIPT = {
  shop: "Sample Medical Store",
  kind: "Cash memo",
  lines: [
    ["Item 1", "₹120.00"],
    ["Item 2", "₹85.00"],
    ["GST 5%", "₹10.25"],
  ],
  total: ["Total", "₹215.25"],
} as const;

function SampleReceipt() {
  return (
    <div className="text-label w-full max-w-60 rotate-2 rounded-2xl bg-card p-4">
      <p className="text-medicine text-center">{RECEIPT.shop}</p>
      <p className="text-center">{RECEIPT.kind}</p>
      <ul className="my-2 border-y border-dashed border-ink-secondary py-2">
        {RECEIPT.lines.map(([item, price]) => (
          <li key={item} className="flex justify-between gap-3">
            <span>{item}</span>
            <span>{price}</span>
          </li>
        ))}
      </ul>
      <p className="text-medicine flex justify-between gap-3">
        <span>{RECEIPT.total[0]}</span>
        <span>{RECEIPT.total[1]}</span>
      </p>
    </div>
  );
}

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

function SamplePaper() {
  return (
    <div className="flex flex-col gap-2 bg-card p-4">
      <p className="text-label flex flex-wrap justify-between gap-x-3 border-b border-ink pb-1">
        <span>{PAPER.clinic}</span>
        <span>{PAPER.date}</span>
      </p>
      <p className="text-section">{PAPER.symbol}</p>
      {PAPER.medicines.map(([name, dose]) => (
        <p key={name} className="text-paper font-paper">
          {name}
          <br />
          {dose}
        </p>
      ))}
    </div>
  );
}

const withIcon = (d: string, label: string) => (
  <>
    <Icon d={d} />
    {label}
  </>
);

const SCREENS: (Omit<StatusScreenProps, "primary" | "secondary" | "headingLevel"> & {
  id: string;
  primary: ReactNode;
  secondary: string;
})[] = [
  {
    id: "not-prescription",
    picture: <SampleReceipt />,
    headline: TEXT.scan.wrongDocument("a pharmacy bill"),
    sentence: notPrescription.sentence,
    primary: withIcon(CAMERA, notPrescription.primary),
    secondary: notPrescription.secondary,
  },
  {
    id: "mic-off",
    picture: <StatusIcon d={MIC_OFF} />,
    headline: micOff.headline,
    sentence: micOff.sentence,
    primary: withIcon(MIC, micOff.primary),
    secondary: micOff.secondary,
  },
  {
    id: "offline",
    picture: <StatusIcon d={OFFLINE} />,
    headline: offline.headline,
    sentence: offline.sentence,
    primary: offline.primary,
    secondary: offline.secondary,
  },
];

export default function Progress() {
  return (
    <>
    <Section title="Step list">
      <div data-testid="steps">
        <StepList
          steps={[
            { label: steps.gate, state: "done" },
            { label: steps.read, state: "done" },
            { label: steps.write, state: "now" },
            { label: steps.record, state: "waiting" },
          ]}
        />
      </div>
    </Section>
    <Section title="Reading line">
      <div data-testid="reading" className="mx-auto w-full max-w-72">
        <ReadingPhoto className="rounded-2xl border border-hairline">
          <SamplePaper />
        </ReadingPhoto>
      </div>
    </Section>
    <Section title="Status screens">
      {SCREENS.map(({ id, primary, secondary, ...screen }) => (
        <div key={id} data-testid={`status-${id}`} className="flex min-h-160 flex-col overflow-hidden rounded-3xl border border-hairline">
          <StatusScreen {...screen} headingLevel="h3" primary={{ children: primary }} secondary={{ children: secondary }} />
        </div>
      ))}
    </Section>
    </>
  );
}
