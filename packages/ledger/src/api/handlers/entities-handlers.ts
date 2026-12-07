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
import { askDetail } from "../services/ask-detail";
import { sourceCaller } from "../sources/source-caller";

export const EntitiesLive = HttpApiBuilder.group(
  LedgerApi,
  "entities",
  (handlers) =>
    Effect.gen(function* () {
      const read = yield* makeEntityReader(yield* LedgerDatabase);
      const inbox = yield* InboxStore;
      const openAsk = (ref: { kind: "ask"; id: AskId }) =>
        Effect.flatMap(Caller, ({ orgId }) =>
          askDetail(inbox, ref.id).pipe(
            Effect.catchTag("AskNotFound", () => Effect.fail(missing)),
            Effect.map(
              ({ hint, ...detail }): EntityView => ({
                entity: {
                  ...displayOf(orgId, ref, detail.item.title),
                  ...detail,
                },
                links: [],
                evidence: [],
                ...(hint === undefined ? {} : { omitted: hint }),
              })
            )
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
