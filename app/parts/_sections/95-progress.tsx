import type { ReactNode } from "react";
import { Icon } from "@/components/design/Icon";
import { CAMERA, MIC, MIC_OFF, OFFLINE } from "@/components/design/icons";
import { ReadingPhoto } from "@/components/design/ReadingPhoto";
import { StatusIcon, StatusScreen, type StatusScreenProps } from "@/components/design/StatusScreen";
import { StepList } from "@/components/design/StepList";
import { TEXT } from "@/lib/text";
import { SamplePaper } from "../../app/_sample/SamplePaper";
import { SampleReceipt } from "../../app/_sample/SampleReceipt";
import { Section } from "../_components/Section";

const { steps } = TEXT.reading;
const { notPrescription, micOff, offline } = TEXT.status;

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
