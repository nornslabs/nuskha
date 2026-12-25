import {
  Inter_Tight,
  Kalam,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Oriya,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
} from "next/font/google";

const interTight = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"] });
// Only for text copied from the paper.
const kalam = Kalam({ variable: "--font-kalam", weight: "400", subsets: ["latin"], preload: false });

// Inter Tight has no Indian scripts. These download only when their letters are
// on screen. next/font needs each call written out with literal options.
const devanagari = Noto_Sans_Devanagari({ variable: "--font-deva", preload: false, adjustFontFallback: false });
const bengali = Noto_Sans_Bengali({ variable: "--font-beng", preload: false, adjustFontFallback: false });
const tamil = Noto_Sans_Tamil({ variable: "--font-taml", preload: false, adjustFontFallback: false });
const telugu = Noto_Sans_Telugu({ variable: "--font-telu", preload: false, adjustFontFallback: false });
const kannada = Noto_Sans_Kannada({ variable: "--font-knda", preload: false, adjustFontFallback: false });
const gujarati = Noto_Sans_Gujarati({ variable: "--font-gujr", preload: false, adjustFontFallback: false });
const gurmukhi = Noto_Sans_Gurmukhi({ variable: "--font-guru", preload: false, adjustFontFallback: false });
const malayalam = Noto_Sans_Malayalam({ variable: "--font-mlym", preload: false, adjustFontFallback: false });
const odia = Noto_Sans_Oriya({ variable: "--font-orya", preload: false, adjustFontFallback: false });

export const fontVariables = [
  interTight,
  kalam,
  devanagari,
  bengali,
  tamil,
  telugu,
  kannada,
  gujarati,
  gurmukhi,
  malayalam,
  odia,
]
  .map((font) => font.variable)
  .join(" ");
