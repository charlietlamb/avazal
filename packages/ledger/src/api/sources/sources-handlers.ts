import { randomBytes } from "node:crypto";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Option, Redacted, Schema } from "effect";
import { SourceNotFound } from "../../intake/intake-errors";
import { IntakeStore } from "../../intake/store/intake-store";
import type { SourceSummary } from "../../intake/store/source-record";
import { SourceId } from "../../schema/ids";
import { SourceKind } from "../../sources/source-adapters";
import { writer } from "../caller";
import { SourcesApi } from "./sources-api";

const decodeKind = Schema.decodeUnknownSync(SourceKind);

export const notFound = new SourceNotFound({
  hint: "List your sources with sources.list",
});

const viewOf = (source: SourceSummary) => ({
  id: SourceId.make(source.id),
  kind: decodeKind(source.kind),
  name: source.name,
  enabled: source.enabled,
  mapping: source.mapping,
});

const generateSecret = Effect.sync(
  () => `whsec_${randomBytes(24).toString("base64")}`
);

const found = <A>(lookup: Option.Option<A>) =>
  Option.match(lookup, {
    onNone: () => Effect.fail(notFound),
    onSome: Effect.succeed,
  });

export const SourcesLive = HttpApiBuilder.group(
  SourcesApi,
  "sources",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* IntakeStore;
      return handlers
        .handle("create", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* writer;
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
              id,
              kind: payload.kind,
              name: payload.name,
              enabled: true,
              mapping: payload.mapping,
              secret,
            };
          }).pipe(Effect.annotateLogs({ endpoint: "sources.create" }))
        )
        .handle("list", () =>
          Effect.gen(function* () {
            const caller = yield* writer;
            const sources = yield* store.sources(caller.orgId);
            return { items: sources.map(viewOf) };
          })
        )
        .handle("get", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* writer;
            return viewOf(
              yield* found(yield* store.source(caller.orgId, payload.id))
            );
          })
        )
        .handle("update", ({ payload: { id, mapping, ...patch } }) =>
          Effect.gen(function* () {
            const caller = yield* writer;
            if (mapping !== undefined) {
              yield* found(yield* store.remap(caller.orgId, id, mapping));
            }
            return viewOf(
              yield* found(yield* store.updateSource(caller.orgId, id, patch))
            );
          })
        )
        .handle("rotateSecret", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* writer;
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
              ...viewOf(
                yield* found(yield* store.source(caller.orgId, payload.id))
              ),
              secret,
            };
          })
        );
    })
);
