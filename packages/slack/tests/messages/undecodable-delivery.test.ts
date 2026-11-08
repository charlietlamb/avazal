import { describe, expect, test } from "bun:test";
import { Effect, Logger } from "effect";
import { decodeSlackDelivery } from "../../src/provider/slack-provider";

const decodeLogging = async (body: unknown) => {
  const lines: string[] = [];
  const capture = Logger.replace(
    Logger.defaultLogger,
    Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    })
  );
  const delivery = await Effect.runPromise(
    decodeSlackDelivery(JSON.stringify(body)).pipe(Effect.provide(capture))
  );
  return { delivery, lines };
};

const callback = (event: unknown) => ({
  type: "event_callback",
  team_id: "T1",
  event_id: "Ev1",
  event_time: 1,
  authorizations: [],
  event,
});

describe("undecodable Slack deliveries", () => {
  test("a known event that fails its schema is logged with its type", async () => {
    const { delivery, lines } = await decodeLogging(
      callback({ type: "reaction_added", event_ts: "1.0" })
    );
    expect(delivery.changes).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('message="slack delivery undecodable"');
    expect(lines[0]).toContain("eventType=reaction_added");
    expect(lines[0]).toContain("deliveryId=Ev1");
  });

  test("a delivery that fails the envelope is logged", async () => {
    const { delivery, lines } = await decodeLogging({ type: "event_callback" });
    expect(delivery.deliveryId.startsWith("undecodable:")).toBe(true);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("eventType=delivery");
  });

  test("an unhandled event type is not logged", async () => {
    const { lines } = await decodeLogging(
      callback({ type: "some_future_event", event_ts: "1.0" })
    );
    expect(lines).toEqual([]);
  });
});
