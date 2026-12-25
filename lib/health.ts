import "server-only";
import type { Service, ServiceName, Services } from "@/lib/services/types";

export type ServiceStatus = "ok" | "unreachable";
export type HealthReport = Record<ServiceName, ServiceStatus>;

const PING_TIMEOUT_MS = 5_000;

function withTimeout(work: Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error("ping timed out");
      error.name = "Timeout";
      reject(error);
    }, PING_TIMEOUT_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/** P4: an error's message can echo content or keys, so only codes are logged. */
function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const { statusCode, code } = error as { statusCode?: unknown; code?: unknown };
  return String(statusCode ?? code ?? error.name);
}

async function checkService(name: ServiceName, service: Service): Promise<ServiceStatus> {
  try {
    await withTimeout(service.ping());
    return "ok";
  } catch (error) {
    console.error(`health: ${name} unreachable (${errorCode(error)})`);
    return "unreachable";
  }
}

export async function checkHealth(services: Services): Promise<HealthReport> {
  const [sarvam, database, storage] = await Promise.all([
    checkService("sarvam", services.sarvam),
    checkService("database", services.database),
    checkService("storage", services.storage),
  ]);
  return { sarvam, database, storage };
}
