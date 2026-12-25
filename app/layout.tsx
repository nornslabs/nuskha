import type { Metadata, Viewport } from "next";
import { PAGE_COLOR } from "@/lib/design/page-color";
import { TEXT } from "@/lib/text";
import { fontVariables } from "./fonts";
import "./globals.css";
export const metadata: Metadata = {
  title: TEXT.appName,
  description: TEXT.appDescription,
  appleWebApp: { title: TEXT.appName, statusBarStyle: "black-translucent" },
  // Next emits only the standard name; iOS reads the status bar style with Apple's.
  other: { "apple-mobile-web-app-capable": "yes" },
};

// The page is drawn behind the iOS status bar and home bar, so the haze reaches
// the edges. Screens keep their content clear with the safe-area insets.
export const viewport: Viewport = { viewportFit: "cover", themeColor: PAGE_COLOR };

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
