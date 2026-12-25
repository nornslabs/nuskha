import { DottedCapsule } from "@/components/design/DottedCapsule";
import { VoiceWave } from "@/components/design/VoiceWave";
import { TEXT } from "@/lib/text";
import { Section } from "../_components/Section";

// Both are white-dotted, so they are shown on coral until they sit on the haze.
export default function DottedDrawings() {
  return (
    <Section title="Dotted drawings">
      <div className="rounded-3xl bg-coral p-3">
        <DottedCapsule label={TEXT.home.capsule} />
      </div>
      <div className="rounded-3xl bg-coral p-3">
        <VoiceWave label="Voice wave" />
      </div>
    </Section>
  );
}
