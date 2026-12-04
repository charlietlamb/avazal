import { EventStore, NotFound, Viewer } from "@avazal/ledger/store";
import { Effect, Layer } from "effect";

const page = { items: [], nextCursor: null } as const;
const person = { id: "per_charlie", name: "Charlie", match: "exact" } as const;
const people = { ...page, items: [person] };
const chain = { items: [], refs: [], truncated: false } as const;
const event = {
  type: "github.pr.opened",
  subject: "github:pr:spike:1193",
  title: "Ship event ledger spike",
} as const;
const write = {
  items: [{ status: "rejected", reason: "Fixture only" }],
} as const;
const trigger = {
  name: "Agent deploy",
  enabled: true,
  match: { chain: "p0-agent-deploy" },
  action: { kind: "agent", harness: "codex", model: "codex" },
} as const;
const storedTrigger = { id: "trg_deploy", ...trigger };

export const orgId = "org_demo";

export const store = Layer.mock(EventStore, {
  people: ({ query }) =>
    Effect.map(Viewer, (viewer) =>
      viewer.orgId === orgId && query === "Charlie" ? people : page
    ),
  timeline: () => Effect.succeed(page),
  chain: ({ ref }) =>
    ref === event.subject
      ? Effect.succeed(chain)
      : Effect.fail(
          new NotFound({ hint: "Search for a visible event first." })
        ),
  search: () => Effect.succeed(page),
  write: () => Effect.succeed(write),
  trigger: (query) =>
    Effect.succeed(
      query.op === "create"
        ? { ...page, items: [storedTrigger] }
        : query.op === "update"
          ? { ...page, items: [query.trigger] }
          : page
    ),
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
    page,
    "ledger:read",
    "read",
  ],
  ["chain", "chains.get", { ref: event.subject }, chain, "ledger:read", "read"],
  [
    "search",
    "events.search",
    { query: "shipped" },
    page,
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
