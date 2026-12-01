import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { accountSources } from "../accounts/sources";
import { delegateWith } from "../delegate";
import { openPage } from "../page";

export const PublicAccountsLive = HttpApiBuilder.group(
  PublicApi,
  "accounts",
  (handlers) =>
    handlers.handle("list", ({ payload }) =>
      Effect.flatMap(openPage("accounts.list", payload), (pager) => {
        const wanted =
          payload.source === undefined
            ? Object.values(accountSources)
            : [accountSources[payload.source]];
        return delegateWith(
          (api) =>
            Effect.map(
              Effect.all(
                wanted.map((source) => source(api)),
                { concurrency: "unbounded" }
              ),
              (found) => found.flat()
            ),
          (accounts) =>
            pager.slice(accounts, {
              key: (account) => [account.source, account.name, account.id],
              order: ["asc", "asc", "asc"],
            })
        );
      })
    )
);
