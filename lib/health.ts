import "server-only";
import { errorCode } from "@/lib/errors";
import { PING_TIMEOUT_MS } from "@/lib/services/timeouts";
import type { Service, ServiceName, Services } from "@/lib/services/types";

export type ServiceStatus = "ok" | "unreachable";
export type HealthReport = Record<"sarvam" | "database" | "storage", ServiceStatus>;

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
