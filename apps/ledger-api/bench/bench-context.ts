import type { WorkSummary } from "@avazal/ledger/schema/work-list";
import { Effect } from "effect";
import type { BenchContext } from "./ledger-reads";
import type { Transport } from "./ledger-transport";

const read = (send: Transport, operation: string, body: object) =>
  Effect.flatMap(send(`/v1/${operation}`, body), (sent) =>
    sent.status === 200
      ? Effect.succeed(JSON.parse(sent.text))
      : Effect.dieMessage(
          `${operation} responded ${sent.status}: ${sent.text.slice(0, 300)}`
        )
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
    const name = String(me.people[0]?.name ?? "").split(" ")[0] || "a";
    return {
      name,
      personId,
      query,
      workId: item.item.id,
    } satisfies BenchContext;
  });
