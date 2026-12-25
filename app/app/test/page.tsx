import type { Metadata } from "next";
import { TEXT } from "@/lib/text";
import { App } from "../_components/App";

// Internal: every screen with sample data. Reachable by address, not linked.
export const metadata: Metadata = { title: TEXT.testMenu.title, robots: { index: false, follow: false } };

export default function TestMenuPage() {
  return <App start="test-menu" />;
}
