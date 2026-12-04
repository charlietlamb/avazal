import { describe, expect, test } from "bun:test";
import { DateTime, Effect, Either } from "effect";
import { SourceId } from "../../src/schema/ids";
import { genericAdapter } from "../../src/sources/generic/generic-adapter";
import type { Mapping } from "../../src/sources/generic/mapping";
import type { StoredDelivery } from "../../src/sources/source-adapter";

const delivery = (body: unknown): StoredDelivery => ({
  body,
  deliveryId: "dlv_1",
  headers: {},
  receivedAt: DateTime.unsafeMake(Date.UTC(2026, 11, 4)),
  sourceId: SourceId.make("src_deploys"),
});

const map = (body: unknown, mapping?: Mapping) =>
  Effect.runSync(
    Effect.either(genericAdapter.map(delivery(body), { mapping }))
  );

const deploys: Mapping = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "deploy:{$.id}",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha} to {$root.env}",
  occurredAt: "$.at",
};

describe("generic mapping", () => {
  test("an unmapped delivery lands as one generic.received event", () => {
    const result = map({ hello: 1 });
    expect(Either.getOrThrow(result)).toEqual([
      expect.objectContaining({
        slot: "root",
        event: expect.objectContaining({
          type: "generic.received",
          subject: "delivery:dlv_1",
          data: { hello: 1 },
        }),
      }),
    ]);
  });

  test("each item maps by JSON path, with its own slot and event key", () => {
    const body = {
      service: "api",
      env: "prod",
      items: [
        { id: "d2", sha: "bbb", at: "2026-12-04T10:00:00Z" },
        { id: "d1", sha: "aaa" },
      ],
    };
    const outputs = Either.getOrThrow(map(body, deploys));
    expect(
      outputs.map(({ slot, eventKey, event }) => [
        slot,
        eventKey,
        event.title,
        event.subject,
      ])
    ).toEqual([
      ["d2", "deploy:d2", "Deployed bbb to prod", "service:api"],
      ["d1", "deploy:d1", "Deployed aaa to prod", "service:api"],
    ]);
    expect(outputs[0]?.event.occurredAt).toBeDefined();
  });

  test("an item without a slot path is slotted by its content, not its position", () => {
    const { slot: _, ...unslotted } = deploys;
    const one = Either.getOrThrow(
      map({ items: [{ id: "a", sha: "1" }], service: "s", env: "e" }, unslotted)
    );
    const two = Either.getOrThrow(
      map(
        {
          items: [
            { id: "b", sha: "2" },
            { id: "a", sha: "1" },
          ],
          service: "s",
          env: "e",
        },
        unslotted
      )
    );
    expect(two[1]?.slot).toBe(one[0]?.slot);
  });

  test("a missing required field, a non-array each or over 100 items fails", () => {
    const items = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        id: `d${index}`,
        sha: "x",
      }));
    expect(
      [
        map({ items: [{ id: "d1" }], service: "s", env: "e" }, deploys),
        map({ items: "nope", service: "s", env: "e" }, deploys),
        map({ items: items(101), service: "s", env: "e" }, deploys),
      ].map(Either.isLeft)
    ).toEqual([true, true, true]);
    expect(
      Either.isRight(
        map({ items: items(100), service: "s", env: "e" }, deploys)
      )
    ).toBe(true);
  });
});
