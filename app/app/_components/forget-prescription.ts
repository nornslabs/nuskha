import { forgetConversations } from "../_store/conversation";
import { forgetFamilyAudio } from "./share/use-family-share";

/** Drops what the app holds in memory about one prescription, or about all of them. */
export function forgetPrescription(id?: string) {
  forgetConversations(id);
  forgetFamilyAudio(id);
}
