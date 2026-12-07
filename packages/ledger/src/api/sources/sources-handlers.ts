import { randomBytes } from "node:crypto";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Redacted } from "effect";
import {
  MappingUnsupported,
  ProviderNotConfigured,
} from "../../intake/intake-errors";
import { SECRET_PREFIX } from "../../intake/schemes/signing-key";
import { IntakeStore } from "../../intake/store/intake-store";
import { AdminRequired } from "../../schema/api-errors";
import type { GithubScope } from "../../schema/github-scope";
import { SourceAdapters } from "../../sources/source-adapters";
import type { SourceKind } from "../../sources/source-kind";
import type { CallerShape } from "../caller";
import { LedgerApi } from "../ledger-api";
import { sourceCaller } from "./source-caller";
import { catalogOf } from "./source-catalog";
import { SourceConnectors } from "./source-connectors";
import {
  connectedOf,
  notFound,
  readableBy,
  requireAdmin,
  requireAdminSession,
  requireConnected,
  requireManager,
  sourceOf,
  sourceStateOf,
  unsupported,
} from "./source-guards";
import { makeSourceViews } from "./sources-view";

const WEBHOOK_KINDS: ReadonlySet<string> = new Set(["generic", "github"]);

const RECONNECTABLE: Partial<Record<string, string>> = {
  github: "github_app",
  slack: "slack",
};

const generateSecret = Effect.sync(
  () => `${SECRET_PREFIX}${randomBytes(24).toString("base64")}`
);

export const SourcesLive = HttpApiBuilder.group(
  LedgerApi,
  "sources",
  (handlers) =>
    Effect.gen(function* () {
      const store = yield* IntakeStore;
      const adapters = yield* SourceAdapters;
      const connectors = yield* SourceConnectors;
      const views = yield* makeSourceViews;
      const requireMappable = (kind: string) =>
        adapters[kind as SourceKind]?.mappable
          ? Effect.void
          : Effect.fail(
              new MappingUnsupported({
                hint: "This kind of source has no mapping to set",
              })
            );
      const view = (caller: CallerShape, id: string) =>
        Effect.flatMap(sourceOf(caller, id), (source) =>
          Effect.flatMap(views(caller, [source]), ([only]) =>
            only ? Effect.succeed(only) : Effect.fail(notFound)
          )
        );
      const webhookOf = (caller: CallerShape, id: string) =>
        Effect.filterOrFail(
          sourceOf(caller, id),
          (source) => WEBHOOK_KINDS.has(source.kind),
          () =>
            unsupported(
              "Only webhook sources have a signing secret. Connected sources are managed with sources.connect and sources.disconnect."
            )
        );
      const requireScopable = (caller: CallerShape, kind: string) =>
        kind === "github_app"
          ? requireAdminSession(caller)
          : Effect.fail(
              unsupported("Only GitHub App connections have a scope")
            );
      const setScope = (orgId: string, id: string, scope: GithubScope) =>
        Effect.filterOrFail(
          connectors.github.setScope(orgId, id, scope),
          Boolean,
          () => notFound
        );
      return handlers
        .handle("catalog", () =>
          Effect.as(sourceCaller, { items: catalogOf(connectors) })
        )
        .handle("list", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const items = yield* views(
              caller,
              (yield* store.sources(caller.orgId)).filter(readableBy(caller))
            );
            return {
              items: items.filter(
                (item) =>
                  (payload.kind === undefined || item.kind === payload.kind) &&
                  (payload.status === undefined ||
                    item.status === payload.status)
              ),
            };
          })
        )
        .handle("get", ({ payload }) =>
          Effect.flatMap(sourceCaller, (caller) => view(caller, payload.id))
        )
        .handle("connect", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const connector = connectors[payload.kind];
            if (payload.organization) {
              yield* requireAdminSession(caller);
            } else if (!connector.personal) {
              yield* requireAdmin(caller);
            }
            if (
              payload.id !== undefined &&
              (yield* sourceOf(caller, payload.id)).kind !==
                RECONNECTABLE[payload.kind]
            ) {
              return yield* unsupported(
                "Only GitHub App and Slack sources connect by id, with their own kind. Connect Linear without an id."
              );
            }
            if (!connector.available) {
              return yield* new ProviderNotConfigured({
                hint: "This server isn't set up to connect that provider. Use a webhook source instead.",
              });
            }
            return {
              url: yield* connector.connect(
                caller,
                payload.id,
                payload.organization === true
              ),
            };
          })
        )
        .handle("disconnect", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const source = yield* sourceOf(caller, payload.id);
            const hint =
              "Only connected sources disconnect here. Remove a webhook source with sources.remove.";
            const connector = connectors[yield* connectedOf(source, hint)];
            if (payload.organization) {
              yield* requireAdminSession(caller);
            } else if (!connector.personal) {
              yield* requireManager(caller, source);
            }
            if (connector.disconnect === undefined) {
              return yield* unsupported(hint);
            }
            if (
              !(yield* connector.disconnect(
                caller,
                source.id,
                payload.organization === true
              ))
            ) {
              return yield* notFound;
            }
            return payload;
          })
        )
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
            return { ...(yield* view(caller, id)), secret };
          }).pipe(Effect.annotateLogs({ endpoint: "sources.create" }))
        )
        .handle("update", ({ payload: { id, scope, ...patch } }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const { source: current, status } = yield* sourceStateOf(
              caller,
              id
            );
            if (patch.mapping !== undefined) {
              yield* requireMappable(current.kind);
            }
            if (scope !== undefined) {
              yield* requireScopable(caller, current.kind);
              yield* requireConnected(status);
            }
            if (!(yield* store.updateSource(caller.orgId, id, patch))) {
              return yield* notFound;
            }
            if (scope !== undefined) {
              yield* setScope(caller.orgId, id, scope);
            }
            return yield* view(caller, id);
          })
        )
        .handle("remove", ({ payload }) =>
          Effect.gen(function* () {
            const caller = yield* sourceCaller;
            const current = yield* sourceOf(caller, payload.id);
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
            yield* webhookOf(caller, payload.id);
            const secret = yield* generateSecret;
            const rotated = yield* store.rotateSecret(
              caller.orgId,
              payload.id,
              Redacted.make(secret)
            );
            if (!rotated) {
              return yield* notFound;
            }
            return { ...(yield* view(caller, payload.id)), secret };
          })
        );
    })
);
