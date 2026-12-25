/** R10.4: the three ready-made results. The app asks for them by these names. */
export const DEMO_SAMPLES = ["clear", "unclear", "bill"] as const;

export type DemoSample = (typeof DEMO_SAMPLES)[number];
