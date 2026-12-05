import { randomBytes } from "node:crypto";
import { HttpApiBuilder } from "@effect/platform";
import { DateTime, Effect, Option, Redacted, Schema } from "effect";
import { DOOR_PATH } from "../../intake/door-route";
import { MappingUnsupported, SourceNotFound } from "../../intake/intake-errors";
import { SECRET_PREFIX } from "../../intake/schemes/signing-key";
import { IntakeStore } from "../../intake/store/intake-store";
import type { SourceRecord } from "../../intake/store/source-record";
import { CredentialRefused } from "../../schema/api-errors";
import { SourceId } from "../../schema/ids";
import { SourceAdapters } from "../../sources/source-adapters";
import { SourceKind } from "../../sources/source-kind";
import { Caller } from "../caller";
import { LedgerApi } from "../ledger-api";
import { PublicOrigin } from "./public-origin";
import { catalogOf } from "./wire-kinds";

const SECRET_HINT_LENGTH = 4;

const decodeKind = Schema.decodeUnknownSync(SourceKind);

export const notFound = new SourceNotFound({
  hint: "List your sources with sources.list",
});

export const sourceCaller = Effect.flatMap(Caller, (caller) =>
  caller.credential === "run"
    ? Effect.fail(
        new CredentialRefused({
          hint: "Agent runs can't see or manage sources. Use an avl_ key, or sign in.",
        })
      )
    : Effect.succeed(caller)
);

const statusOf = (source: SourceRecord) => {
  if (!source.enabled) {
    return "disconnected" as const;
  }
  return source.received ? ("live" as const) : ("waiting" as const);
};

const viewOf = (origin: string) => (source: SourceRecord) => ({
  id: SourceId.make(source.id),
  kind: decodeKind(source.kind),
  name: source.name,
  status: statusOf(source),
  owner: { id: `per_${source.createdBy}` as const, name: source.createdBy },
  visibility: "workspace" as const,
  createdAt: DateTime.unsafeMake(source.createdMicros / 1000),
  webhook: {
    url: `${origin}${DOOR_PATH.replace(":sourceId", source.id)}`,
    secretHint: Option.fromNullable(source.secrets[0]).pipe(
      Option.map(({ value }) =>
        Redacted.value(value).slice(-SECRET_HINT_LENGTH)
      ),
      Option.getOrElse(() => "")
    ),
    fields: [],
  },
  enabled: source.enabled,
  mapping: source.mapping,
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
      const toView = viewOf(yield* PublicOrigin);
      const requireMappable = (kind: SourceKind) =>
        adapters[kind].mappable
          ? Effect.void
          : Effect.fail(
              new MappingUnsupported({
                hint: "This kind of source has no mapping to set",
              })
            );
      const view = (orgId: string, id: string) =>
        Effect.flatMap(store.source(orgId, id), (source) =>
          Effect.map(found(source), toView)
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
            return { items: sources.map(toView) };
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
              yield* requireMappable(decodeKind(current.kind));
            }
            if (!(yield* store.updateSource(caller.orgId, id, patch))) {
              return yield* notFound;
            }
            return yield* view(caller.orgId, id);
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
