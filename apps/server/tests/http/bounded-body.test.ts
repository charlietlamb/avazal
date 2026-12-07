import { expect, test } from "bun:test";
import type { AuthInstance } from "@avazal/auth";
import { withBoundedBody } from "../../src/http/bounded-body";
import { route } from "../../src/routes";

const echo = async (request: Request) => new Response(await request.text());

const register = (body: BodyInit) => {
  const seen: string[] = [];
  const auth = {
    handler: async (request: Request) => {
      seen.push(await request.text());
      return Response.json({ client_id: "avz_ci_1" }, { status: 201 });
    },
  } as unknown as AuthInstance;
  const reply = route(
    new Request("http://localhost/api/auth/oauth2/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    }),
    auth,
    echo,
    echo,
    {},
    async () => new Response(),
    async () => undefined
  );
  return { reply, seen };
};

const trickle = (chunks: number, size: number, pauseMillis = 0) =>
  new ReadableStream<Uint8Array>({
    async start(controller) {
      for (let index = 0; index < chunks; index++) {
        await Bun.sleep(pauseMillis);
        controller.enqueue(new Uint8Array(size).fill(65));
      }
      controller.close();
    },
  });

test("an oversized client registration never reaches the auth server", async () => {
  const { reply, seen } = register(
    JSON.stringify({ client_name: "A".repeat(20_000_000) })
  );
  expect((await reply).status).toBe(413);
  expect(seen).toEqual([]);
});

test("an oversized body without a length is cut off while it streams", async () => {
  const { reply, seen } = register(trickle(100, 1024));
  expect((await reply).status).toBe(413);
  expect(seen).toEqual([]);
});

test("a registration within the limit reaches the auth server intact", async () => {
  const body = JSON.stringify({ redirect_uris: ["https://client.test/cb"] });
  const { reply, seen } = register(body);
  expect((await reply).status).toBe(201);
  expect(seen).toEqual([body]);
});

test("a body that trickles in past the deadline is refused", async () => {
  const response = await withBoundedBody(
    new Request("http://localhost/api/auth/sign-in/social", {
      method: "POST",
      body: trickle(3, 1, 50),
    }),
    { bytes: 1024, millis: 20 },
    echo
  );
  expect(response.status).toBe(408);
});

test("a stalled body is cancelled once the deadline passes", async () => {
  let cancelled = false;
  const stalled = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(1));
    },
    cancel() {
      cancelled = true;
    },
  });
  const response = await withBoundedBody(
    new Request("http://localhost/api/auth/sign-in/social", {
      method: "POST",
      body: stalled,
    }),
    { bytes: 1024, millis: 20 },
    echo
  );
  expect(response.status).toBe(408);
  await Bun.sleep(0);
  expect(cancelled).toBe(true);
});

test("a request without a body reaches the handler untouched", async () => {
  const request = new Request("http://localhost/api/auth/get-session");
  const response = await withBoundedBody(
    request,
    { bytes: 1, millis: 1 },
    async (seen) => new Response(String(seen === request))
  );
  expect(await response.text()).toBe("true");
});
