// A made-up receipt, never a real document.
const RECEIPT = {
  shop: "Sample Medical Store",
  kind: "Cash memo",
  lines: [
    ["Item 1", "₹120.00"],
    ["Item 2", "₹85.00"],
    ["GST 5%", "₹10.25"],
  ],
  total: ["Total", "₹215.25"],
} as const;

/** The receipt drawn on Not a prescription when there is no photo of the patient's own. */
export function SampleReceipt() {
  return (
    <div className="text-label w-full max-w-60 tablet:max-w-75 rotate-2 rounded-2xl bg-card p-4">
      <p className="text-medicine text-center">{RECEIPT.shop}</p>
      <p className="text-center">{RECEIPT.kind}</p>
      <ul className="my-2 border-y border-dashed border-ink-secondary py-2">
        {RECEIPT.lines.map(([item, price]) => (
          <li key={item} className="flex justify-between gap-3">
            <span>{item}</span>
            <span>{price}</span>
          </li>
        ))}
      </ul>
      <p className="text-medicine flex justify-between gap-3">
        <span>{RECEIPT.total[0]}</span>
        <span>{RECEIPT.total[1]}</span>
      </p>
    </div>
  );
}
