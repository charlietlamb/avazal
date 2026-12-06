import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer } from "effect";
import { LinkStore } from "../../links/store/link-store";
import { ScopeRequired } from "../../schema/api-errors";
import { KeyStore } from "../../store/keys/key-store";
import { UsageStore } from "../../store/usage/usage-store";
import { Caller } from "../caller";
import { Directory } from "../directory";
import { LedgerApi } from "../ledger-api";
import { withLinkedImages } from "../services/linked-images";
import { asViewer } from "../services/viewer-of";

const MembersLive = HttpApiBuilder.group(LedgerApi, "members", (handlers) =>
  Effect.gen(function* () {
    const directory = yield* Directory;
    const store = yield* LinkStore;
    return handlers.handle("list", () =>
      Effect.flatMap(Caller, ({ orgId }) =>
        Effect.zipWith(
          directory.members(orgId),
          asViewer(store.identities({})),
          withLinkedImages
        )
      )
    );
  })
);

const SettingsLive = HttpApiBuilder.group(LedgerApi, "settings", (handlers) =>
  Effect.map(Directory, (directory) =>
    handlers.handle("get", () =>
      Effect.flatMap(Caller, ({ orgId, principal }) =>
        directory.settings(orgId, principal)
      )
    )
  )
);

const AppsLive = HttpApiBuilder.group(LedgerApi, "apps", (handlers) =>
  Effect.map(Directory, (directory) =>
    handlers.handle("list", () =>
      Effect.flatMap(Caller, ({ orgId, principal }) =>
        directory.apps(orgId, principal)
      )
    )
  )
);

const UsageLive = HttpApiBuilder.group(LedgerApi, "usage", (handlers) =>
  Effect.map(UsageStore, (usage) =>
    handlers.handle("get", () =>
      Effect.flatMap(Caller, ({ orgId }) => usage.get(orgId))
    )
  )
);

const KeysLive = HttpApiBuilder.group(LedgerApi, "keys", (handlers) =>
  Effect.map(KeyStore, (keys) =>
    handlers
      .handle("create", ({ payload }) =>
        Effect.gen(function* () {
          const caller = yield* Caller;
          const missing = payload.scopes.find(
            (scope) => !caller.scopes.includes(scope)
          );
          if (missing !== undefined) {
            return yield* new ScopeRequired({
              scope: missing,
              hint: `You don't hold ${missing}, so a key you create can't either. Ask an admin, or leave it out.`,
            });
          }
          return yield* keys.create(
            caller.orgId,
            caller.principal,
            "api",
            payload
          );
        })
      )
      .handle("list", () =>
        Effect.flatMap(Caller, ({ orgId, principal }) =>
          Effect.map(keys.list(orgId, principal), (items) => ({ items }))
        )
      )
      .handle("revoke", ({ payload }) =>
        Effect.flatMap(Caller, ({ orgId, principal }) =>
          keys.revoke(orgId, principal, payload.id)
        )
      )
  )
);

export const OrganizationLive = Layer.mergeAll(
  MembersLive,
  SettingsLive,
  AppsLive,
  UsageLive,
  KeysLive
);
