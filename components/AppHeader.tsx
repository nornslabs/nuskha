import { TEXT } from "@/lib/text";
import { Button } from "./design/Button";
import { Icon } from "./design/Icon";
import { IconButton } from "./design/IconButton";

const MENU = "M4 9h16M4 15h10";
const CHEVRON = "M6 9l6 6 6-6";
const NEW = "M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4Z";

/** Menu, the screen's title, the language and a new prescription. Sits on the haze, so ink only. */
export function AppHeader({ title }: { title: string }) {
  const words = TEXT.header;

  return (
    <header className="flex items-center px-2 py-1">
      <IconButton variant="text" label={words.menu}>
        <Icon d={MENU} />
      </IconButton>
      <span className="min-w-0 flex-1 truncate text-medicine">{title}</span>
      <Button variant="text" className="gap-1! px-2!" aria-label={words.language(words.languageName)}>
        {words.languageName}
        <Icon d={CHEVRON} />
      </Button>
      <IconButton variant="text" label={words.newPrescription}>
        <Icon d={NEW} />
      </IconButton>
    </header>
  );
}
