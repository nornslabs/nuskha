/** P4: an error's message can echo content or keys, so only codes are logged. */
export function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const { statusCode, code } = error as { statusCode?: unknown; code?: unknown };
  return String(statusCode ?? code ?? error.name);
}
