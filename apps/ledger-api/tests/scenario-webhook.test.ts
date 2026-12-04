import { expect, test } from "bun:test";
import type { EventInput } from "@avazal/ledger/event";
import { EventStore, Viewer } from "@avazal/ledger/store";
import { Effect, Layer } from "effect";
import { orgId } from "./contract-cases";
import {
  fixture,
  labSource,
  loadSources,
  signedRequest,
  sourceId,
  withScenarioApp,
} from "./scenario-webhook-fixture";

const testStore = (calls: unknown[]) =>
  Layer.mergeAll(
    Layer.mock(EventStore, {
      append: (sourceId, events) =>
        Effect.map(Viewer, ({ orgId }) => {
          calls.push({ orgId, sourceId, events });
          return { items: [] };
        }),
    }),
    Layer.succeed(Viewer, { orgId })
  );

test("webhook intake is disabled until lab sources are configured", async () => {
  const calls: unknown[] = [];
  await withScenarioApp(testStore(calls), async (fetch) => {
    const response = await fetch(signedRequest(JSON.stringify(fixture)));
    expect(response.status).toBe(404);
  });
  expect(calls).toEqual([]);
});

test("lab source setup rejects duplicate or invalid configuration without leaking keys", async () => {
  const malformedKey = "whsec_not-a-real-signing-key";
  for (const sources of [
    [labSource, labSource],
    [{ ...labSource, sourceId: "not-a-source" }],
    [{ ...labSource, secret: malformedKey }],
  ]) {
    try {
      await Effect.runPromise(loadSources(sources));
      throw new Error("Invalid lab sources unexpectedly loaded");
    } catch (error) {
      const message = String(error);
      expect(message).toContain("Expected up to 32 unique lab source IDs");
      expect(message).not.toContain(malformedKey);
      expect(message).not.toContain(labSource.secret);
    }
  }
});

test("only visible, signed, bounded fixtures can append in the local viewer's org", async () => {
  const calls: unknown[] = [];
  const body = JSON.stringify(fixture, null, 2);
  const wrongSource = {
    sourceId: "src_linear",
    secret: `whsec_${Buffer.alloc(32, 42).toString("base64")}`,
  };
  await withScenarioApp(
    testStore(calls),
    async (fetch) => {
      const original = signedRequest(body);
      const stale = Math.floor(Date.now() / 1000) - 301;
      const nested = `${"[".repeat(20)}0${"]".repeat(20)}`;
      const invalid = [
        [
          403,
          signedRequest(body, { headers: { origin: "http://example.com" } }),
        ],
        [404, signedRequest(body, { pathSource: "src_unknown" })],
        [405, new Request(original.url)],
        [
          415,
          signedRequest(body, { headers: { "content-type": "text/plain" } }),
        ],
        [401, signedRequest(body, { pathSource: wrongSource.sourceId })],
        [401, signedRequest(body, { timestamp: stale })],
        [
          401,
          new Request(original.url, {
            method: "POST",
            body,
            headers: { "content-type": "application/json" },
          }),
        ],
        [
          401,
          new Request(original.url, {
            method: "POST",
            body: `${body} `,
            headers: original.headers,
          }),
        ],
        [400, signedRequest("not json")],
        [
          400,
          signedRequest(
            JSON.stringify({ ...fixture, organizationId: "foreign" })
          ),
        ],
        [
          400,
          signedRequest(
            JSON.stringify({
              ...fixture,
              data: { ...fixture.data, title: "a".repeat(301) },
            })
          ),
        ],
        [
          400,
          signedRequest(body.replace('"number": 42', `"number": ${nested}`)),
        ],
        [413, signedRequest(body.padEnd(128 * 1024 + 1))],
      ] as const;

      for (const [status, request] of invalid) {
        expect((await fetch(request)).status).toBe(status);
      }
      expect(calls).toEqual([]);
      expect((await fetch(original)).status).toBe(202);
    },
    [labSource, wrongSource]
  );

  const { id, metadata, ...fields } = fixture.data;
  const expectedEvent: EventInput = {
    ...fields,
    type: fixture.type,
    idempotencyKey: id,
    data: metadata,
  };
  expect(calls).toEqual([{ orgId, sourceId, events: [expectedEvent] }]);
});
