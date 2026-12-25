// The states a control is shown in. hover, pressed and focus are forced with data-state.
export const STATES = ["default", "hover", "pressed", "focus", "disabled"] as const;

export function stateProps(state: (typeof STATES)[number]) {
  return state === "disabled" ? { disabled: true } : { "data-state": state };
}
