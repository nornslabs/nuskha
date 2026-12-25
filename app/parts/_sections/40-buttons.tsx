import { Button } from "@/components/design/Button";
import { Icon } from "@/components/design/Icon";
import { IconButton } from "@/components/design/IconButton";
import { Section } from "../_components/Section";
import { STATES, stateProps } from "../_components/states";

const SEPARATOR = ", ";

const BUTTONS = [
  { variant: "black", text: "Take photo", label: "Speak", icon: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4" },
  { variant: "white", text: "Upload", label: "Add", icon: "M12 5v14M5 12h14" },
  { variant: "text", text: "Not now", label: "Close", icon: "M6 6l12 12M18 6 6 18" },
] as const;

export default function Buttons() {
  return (
    <>
      <Section title="Buttons">
        {BUTTONS.map(({ variant, text }) => (
          <div key={variant} className="grid grid-cols-2 gap-3">
            {STATES.map((state) => (
              <div key={state} data-testid={`button-${variant}-${state}`} className="flex min-w-0 flex-col gap-1">
                <span className="text-safety text-ink-secondary">{[variant, state].join(SEPARATOR)}</span>
                <Button variant={variant} {...stateProps(state)}>
                  {text}
                </Button>
              </div>
            ))}
          </div>
        ))}
      </Section>
      <Section title="Icon buttons">
        {BUTTONS.map(({ variant, label, icon }) => (
          <div key={variant} className="flex flex-wrap gap-3">
            {STATES.map((state) => (
              <div key={state} data-testid={`icon-${variant}-${state}`} className="flex flex-col items-center gap-1">
                <IconButton variant={variant} label={label} {...stateProps(state)}>
                  <Icon d={icon} />
                </IconButton>
                <span className="text-safety text-ink-secondary">{state}</span>
              </div>
            ))}
          </div>
        ))}
      </Section>
    </>
  );
}
