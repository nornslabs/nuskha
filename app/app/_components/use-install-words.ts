import { TEXT } from "@/lib/text";
import { useMinWidth } from "./use-min-width";

/** The offer names the device, going by how wide it is. */
export function useInstallWords() {
  const words = TEXT.install;
  const wide = useMinWidth("tablet");
  const large = useMinWidth("large");
  return wide ? words.wide(large ? words.devices.computer : words.devices.tablet) : words;
}
