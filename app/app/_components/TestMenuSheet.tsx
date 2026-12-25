"use client";

import { Sheet } from "@/components/design/Sheet";
import { SAMPLE_SCREENS, type TestScreenId } from "@/lib/sample-screens";

export function TestMenuSheet({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (screen: TestScreenId) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Test menu">
      <ul className="flex flex-col gap-2">
        {SAMPLE_SCREENS.map((screen) => (
          <li key={screen.id}>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSelect(screen.id);
              }}
              className="flex w-full flex-col rounded-2xl border border-hairline bg-card p-3 text-left transition-colors hover:bg-tint"
            >
              <span className="font-semibold text-body">{screen.title}</span>
              <span className="text-label text-ink-secondary">{screen.description}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
