import { TEXT } from "@/lib/text";

export default function AppPage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col p-6">
      <header>
        <h1 className="text-2xl font-semibold">{TEXT.appName}</h1>
      </header>
      <main className="flex-1" />
      <footer className="text-sm">{TEXT.safetyLine}</footer>
    </div>
  );
}
