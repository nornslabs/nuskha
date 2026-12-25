import type { Metadata } from "next";
import { TEXT } from "@/lib/text";
import { fontVariables } from "./fonts";
import "./globals.css";
export const metadata: Metadata = {
  title: TEXT.appName,
  description: TEXT.appDescription,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${fontVariables} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
