import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { Database } from "@avazal/db/client";
import { JobQueue } from "@avazal/jobs";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { previewText } from "@avazal/schema/chat/messages/rich-text";
import { CurrentMember, OrganizationId } from "@avazal/schema/principal";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Clock, Effect, Option } from "effect";
import { refreshWorkMergeEnqueuer } from "../worker/work-completion-jobs";
import { answered } from "./chat/chat-errors";
import { githubApiOrigin, githubAppConfig } from "./github-app";
import { githubDevelopmentIdentity } from "./github-development-identity";
import { resolveGithubDevelopment } from "./github-development-provider";
import { workDevelopmentStore } from "./work-development-store";
import { makeWorkDevelopmentSuggestions } from "./work-development-suggestions";
import { readWorkItemSource } from "./work-item-source";
import { workItemsStore } from "./work-items-store";

const canChoosePull = (projection: WorkDevelopment) =>
  !projection.branchesDeleted &&
  (!projection.branchAbsenceVerified || projection.selectionDisputed) &&
  projection.attention !== "grant";

export const WorkDevelopmentApiLive = HttpApiBuilder.group(
  AvazalApi,
  "workDevelopment",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const work = workItemsStore(db);
      const developments = workDevelopmentStore(db);
      const suggestions = yield* makeWorkDevelopmentSuggestions(db);
      const surfaces = yield* ChatSurfaces;
      const app = yield* githubAppConfig;
      const origin = yield* githubApiOrigin;
      const refresh = refreshWorkMergeEnqueuer(yield* JobQueue);
      const refreshBinding = (
        row: {
          readonly mergeEnabled: boolean;
          readonly mergeRevision: number;
          readonly organizationId: string;
        },
        workItemId: WorkItemId,
        linkVersion: number
      ) =>
        row.mergeEnabled
          ? refresh({
              _tag: "RefreshWorkMerge",
              organizationId: OrganizationId.make(row.organizationId),
              workItemId,
              ruleRevision: row.mergeRevision,
              linkVersion,
            }).pipe(Effect.ignoreLogged)
          : Effect.void;

      const authorized = (id: WorkItemId, conversationId: ConversationId) =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const source = yield* readWorkItemSource(
            work,
            surfaces,
            member,
            id,
            conversationId
          ).pipe(answered("WorkDevelopment.authorize"));
          return { member, ...source };
        });

      return handlers
        .handle("read", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const {
              member: { organizationId },
            } = yield* authorized(path.id, urlParams.conversationId);
            const row = yield* developments.read(organizationId, path.id);
            if (!row?.projection) {
              return null;
            }
            const grants = yield* developments.listGrants(organizationId);
            const hasAccess =
              row.projection.attention !== "grant" &&
              grants.some(
                (grant) =>
                  grant.id === row.installationId &&
                  grant.repositoryIds.includes(row.repositoryId)
              );
            return hasAccess
              ? row.projection
              : {
                  kind: "unavailable" as const,
                  version: row.projection.version,
                };
          }).pipe(Effect.withSpan("WorkDevelopment.read"))
        )
        .handle("link", ({ path, payload }) =>
          Effect.gen(function* () {
            const {
              member: { organizationId, userId },
              row: item,
            } = yield* authorized(path.id, payload.conversationId);
            const identity = githubDevelopmentIdentity(payload.url);
            if (!identity) {
              return yield* new HttpApiError.BadRequest();
            }
            if (Option.isNone(app)) {
              return yield* new HttpApiError.ServiceUnavailable();
            }
            const grants = yield* developments.listGrants(organizationId);
            const { installationId, repositoryId, projection } =
              yield* resolveGithubDevelopment(
                app.value,
                origin,
                grants,
                identity,
                undefined,
                false,
                true
              );
            const observedAt = new Date(yield* Clock.currentTimeMillis);
            const result = yield* developments.link(
              {
                organizationId,
                workItemId: path.id,
                conversationId: payload.conversationId,
                linkedByUserId: userId,
                installationId,
                repositoryId,
                observedAt,
              },
              projection,
              payload.expectedVersion
            );
            if (!result) {
              return yield* new HttpApiError.Conflict();
            }
            yield* refreshBinding(item, path.id, result.version);
            return result;
          }).pipe(Effect.withSpan("WorkDevelopment.link"))
        )
        .handle("choose", ({ path, payload }) =>
          Effect.gen(function* () {
            const {
              member: { organizationId, userId },
              row: item,
            } = yield* authorized(path.id, payload.conversationId);
            const row = yield* developments.read(organizationId, path.id);
            const projection = row?.projection;
            const selected = projection?.pulls.find(
              ({ id, state }) => id === payload.pullId && state === "open"
            );
            const identity =
              selected && githubDevelopmentIdentity(selected.url);
            if (
              !(
                row &&
                projection &&
                canChoosePull(projection) &&
                identity &&
                selected &&
                projection.version === payload.expectedVersion
              )
            ) {
              return yield* new HttpApiError.Conflict();
            }
            if (Option.isNone(app)) {
              return yield* new HttpApiError.ServiceUnavailable();
            }
            const grants = (yield* developments.listGrants(
              organizationId
            )).filter(({ id }) => id === row.installationId);
            const confirmed = yield* resolveGithubDevelopment(
              app.value,
              origin,
              grants,
              identity,
              row.repositoryId
            );
            const [pull] = confirmed.projection.pulls;
            if (
              confirmed.repositoryId !== row.repositoryId ||
              !pull ||
              pull.id !== selected.id ||
              pull.state !== "open" ||
              pull.base !== selected.base ||
              pull.head !== selected.head ||
              pull.headRepositoryId !== selected.headRepositoryId
            ) {
              return yield* new HttpApiError.Conflict();
            }
            const result = yield* developments.link(
              {
                ...row,
                linkedByUserId: userId,
                observedAt: new Date(yield* Clock.currentTimeMillis),
              },
              {
                ...projection,
                automaticallySelected: undefined,
                selectionDisputed: undefined,
                branchAbsenceVerified: undefined,
                selectedPullId: pull.id,
                pulls: projection.pulls.map((candidate) =>
                  candidate.id === pull.id ? pull : candidate
                ),
              },
              payload.expectedVersion,
              { observedAt: row.observedAt }
            );
            if (!result) {
              return yield* new HttpApiError.Conflict();
            }
            yield* refreshBinding(item, path.id, result.version);
            return result;
          }).pipe(Effect.withSpan("WorkDevelopment.choose"))
        )
        .handle("unlink", ({ path, urlParams }) =>
          Effect.gen(function* () {
            const {
              member: { organizationId },
            } = yield* authorized(path.id, urlParams.conversationId);
            if (
              !(yield* developments.unlink(
                organizationId,
                path.id,
                urlParams.expectedVersion
              ))
            ) {
              return yield* new HttpApiError.Conflict();
            }
          }).pipe(Effect.withSpan("WorkDevelopment.unlink"))
        )
        .handle("suggest", ({ path, payload }) =>
          Effect.gen(function* () {
            const { member, row, source, task } = yield* authorized(
              path.id,
              payload.conversationId
            );
            const titleField = source.fields.find(
              ({ role }) => role === "title"
            );
            const title = titleField && task.values[titleField.id];
            return yield* suggestions.suggest(
              {
                member,
                conversationId: payload.conversationId,
                workItemId: path.id,
              },
              {
                key: `WORK-${row.keyNumber}`,
                title:
                  title?._tag === "Text" ? (previewText(title.rich) ?? "") : "",
              }
            );
          })
        )
        .handle("decideSuggestion", ({ path, payload }) =>
          Effect.gen(function* () {
            const { member, row: item } = yield* authorized(
              path.id,
              payload.conversationId
            );
            const result = yield* suggestions.decide(
              {
                member,
                conversationId: payload.conversationId,
                workItemId: path.id,
              },
              payload.id,
              payload.accept
            );
            if (result) {
              yield* refreshBinding(item, path.id, result.version);
            }
            return result;
          })
        );
    })
);
