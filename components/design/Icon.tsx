const LINE = "size-5 fill-none stroke-current stroke-2";

/**
 * A 24-unit icon. Pass its path as `d`; it is hidden from screen readers.
 * It is a line icon unless `className` gives another size, fill and stroke.
 */
export function Icon({ d, className = LINE }: { d: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 ${className}`}>
      <path d={d} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
