// Deterministic indicative price lookup for "total cost?" / "how much?" questions.
// Reuses runCheckPrice() (Jan Aushadhi / NPPA indicative per-strip/bottle prices) with no substitution advice.
import { sourceLines } from "@/lib/answer/grounding";
import type { Language, Medicine } from "@/lib/records";
import { computeMedicineQuantity } from "@/lib/schedule/quantity";
import { runCheckPrice } from "@/lib/tools/handlers";
import type { CheckedAnswer } from "./check";
import { medicinesAsked } from "./question-medicine";

const PRICE_INTENT =
  /\b(?:price|cost|total cost|how much|mrp|rupees?|rs\.?|kharch\w*|khoroch\w*|khorcha\w*|daam|dam|kimat|keemat|rate|budget|bill|amount)\b|খরচ|খরচা|দাম|টাকা|মোট\s*দাম|কত\s*টাকা|कीमत|दाम|खर्च|खर्चा|रुपये|कुल\s*खर्च|कितने\s*पैसे|விலை|செலவு|किंमत|खर्च/iu;

const NON_PRICE_INTENT =
  /\b(?:remind\w*|alarm|refill|book|lab|blood test|side[- ]?effect|sugar|glucose|bp|blood pressure|allergy|allergies|instead|swap|replace|double|two pills|more than)\b/i;

function labelOf(medicine: Medicine): string {
  return [medicine.name.value, medicine.strength.value].filter(Boolean).join(" ").trim() || "this medicine";
}

/** True when the question asks about medicine price or total cost. */
export function asksForPrice(question: string): boolean {
  const normalized = question.normalize("NFC");
  if (NON_PRICE_INTENT.test(normalized)) return false;
  return PRICE_INTENT.test(normalized);
}

type LookedUpItem = {
  index: number;
  label: string;
  brandPrice: number | null;
  genericPrice: number | null;
  requiredQty: number | null;
  unit: string | null;
};

/** Returns indicative brand & generic price estimates for named or all prescription medicines, or null if not a price question. */
export async function answerPriceQuestion(
  question: string,
  medicines: Medicine[],
  language: Language,
): Promise<CheckedAnswer | null> {
  if (!medicines.length || !asksForPrice(question)) return null;

  const { named } = medicinesAsked(question.normalize("NFC"), medicines);
  const targets = named.length > 0 ? named : medicines.map((_, index) => index);

  const items: LookedUpItem[] = await Promise.all(
    targets.map(async (index) => {
      const medicine = medicines[index];
      const name = medicine.name.value?.trim() || "";
      const quantity = computeMedicineQuantity(medicine);
      const result = name ? await runCheckPrice({ medicine: name }) : null;
      return {
        index,
        label: labelOf(medicine),
        brandPrice: result && result.ok ? (result.brand_price ?? null) : null,
        genericPrice: result && result.ok ? (result.generic_price ?? null) : null,
        requiredQty: quantity.requiredQty,
        unit: quantity.unit,
      };
    }),
  );

  const priced = items.filter((item) => item.brandPrice !== null && item.genericPrice !== null);
  const missing = items.filter((item) => item.brandPrice === null || item.genericPrice === null);
  const brandTotal = priced.reduce((sum, item) => sum + (item.brandPrice ?? 0), 0);
  const genericTotal = priced.reduce((sum, item) => sum + (item.genericPrice ?? 0), 0);
  const sources = sourceLines(medicines, targets) ?? [];

  let text: string;
  if (priced.length === 0) {
    if (language === "bn-IN") {
      text = "এই ওষুধগুলোর আনুমানিক দাম আমাদের তালিকায় নেই। সঠিক দামের জন্য আপনার ফার্মাসিস্টের সাথে কথা বলুন।";
    } else if (language === "hi-IN") {
      text = "इन दवाओं की अनुमानित कीमत हमारी सूची में उपलब्ध नहीं है। सही कीमत के लिए अपने फार्मासिस्ट से पूछें।";
    } else {
      text = "Indicative prices for these medicines are not available right now. Please confirm actual prices with your pharmacist.";
    }
  } else if (language === "bn-IN") {
    const parts = priced.map((item) => `${item.label} প্রায় ₹${item.brandPrice} (জেনেরিক ₹${item.genericPrice})`);
    const totalClause =
      priced.length > 1
        ? `, তাই মোট খরচ প্রায় ₹${brandTotal} ব্র্যান্ড (জেনেরিক ₹${genericTotal})।`
        : "।";
    const missingLine = missing.length ? ` দাম পাওয়া যায়নি: ${missing.map((m) => m.label).join(", ")}।` : "";
    text = `সাধারণ তথ্য (আনুমানিক Jan Aushadhi / NPPA দাম) অনুযায়ী, ${parts.join(", ")}${totalClause}${missingLine} সঠিক প্যাক সাইজ ও দামের জন্য আপনার ফার্মাসিস্টের সাথে নিশ্চিত করুন।`;
  } else if (language === "hi-IN") {
    const parts = priced.map((item) => `${item.label} लगभग ₹${item.brandPrice} (जेनेरिक ₹${item.genericPrice})`);
    const totalClause =
      priced.length > 1
        ? `, इसलिए कुल खर्च लगभग ₹${brandTotal} ब्रांड (जेनेरिक ₹${genericTotal}) है।`
        : "।";
    const missingLine = missing.length ? ` कीमत उपलब्ध नहीं: ${missing.map((m) => m.label).join(", ")}।` : "";
    text = `सामान्य जानकारी (अनुमानित Jan Aushadhi / NPPA कीमत) के अनुसार, ${parts.join(", ")}${totalClause}${missingLine} सही पैक और कीमत के लिए अपने फार्मासिस्ट से पुष्टि करें।`;
  } else {
    const parts = priced.map((item) => `${item.label} costs about ₹${item.brandPrice} (generic ₹${item.genericPrice})`);
    const totalClause =
      priced.length > 1
        ? `, so the total is roughly ₹${brandTotal} brand (₹${genericTotal} generic).`
        : ".";
    const missingLine = missing.length ? ` Price unavailable for: ${missing.map((m) => m.label).join(", ")}.` : "";
    text = `Based on indicative Jan Aushadhi / NPPA prices, ${parts.join(", ")}${totalClause}${missingLine} Confirm actual prices with your pharmacist.`;
  }

  return {
    kind: "answer",
    text,
    sources,
    parts: [{ source: "general", text, sources: [] }],
  };
}
