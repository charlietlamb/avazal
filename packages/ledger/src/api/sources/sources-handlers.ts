import { randomBytes } from "node:crypto";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Option, Redacted } from "effect";
import { MappingUnsupported, SourceNotFound } from "../../intake/intake-errors";
import { SECRET_PREFIX } from "../../intake/schemes/signing-key";
import { IntakeStore } from "../../intake/store/intake-store";
import { AdminRequired } from "../../schema/api-errors";
import type { OrganizationId } from "../../schema/ids";
import { SourceAdapters } from "../../sources/source-adapters";
import { decodeSourceKind, type SourceKind } from "../../sources/source-kind";
import { LedgerApi } from "../ledger-api";
import { sourceCaller } from "./source-caller";
import { makeSourceViews } from "./sources-view";
import { catalogOf } from "./wire-kinds";

export const notFound = new SourceNotFound({
  hint: "List your sources with sources.list",
});

const generateSecret = Effect.sync(
  () => `${SECRET_PREFIX}${randomBytes(24).toString("base64")}`
);

const found = <A>(lookup: Option.Option<A>) =>
  Option.match(lookup, {
    onNone: () => Effect.fail(notFound),
    onSome: Effect.succeed,
  });

export const SourcesLive = HttpApiBuilder.group(
  LedgerApi,
  "sources",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* IntakeStore;
      const adapters = yield* SourceAdapters;
      const views = yield* makeSourceViews;
      const requireMappable = (kind: SourceKind) =>
        adapters[kind].mappable
          ? Effect.void
          : Effect.fail(
              new MappingUnsupported({
                hint: "This kind of source has no mapping to set",
              })
            );
      const view = (orgId: OrganizationId, id: string) =>
        Effect.flatMap(store.source(orgId, id), (lookup) =>
          Effect.flatMap(found(lookup), (source) =>
            Effect.map(views(orgId, [source]), ([only]) => only)
          )
        );
      return handlers
        .handle("create", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            if (payload.mapping !== undefined) {
              yield* requireMappable(payload.kind);
            }
            const secret = payload.secret
              ? Redacted.value(payload.secret)
              : yield* generateSecret;
            const id = yield* store.createSource(caller.orgId, {
              kind: payload.kind,
              name: payload.name,
              mapping: payload.mapping,
              createdBy: caller.principal,
              secrets: [{ value: Redacted.make(secret) }],
            });
            return {
              ...(yield* view(caller.orgId, id)),
              secret,
            };
          }).pipe(Effect.annotateLogs({ endpoint: "sources.create" }))
        )
        .handle("list", () =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const sources = yield* store.sources(caller.orgId);
            return { items: yield* views(caller.orgId, sources) };
          })
        )
        .handle("catalog", () =>
          Effect.as(sourceCaller, { items: catalogOf(adapters) })
        )
        .handle("get", ({ payload }) =>
          Effect.flatMap(sourceCaller, (caller) =>
            view(caller.orgId, payload.id)
          )
        )
        .handle("update", ({ payload: { id, ...patch } }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const current = yield* found(yield* store.source(caller.orgId, id));
            if (patch.mapping !== undefined) {
              yield* requireMappable(decodeSourceKind(current.kind));
            }
            if (!(yield* store.updateSource(caller.orgId, id, patch))) {
              return yield* notFound;
            }
            return yield* view(caller.orgId, id);
          })
        )
        .handle("remove", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const current = yield* found(
              yield* store.source(caller.orgId, payload.id)
            );
            if (
              caller.role === "member" &&
              current.createdBy !== caller.principal
            ) {
              return yield* new AdminRequired({
                hint: "Removing a source erases everything it recorded, so only its creator or an organization admin can. Turn it off with sources.update instead.",
              });
            }
            if (!(yield* store.removeSource(caller.orgId, payload.id))) {
              return yield* notFound;
            }
            return payload;
          })
        )
        .handle("rotateSecret", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const secret = yield* generateSecret;
            const rotated = yield* store.rotateSecret(
              caller.orgId,
              payload.id,
              Redacted.make(secret)
            );
            if (!rotated) {
              return yield* notFound;
            }
            return {
              ...(yield* view(caller.orgId, payload.id)),
              secret,
            };
          })
        );
    })
);
