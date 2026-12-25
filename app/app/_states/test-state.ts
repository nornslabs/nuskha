import type { ScreenData, ScreenId, SheetId } from "../_nav/screens";

/**
 * One line of the test menu. Each file in this folder, named
 * `<ticket>-<name>.ts`, default-exports a list of them.
 */
export type TestState = {
  title: string;
  /** Position in the menu: ticket number times ten, plus 0 to 9. */
  order: number;
  screen: ScreenId;
  sheet?: SheetId;
  data?: ScreenData;
};
