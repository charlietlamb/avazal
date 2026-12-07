import { expect, test } from "bun:test";
import { withSecurityHeaders } from "../../src/http/security-headers";

const served = (response: Response) =>
  withSecurityHeaders(async () => response)(new Request("http://api.test/x"));

test("every response carries nosniff, HSTS and a referrer policy", async () => {
  const response = await served(Response.json({ ok: true }, { status: 201 }));
  expect(response.status).toBe(201);
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("strict-transport-security")).toBe(
    "max-age=63072000"
  );
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(await response.json()).toEqual({ ok: true });
});

test("a redirect with immutable headers keeps its location", async () => {
  const response = await served(Response.redirect("https://www.test/a", 308));
  expect(response.status).toBe(308);
  expect(response.headers.get("location")).toBe("https://www.test/a");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
});

test("a route's own policy is left alone", async () => {
  const response = await served(
    new Response("x", { headers: { "referrer-policy": "origin" } })
  );
  expect(response.headers.get("referrer-policy")).toBe("origin");
});

test("a streamed body still streams through", async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("data: 1\n\n"));
      controller.close();
    },
  });
  const response = await served(
    new Response(body, { headers: { "content-type": "text/event-stream" } })
  );
  expect(await response.text()).toBe("data: 1\n\n");
});
