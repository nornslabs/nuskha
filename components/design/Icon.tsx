/** A 24-unit line icon. Pass its path as `d`; it is hidden from screen readers. */
export function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current stroke-2">
      <path d={d} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
