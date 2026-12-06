import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import {
  eventActorName,
  eventSource,
} from "@/ledger/features/timeline/timeline-event-actor";

const event = (type: string, name?: string) =>
  ({
    type,
    refs: [],
    ...(name === undefined
      ? {}
      : { person: { id: "per_x", name } }),
  }) as unknown as EventView;

test("a custom webhook event type falls back to the webhook source", () => {
  expect(eventSource(event("deploy.finished"))).toBe("webhook");
  expect(eventSource(event(""))).toBe("webhook");
  expect(eventSource(event("github.pull_request.opened"))).toBe("github");
});

test("the actor is a first name, never blank", () => {
  expect(eventActorName(event("slack.message.posted", "Ada Lovelace"))).toBe(
    "Ada"
  );
  expect(eventActorName(event("slack.message.posted", "  "))).toBe("Slack");
  expect(eventActorName(event("github.commit.pushed", ""))).toBe("GitHub");
  expect(eventActorName(event("deploy.finished"))).toBe("Webhook");
});
