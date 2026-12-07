import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { InboxStore } from "../../inbox/inbox-store";
import type { EntityView } from "../../schema/entities-get";
import type { AskId } from "../../schema/ids";
import { displayOf, missing } from "../../store/entities/entity-shape";
import { makeEntityReader } from "../../store/entities/read-entity";
import { Caller } from "../caller";
import { LedgerApi } from "../ledger-api";
import { sourceCaller } from "../sources/source-caller";
import { asViewer } from "../services/viewer-of";
import { firstWithin, trimmed } from "../services/within-budget";

const OLDER_EVENTS = "open the thread in its source for the rest.";

export const EntitiesLive = HttpApiBuilder.group(
  LedgerApi,
  "entities",
  (handlers) =>
    Effect.gen(function* () {
      const read = yield* makeEntityReader(yield* LedgerDatabase);
      const inbox = yield* InboxStore;
      const openAsk = (ref: { kind: "ask"; id: AskId }) =>
        Effect.flatMap(Caller, ({ orgId }) =>
          asViewer(inbox.get(ref.id)).pipe(
            Effect.catchTag("AskNotFound", () => Effect.fail(missing)),
            Effect.map((detail): EntityView => {
              const { hint, ...view } = firstWithin(
                detail.thread.map(trimmed),
                (thread) => ({
                  entity: {
                    ...displayOf(orgId, ref, detail.item.title),
                    ...detail,
                    thread,
                  },
                  links: [],
                  evidence: [],
                }),
                OLDER_EVENTS
              );
              return hint === undefined ? view : { ...view, omitted: hint };
            })
          )
        );
      return handlers.handle("get", ({ payload: { ref, format } }) =>
        ref.kind === "ask"
          ? openAsk(ref)
          : Effect.flatMap(
              ref.kind === "source" ? sourceCaller : Caller,
              (caller) => read(caller, { ref, format })
            )
      );
    })
);
