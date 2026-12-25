import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { expect, test } from "vitest";
import nextConfig from "@/next.config";

test("sends a visitor at / to the app without caching the redirect", async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: "https://nuskha.test/",
    nextConfig,
  });

  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://nuskha.test/app");
});
