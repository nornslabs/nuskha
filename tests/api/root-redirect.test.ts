import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { expect, test } from "vitest";
import nextConfig from "@/next.config";

test("does not send a visitor at / anywhere else (R11.1)", async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: "https://nuskha.test/",
    nextConfig,
  });

  expect(response.status).toBe(200);
  expect(response.headers.get("location")).toBeNull();
});
