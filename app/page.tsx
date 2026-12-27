import type { Metadata } from "next";
import { TEXT } from "@/lib/text";
import { Example } from "./_landing/Example";
import { Footer } from "./_landing/Footer";
import { Glow } from "./_landing/Glow";
import { Header } from "./_landing/Header";
import { Hero } from "./_landing/Hero";
import { Keep } from "./_landing/Keep";
import { Languages } from "./_landing/Languages";
import styles from "./_landing/Page.module.css";
import { Words } from "./_landing/Words";

const { title, hero, pictureAlt } = TEXT.landing;
// Shared links need the picture's full address. Without this setting Next uses
// the production address that Vercel gives the build.
const site = process.env.NEXT_PUBLIC_APP_URL;

export const metadata: Metadata = {
  metadataBase: site ? new URL(site) : undefined,
  title,
  description: hero.text,
  openGraph: {
    type: "website",
    url: "/",
    siteName: TEXT.appName,
    title,
    description: hero.text,
    // Drawn by scripts/landing/share-picture.ts.
    images: [{ url: "/landing-share.jpg", width: 1200, height: 630, alt: pictureAlt }],
  },
  twitter: { card: "summary_large_image" },
};

/** The landing page (phase 11). It is static: nothing here may read the request (R11.7, R11.24). */
export default function LandingPage() {
  return (
    <div className={styles.page}>
      <Glow className={styles.glow} />
      <Header />
      <main>
        <Hero />
        <Languages />
        <Example />
        <Words />
        <Keep />
      </main>
      <Footer />
    </div>
  );
}
