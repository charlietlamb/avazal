import type { FixtureEvent } from "../fixture-event";
import { makeHardSet } from "./hard-set";

export const urlPattern = /https?:\/\//;
export const set = makeHardSet();

const events = new Map(
  set.events.map((event) => [event.input.idempotencyKey, event])
);

export const byId = new Map(set.workItems.map((item) => [item.id, item]));

export const real = (category: string) =>
  set.workItems.filter((item) => !item.decoy && item.category === category);

const eventsOf = (id: string) =>
  (byId.get(id)?.events ?? [])
    .map((key) => events.get(key))
    .filter((event) => event !== undefined);

export const threadOf = (id: string) =>
  eventsOf(id).filter(({ input }) => input.type.startsWith("slack."));

export const find = (id: string, type: string) =>
  eventsOf(id).find(({ input }) => input.type === type);

export const linksOf = (id: string) =>
  set.links.filter((link) => link.workItem === id);

export const keyOf = (id: string) =>
  (byId.get(id)?.anchors.ticket ?? "").replace("linear:", "");

export const numberOf = (id: string) =>
  (byId.get(id)?.anchors.pr ?? "").split("/").at(-1) ?? "";

export const blob = (event: FixtureEvent | undefined) =>
  `${event?.input.title} ${event?.input.text ?? ""} ${event?.input.url ?? ""} ${JSON.stringify(event?.input.data)}`;

export const hasIds = (id: string, text: string) =>
  urlPattern.test(text) || text.includes(keyOf(id));
