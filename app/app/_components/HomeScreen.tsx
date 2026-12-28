"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/design/Button";
import { DottedCapsule } from "@/components/design/DottedCapsule";
import { Icon } from "@/components/design/Icon";
import { CAMERA } from "@/components/design/icons";
import { useApp } from "./app-context";
import { DemoChoices } from "./demo/DemoChoices";
import { ErrorAlert } from "./ErrorAlert";
import type { PhotoPickers } from "./use-photo-pickers";
import { useText } from "./use-text";

type HomeScreenProps = { error: string | null; pickers: PhotoPickers };

const PICTURE = "M4 5h16v14H4ZM4 17l5-5 4 4 3-3 4 4M15.5 9.5h.01";

/** Take photo and Upload, or Upload alone where there is no camera. */
function FileButtons({ pickers }: Pick<HomeScreenProps, "pickers">) {
  const words = useText().home;
  const router = useRouter();
  const { isSignedIn } = useApp();

  const onTakePhoto = () => {
    if (!isSignedIn) {
      router.push("/login?next=/app");
      return;
    }
    pickers.takePhoto();
  };

  const onUpload = () => {
    if (!isSignedIn) {
      router.push("/login?next=/app");
      return;
    }
    pickers.upload();
  };

  return (
    // They wrap when large text leaves no room for both on one line.
    <div className="flex flex-wrap gap-2">
      {pickers.hasCamera && (
        <Button className="animate-rise flex-[3] [animation-delay:120ms]" onClick={onTakePhoto}>
          <Icon d={CAMERA} />
          {words.takePhoto}
        </Button>
      )}
      <Button
        variant={pickers.hasCamera ? "white" : "black"}
        className="animate-rise flex-[2] [animation-delay:240ms]"
        onClick={onUpload}
      >
        <Icon d={PICTURE} />
        {words.upload}
      </Button>
      {pickers.inputs}
    </div>
  );
}

/**
 * A phone and a tablet show the capsule over the words. From 1100 wide the words
 * are on the left, on the clean side of the haze (R8.9).
 */
export function HomeScreen({ error, pickers }: HomeScreenProps) {
  const t = useText();
  const words = t.home;
  const { isSignedIn } = useApp();

  return (
    <main className="flex flex-1 flex-col px-5 tablet:mx-auto tablet:w-full tablet:max-w-140 large:max-w-6xl large:flex-row-reverse large:items-center large:gap-10 large:px-10">
      <div className="-mx-5 tablet:mx-0 tablet:flex tablet:flex-1 tablet:items-start tablet:pt-8 large:items-center large:pt-0">
        {/* Fills mobile width so the capsule aligns with header menu/edit buttons; shrinks on tablet/short screens. */}
        <DottedCapsule
          label={words.capsule}
          className="mx-auto mt-1 max-w-[50dvh] tablet:max-w-[38dvh] large:max-w-[min(32rem,65dvh)]"
        />
      </div>
      <div className="min-h-4 flex-1 tablet:flex-none large:hidden" />
      <div className="contents large:flex large:w-120 large:max-w-[55%] large:flex-col">
        <h1 className="animate-rise text-home tablet:text-[calc(56px*var(--text-scale))]">
          {words.headline} <span className="block text-ink-faded">{words.headlineFaded}</span>
        </h1>
        <p className="mt-3 hidden text-body text-ink-secondary large:block">{words.sentence}</p>
        <div className="min-h-4 flex-1 tablet:flex-none" />
        {!isSignedIn && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-card px-4 py-3 text-label text-ink-secondary">
            <span>{t.auth.notSignedInNotice}</span>
            <Link
              href="/login?next=/app"
              className="shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-label text-page"
            >
              {t.auth.signUp}
            </Link>
          </div>
        )}
        {error && <div className="mb-3"><ErrorAlert message={error} /></div>}
        <FileButtons pickers={pickers} />
        {/* A file can be dropped anywhere on Home; pressing this chooses one instead. */}
        <button
          type="button"
          className="animate-rise mt-3 hidden min-h-11 w-full cursor-pointer rounded-full border border-dashed border-ink/20 px-4 py-2 text-label text-ink-secondary [animation-delay:300ms] large:block"
          onClick={pickers.upload}
        >
          {words.drop}
        </button>
        <DemoChoices />
      </div>
    </main>
  );
}
