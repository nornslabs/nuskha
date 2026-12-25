import { forgetConversations } from "../_store/conversation";
import { forgetDrafts } from "../_store/draft";
import { forgetFamilyAudio } from "./share/use-family-share";

/** Drops what the app holds in memory about one prescription, or about all of them. */
export function forgetPrescription(id?: string) {
  forgetConversations(id);
  forgetDrafts(id);
  forgetFamilyAudio(id);
}
