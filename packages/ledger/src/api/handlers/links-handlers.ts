import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { LinkStore } from "../../links/store/link-store";
import { LedgerApi } from "../ledger-api";
import { decideLink } from "../services/link-decisions";
import { asViewer } from "../services/viewer-of";
import { firstWithin } from "../services/within-budget";

const LOWER_RANKED =
  "the rest rank lower; open an evidence event with events.get for its full text.";

export const LinksLive = HttpApiBuilder.group(LedgerApi, "links", (handlers) =>
  Effect.map(LinkStore, (store) =>
    handlers
      .handle("list", ({ payload }) =>
        asViewer(
          Effect.map(store.eventLinks(payload.event), (links) =>
            firstWithin(links, (items) => ({ items }), LOWER_RANKED)
          )
        )
      )
      .handle("decide", ({ payload }) =>
        decideLink(payload).pipe(Effect.provideService(LinkStore, store))
      )
  )
);
