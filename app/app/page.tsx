import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/design/Button";
import { DottedCapsule } from "@/components/design/DottedCapsule";
import { Haze } from "@/components/design/Haze";
import { Icon } from "@/components/design/Icon";
import { TEXT } from "@/lib/text";
import { HomeMessageBox } from "./_components/HomeMessageBox";

const CAMERA = "M4 8h3l1.5-2.5h7L17 8h3v11H4ZM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z";
const PICTURE = "M4 5h16v14H4ZM4 17l5-5 4 4 3-3 4 4M15.5 9.5h.01";

export default function AppPage() {
  const words = TEXT.home;

  return (
    <div className="relative isolate mx-auto flex w-full max-w-md flex-1 flex-col">
      <Haze size="top" />
      <AppHeader title={TEXT.appName} />
      <main className="flex flex-1 flex-col px-5">
        {/* Shrinks on a short screen, so the buttons stay in view. */}
        <DottedCapsule label={words.capsule} className="mx-auto mt-1 max-w-[42dvh]" />
        <div className="min-h-4 flex-1" />
        <h1 className="animate-rise text-home">
          {words.headline} <span className="block text-ink-faded">{words.headlineFaded}</span>
        </h1>
        <div className="min-h-4 flex-1" />
        {/* They wrap when large text leaves no room for both on one line. */}
        <div className="flex flex-wrap gap-2">
          <Button className="animate-rise flex-[3] [animation-delay:120ms]">
            <Icon d={CAMERA} />
            {words.takePhoto}
          </Button>
          <Button variant="white" className="animate-rise flex-[2] [animation-delay:240ms]">
            <Icon d={PICTURE} />
            {words.upload}
          </Button>
        </div>
      </main>
      <footer className="px-3 pt-3.5 pb-3.5">
        <p className="mb-3 px-2 text-safety text-ink-secondary">{TEXT.safetyLine}</p>
        <HomeMessageBox />
      </footer>
    </div>
  );
}
