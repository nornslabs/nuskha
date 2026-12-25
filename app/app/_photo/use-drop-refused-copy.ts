import { useEffect } from "react";
import type { ScanStatus } from "../_components/scan-flow/view";
import { dropPhotoCopy } from "./keep-photo";

/** No copy is left of a photo that was refused or could not be read. */
export function useDropRefusedCopy(id: string | null, status: ScanStatus) {
  useEffect(() => {
    if (id && (status === "rejected" || status === "failed")) void dropPhotoCopy(id);
  }, [id, status]);
}
