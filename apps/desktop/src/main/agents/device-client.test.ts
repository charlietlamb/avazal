import { expect, test } from "bun:test";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { DeviceSessionEnded, makeDeviceClient } from "./device-client";

test("device client sends desktop authentication, decodes boundaries and absorbs cookies", async () => {
  const requests: {
    path: string;
    cookie: string | null;
    origin: string | null;
    body: unknown;
  }[] = [];
  const cookies: string[] = [];
  let status = 200;
  let session: unknown = {
    user: { id: "sam" },
    session: { activeOrganizationId: "org" },
  };
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: async (request) => {
      const path = new URL(request.url).pathname;
      requests.push({
        path,
        cookie: request.headers.get("cookie"),
        origin: request.headers.get("electron-origin"),
        body:
          request.method === "PUT" || path.endsWith("/events")
            ? await request.json()
            : null,
      });
      if (status !== 200) {
        return new Response("failed", { status });
      }
      let body: unknown = { state: "cancelled" };
      if (path.endsWith("get-session")) {
        body = session;
      }
      if (path.endsWith("/claim")) {
        body = null;
      }
      return Response.json(body, {
        headers: { "set-cookie": "device_test=rotated; Path=/" },
      });
    },
  });
  const client = makeDeviceClient(server.url.href, {
    header: () => "better-auth.session_token=test-only",
    merge: (set) => {
      cookies.push(...set);
    },
    writing: () => false,
    clear: () => undefined,
    flushed: () => Promise.resolve(),
  });
  const signal = AbortSignal.timeout(5000);
  try {
    expect(await client.session(signal)).toBe("org:sam");
    expect(
      await client.claim(AgentDeviceId.make("adev_test"), signal)
    ).toBeNull();
    expect(
      await client.events(AgentRunId.make("arun_test"), { events: [] }, signal)
    ).toEqual({ state: "cancelled" });
    expect(requests[0]?.cookie).toBe("better-auth.session_token=test-only");
    expect(requests[0]?.origin).toBeTruthy();
    expect(requests.at(-1)?.body).toEqual({ events: [] });
    expect(cookies).toHaveLength(3);
    session = null;
    await expect(client.session(signal)).rejects.toBeInstanceOf(
      DeviceSessionEnded
    );
    status = 401;
    await expect(client.session(signal)).rejects.toBeInstanceOf(
      DeviceSessionEnded
    );
    status = 500;
    await expect(client.session(signal)).rejects.toThrow("500");
  } finally {
    await server.stop(true);
  }
});
