import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { checkHealth } from "@/lib/health";
import { getServices } from "@/lib/services";
import type { ServiceName } from "@/lib/services/types";
import { TEXT } from "@/lib/text";
import { refuseHealthCheck } from "@/lib/visitor-limit";

export const metadata: Metadata = { title: TEXT.health.title };

async function ServiceList() {
  // Without this the check would run once at build time and be cached.
  await connection();
  // The page runs the same check as /api/health, so it shares that limit.
  if (await refuseHealthCheck(await headers())) {
    return <p className="mt-6">{TEXT.errors.tooManyRequests}</p>;
  }
  const report = await checkHealth(getServices());

  return (
    <ul className="mt-6 divide-y">
      {(Object.keys(report) as ServiceName[]).map((name) => (
        <li key={name} className="flex justify-between gap-4 py-3">
          <span>{TEXT.health.services[name]}</span>
          <strong>{TEXT.health.status[report[name]]}</strong>
        </li>
      ))}
    </ul>
  );
}

export default function HealthPage() {
  return (
    <main className="mx-auto w-full max-w-md p-6">
      <h1 className="text-2xl font-semibold">{TEXT.health.title}</h1>
      <Suspense fallback={<p className="mt-6">{TEXT.health.checking}</p>}>
        <ServiceList />
      </Suspense>
    </main>
  );
}
