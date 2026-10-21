import { describe, expect, test } from "bun:test";
import type { AuthInstance } from "@avazal/auth";
import { route } from "../src/routes";

const api = () => Promise.resolve(new Response("api"));
const status = async (path: string) => {
  const response = await route(
    new Request(`http://localhost${path}`),
    {} as AuthInstance,
    api,
    {}
  );
  return response.status === 200 ? await response.text() : response.status;
};

describe("route", () => {
  test("sends every /v1 group and webhooks to the API", async () => {
    for (const path of [
      "/v1/billing",
      "/v1/mail/threads",
      "/v1/org/settings",
      "/webhooks/gmail",
    ]) {
      expect(await status(path)).toBe("api");
    }
  });

  test("keeps unknown paths 404", async () => {
    expect(await status("/nope")).toBe(404);
  });
});
