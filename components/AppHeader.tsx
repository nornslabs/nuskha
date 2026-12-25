import type { Language } from "@/lib/records";
import { TEXT } from "@/lib/text";
import { Icon } from "./design/Icon";
import { IconButton } from "./design/IconButton";
import { LanguageControl } from "./LanguageControl";

const MENU = "M4 9h16M4 15h10";
const NEW = "M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4Z";

type AppHeaderProps = {
  title: string;
  /** The explanation language. Left out once a prescription is being read, as it can no longer change. */
  language?: { value: Language; onChange: (language: Language) => void };
  onMenu?: () => void;
  onNewPrescription: () => void;
};

/** Menu, the screen's title, the language and a new prescription. Sits on the haze, so ink only. */
export function AppHeader({ title, language, onMenu, onNewPrescription }: AppHeaderProps) {
  const words = TEXT.header;

  return (
    <header className="flex items-center px-2 pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-1">
      <IconButton variant="text" label={words.menu} onClick={onMenu}>
        <Icon d={MENU} />
      </IconButton>
      <span className="min-w-0 flex-1 truncate text-medicine">{title}</span>
      {language && <LanguageControl {...language} />}
      <IconButton variant="text" label={words.newPrescription} onClick={onNewPrescription}>
        <Icon d={NEW} />
      </IconButton>
    </header>
  );
}
