import type { WorkSummary } from "@avazal/ledger/schema/work-list";
import { Effect } from "effect";
import type { Transport } from "./ledger-transport";

export interface BenchContext {
  readonly actor: string;
  readonly askId?: string;
  readonly asOfSeq: number;
  readonly eventId: string;
  readonly linkKey?: string;
  readonly name: string;
  readonly personId: string;
  readonly query: string;
  readonly sourceId?: string;
  readonly subject: string;
  readonly workEventId: string;
  readonly workId: string;
}

const read = (send: Transport, operation: string, body: object) =>
  Effect.flatMap(send(`/v1/${operation}`, body), (sent) =>
    sent.status === 200
      ? Effect.succeed(JSON.parse(sent.text))
      : Effect.dieMessage(
          `${operation} responded ${sent.status}: ${sent.text.slice(0, 300)}`
        )
  );

const GROUPS = ["needsYou", "waiting", "done"] as const;

const firstAsk = (send: Transport) =>
  Effect.map(
    Effect.forEach(GROUPS, (group) =>
      read(send, "inbox.list", { group, limit: 1 })
    ),
    (pages) => pages.find((page) => page.items.length > 0)?.items[0]?.ask
  );

export const benchContext = (send: Transport, query: string) =>
  Effect.gen(function* () {
    const work = yield* read(send, "work.list", { limit: 25 });
    const item = work.items.find(
      (entry: WorkSummary) => entry.people[0]?.person !== undefined
    );
    const personId = item?.people[0]?.person;
    if (item === undefined || personId === undefined) {
      return yield* Effect.dieMessage(
        "work.list returned no work item with a known person; seed or pick an org with linked work"
      );
    }
    const me = yield* read(send, "people.find", { me: true });
    const latest = yield* read(send, "events.search", { limit: 1 });
    const detail = yield* read(send, "work.get", { ref: item.item.id });
    const workEventId = detail.events[0].id;
    const links = yield* read(send, "links.list", { event: workEventId });
    const sources = yield* read(send, "sources.list", {});
    return {
      actor: latest.items[0].actor,
      askId: yield* firstAsk(send),
      asOfSeq: latest.asOfSeq,
      eventId: latest.items[0].id,
      linkKey: links.items[0]?.key,
      name: String(me.people[0]?.name ?? "").split(" ")[0] || "a",
      personId,
      query,
      sourceId: sources.items[0]?.id,
      subject: latest.items[0].subject,
      workEventId,
      workId: item.item.id,
    } satisfies BenchContext;
  });
