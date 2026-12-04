import {
  EventStore,
  InvalidQuery,
  NotFound,
  Viewer,
} from "@avazal/ledger/store";
import { Effect, Layer } from "effect";

const page = { items: [], nextCursor: null } as const;
const person = { id: "per_charlie", name: "Charlie", match: "exact" } as const;
const people = { ...page, items: [person] };
const event = {
  type: "github.pr.opened",
  subject: "github:pr:spike:1193",
  title: "Ship event ledger spike",
} as const;
export const orgId = "org_demo";

const storedEvent = {
  ...event,
  id: "evt_0123456789abcdefghijklmnop",
  seq: 1,
  organizationId: orgId,
  sourceId: "src_github",
  occurredAt: "2026-12-04T10:00:00Z",
  receivedAt: "2026-12-04T10:00:01Z",
  timeSource: "occurred",
  dedupeKey: "fixture",
} as const;
const search = { ...page, items: [storedEvent] };
const timeline = {
  ...page,
  items: [{ ref: event.subject, latest: storedEvent }],
};
const chain = { items: [storedEvent], refs: [], truncated: false } as const;
const write = { items: [{ status: "created", event: storedEvent }] } as const;
const trigger = {
  name: "Agent deploy",
  enabled: true,
  match: { chain: "p0-agent-deploy" },
  action: { kind: "agent", harness: "codex", model: "codex" },
} as const;
const storedTrigger = { id: "trg_deploy", ...trigger };

const cursorError = new InvalidQuery({ hint: "Use the returned nextCursor." });
const triggerMissing = new NotFound({ hint: "List existing triggers." });

export const store = Layer.mock(EventStore, {
  people: ({ query }) =>
    Effect.map(Viewer, (viewer) =>
      viewer.orgId === orgId && query === "Charlie" ? people : page
    ),
  timeline: ({ cursor }) =>
    cursor ? Effect.fail(cursorError) : Effect.succeed(timeline),
  chain: ({ ref }) =>
    ref === event.subject
      ? Effect.succeed(chain)
      : Effect.fail(
          new NotFound({ hint: "Search for a visible event first." })
        ),
  search: ({ cursor }) =>
    cursor ? Effect.fail(cursorError) : Effect.succeed(search),
  write: () => Effect.succeed(write),
  trigger: (query) => {
    if (query.op === "create") {
      return Effect.succeed({ ...page, items: [storedTrigger] });
    }
    if (query.op === "update") {
      return Effect.succeed({ ...page, items: [query.trigger] });
    }
    return query.op === "delete" && query.id !== storedTrigger.id
      ? Effect.fail(triggerMissing)
      : Effect.succeed(page);
  },
});

export const cases = [
  [
    "people",
    "people.find",
    { query: "Charlie" },
    people,
    "ledger:read",
    "read",
  ],
  [
    "timeline",
    "timeline.get",
    { person: person.id },
    timeline,
    "ledger:read",
    "read",
  ],
  ["chain", "chains.get", { ref: event.subject }, chain, "ledger:read", "read"],
  [
    "search",
    "events.search",
    { query: "shipped" },
    search,
    "ledger:read",
    "read",
  ],
  [
    "log",
    "events.write",
    { sourceId: "src_github", events: [event] },
    write,
    "ledger:write",
    "write",
  ],
  ["triggers", "triggers.list", { op: "list" }, page, "triggers:write", "read"],
  [
    "triggers",
    "triggers.create",
    { op: "create", trigger },
    { ...page, items: [storedTrigger] },
    "triggers:write",
    "write",
  ],
  [
    "triggers",
    "triggers.update",
    { op: "update", trigger: storedTrigger },
    { ...page, items: [storedTrigger] },
    "triggers:write",
    "write",
  ],
  [
    "triggers",
    "triggers.delete",
    { op: "delete", id: storedTrigger.id },
    page,
    "triggers:write",
    "delete",
  ],
] as const;
