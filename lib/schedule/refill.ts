import type { Field } from "@/lib/records";

export type RefillDateInfo = {
  endDate: Date;
  formattedDate: string;
  message: string;
};

/**
 * Compute the course end / refill date from `createdAt + days` only when
 * `days.state === "ok"` and `days.value > 0` (S1).
 */
export function courseEndDate(
  createdAt: string | Date | null | undefined,
  days: Field<number>,
): RefillDateInfo | null {
  if (days.state !== "ok" || days.value === null || days.value <= 0) return null;
  const start = createdAt ? new Date(createdAt) : new Date();
  if (Number.isNaN(start.getTime())) return null;

  const endDate = new Date(start.getTime() + days.value * 24 * 60 * 60 * 1000);
  const formattedDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(endDate);

  return {
    endDate,
    formattedDate,
    message: `This course ends on ${formattedDate}, refill after that.`,
  };
}
