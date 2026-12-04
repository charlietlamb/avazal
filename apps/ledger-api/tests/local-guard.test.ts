import { expect, test } from "bun:test";
import { ORIGIN, withLedger } from "./contract-server";

test("only loopback hosts and same-origin browser requests can reach the API", () =>
  withLedger(async (fetch) => {
    const path = "/v1/openapi.json";
    for (const request of [
      new Request(`${ORIGIN}${path}`, {
        headers: { Origin: "https://untrusted.example" },
      }),
      new Request(`${ORIGIN}${path}`, {
        headers: { Host: "untrusted.example" },
      }),
      new Request(`http://untrusted.example${path}`),
      new Request(`${ORIGIN}/mcp`, { headers: { Origin: "null" } }),
    ]) {
      expect((await fetch(request)).status).toBe(403);
    }
    expect(
      (
        await fetch(
          new Request(`${ORIGIN}${path}`, { headers: { Origin: ORIGIN } })
        )
      ).status
    ).toBe(200);
  }));
