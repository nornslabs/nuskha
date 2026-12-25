export function ErrorAlert({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-2xl border border-warning bg-card p-3 text-warning">
      {message}
    </p>
  );
}
