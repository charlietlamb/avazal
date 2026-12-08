import type { BenchContext } from "./bench-context";
import { type LedgerRead, rpc } from "./read-builders";

export const TARGET_MS = { prefix: 20, timeline: 20, work: 50, search: 200 };

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 14;
const TAIL_BEHIND = 100;

const entityTargets = (c: BenchContext) =>
  [
    ["event", c.eventId],
    ["subject", c.subject],
    ["work", c.workId],
    ["person", c.personId],
    ["source", c.sourceId],
    ["ask", c.askId],
    ["link", c.linkKey],
  ] as const;

const entities = (c: BenchContext) =>
  entityTargets(c).flatMap(([kind, id]) =>
    id === undefined
      ? []
      : [
          rpc(
            "entities.get",
            { ref: { kind, id } },
            `entities.get ${kind}`,
            kind === "work" ? { targetMs: TARGET_MS.work } : {}
          ),
        ]
  );

const optional = (
  id: string | undefined,
  make: (id: string) => LedgerRead[]
) => (id === undefined ? [] : make(id));

export const rpcReads = (c: BenchContext): readonly LedgerRead[] => {
  const to = new Date().toISOString();
  const from = new Date(Date.now() - WINDOW_DAYS * DAY_MS).toISOString();
  const person = { person: [c.personId] };
  return [
    rpc("events.search", { limit: 25 }, "events.search browse"),
    rpc(
      "events.search",
      { limit: 25, format: "preview" },
      "events.search preview"
    ),
    rpc(
      "events.search",
      { format: "preview", limit: 100 },
      "events.search Log page 100"
    ),
    rpc("events.search", { query: c.query, limit: 25 }, "events.search query", {
      targetMs: TARGET_MS.search,
    }),
    rpc(
      "events.search",
      { typePrefix: "github.deployment.", limit: 25 },
      "events.search typePrefix",
      { targetMs: TARGET_MS.prefix }
    ),
    rpc(
      "events.search",
      { type: "github.pull_request.merged", limit: 25 },
      "events.search type"
    ),
    rpc(
      "events.search",
      { subject: c.subject, limit: 25 },
      "events.search subject"
    ),
    rpc("events.search", { actor: c.actor, limit: 25 }, "events.search actor"),
    rpc("events.search", { ...person, limit: 25 }, "events.search person"),
    rpc(
      "events.search",
      { sourceKind: ["slack"], limit: 25 },
      "events.search sourceKind"
    ),
    rpc("events.search", { from, to, limit: 25 }, "events.search window"),
    rpc(
      "events.search",
      { limit: 100, format: "detailed" },
      "events.search limit 100 detailed"
    ),
    ...optional(c.sourceId, (source) => [
      rpc("events.search", { source, limit: 25 }, "events.search source"),
    ]),
    rpc(
      "events.tail",
      { afterSeq: c.asOfSeq - TAIL_BEHIND, limit: 100 },
      "events.tail"
    ),
    rpc(
      "events.tail",
      { afterSeq: c.asOfSeq - TAIL_BEHIND, limit: 100, ...person },
      "events.tail person"
    ),
    rpc("events.get", { id: c.eventId }, "events.get"),
    rpc(
      "events.get",
      { id: c.eventId, format: "detailed" },
      "events.get detailed"
    ),
    ...entities(c),
    rpc("timeline.get", { person: c.personId }, "timeline.get person", {
      targetMs: TARGET_MS.timeline,
    }),
    rpc("timeline.get", { actor: c.actor }, "timeline.get actor"),
    rpc("work.list", { limit: 25 }),
    rpc("work.list", { limit: 100 }, "work.list limit 100"),
    rpc("work.list", { board: "shipped", limit: 25 }, "work.list board"),
    rpc("work.list", { person: c.personId, limit: 25 }, "work.list person"),
    rpc("work.list", { q: "checkout", limit: 25 }, "work.list text"),
    rpc("work.list", { from, to, limit: 25 }, "work.list window"),
    rpc("work.get", { ref: c.workId }, "work.get", {
      targetMs: TARGET_MS.work,
    }),
    rpc("work.get", { ref: c.workId, format: "detailed" }, "work.get detailed"),
    rpc("work.get", { ref: c.workId, skip: 3 }, "work.get skip"),
    rpc("work.get", { ref: c.workEventId }, "work.get by event"),
    rpc("inbox.list", { group: "needsYou", limit: 25 }, "inbox.list needsYou"),
    rpc("inbox.list", { group: "waiting", limit: 25 }, "inbox.list waiting"),
    rpc("inbox.list", { group: "done", limit: 25 }, "inbox.list done"),
    rpc("inbox.counts", {}),
    ...optional(c.askId, (ask) => [rpc("inbox.get", { ask })]),
    rpc("links.list", { event: c.workEventId }),
    rpc("people.find", { name: c.name }, "people.find name"),
    rpc("people.find", { me: true }, "people.find me"),
    rpc("people.find", { actor: c.actor }, "people.find actor"),
    rpc("people.list", {}),
    rpc("people.directory", {}),
    rpc("people.suggestions", {}),
    rpc("members.list", {}),
    rpc("settings.get", {}),
    rpc("usage.get", {}),
    rpc("sources.catalog", {}),
    rpc("sources.list", {}),
    ...optional(c.sourceId, (id) => [
      rpc("sources.get", { id }),
      rpc("deliveries.list", { sourceId: id, limit: 25 }),
    ]),
    rpc("keys.list", {}, "keys.list", { session: true }),
    rpc("apps.list", {}, "apps.list", { session: true }),
  ];
};
