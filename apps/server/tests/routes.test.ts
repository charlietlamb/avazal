import { describe, expect, test } from "bun:test";
import type { AuthInstance } from "@avazal/auth";
import { route } from "../src/routes";

const api = () => Promise.resolve(new Response("api"));
const deepHealth = () => Promise.resolve(new Response("deep health"));
const send = (path: string) =>
  route(
    new Request(`http://localhost${path}`),
    {} as AuthInstance,
    api,
    {},
    deepHealth,
    async () => undefined,
    {
      api: "https://api.work.avazal.com",
      site: "https://www.avazal.com",
      docs: "https://docs.avazal.com",
      aliases: [],
      allowLegacyTokens: true,
    },
    () => "https://api.work.avazal.com"
  );
const status = async (path: string) => {
  const response = await send(path);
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

  test("sends /healthz/deep to the deep health check", async () => {
    expect(await status("/healthz/deep")).toBe("deep health");
  });

  test("redirects /favicon.ico to the Avazal icon", async () => {
    const response = await send("/favicon.ico");
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(
      "https://www.avazal.com/icon.png"
    );
  });

  test("keeps unknown paths 404", async () => {
    expect(await status("/nope")).toBe(404);
  });
});
