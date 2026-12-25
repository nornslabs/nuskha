import "server-only";

/** Reads a server-side setting. Call it when needed, never at module scope. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}
