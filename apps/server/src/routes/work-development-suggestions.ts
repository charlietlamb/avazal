import { RunStore } from "@avazal/agents/repositories/run-store";
import { Jev, suggestDevelopmentCandidate } from "@avazal/ai/services/jev/jev";
import type { Database } from "@avazal/db/client";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkPull } from "@avazal/schema/tasks/work-development";
import { HttpApiError } from "@effect/platform";
import { Clock, Effect, Option } from "effect";
import { githubApiOrigin, githubAppConfig } from "./github-app";
import { githubDevelopmentIdentity } from "./github-development-identity";
import { resolveGithubDevelopment } from "./github-development-provider";
import { workDevelopmentStore } from "./work-development-store";
import { workDevelopmentSuggestionStore } from "./work-development-suggestion-store";

interface Context {
  readonly conversationId: ConversationId;
  readonly member: Member;
  readonly workItemId: WorkItemId;
}

const keySeparator = /[^A-Z0-9-]+/u;
const titleMatchesKey = (title: string, key: string) =>
  title.toUpperCase().split(keySeparator).includes(key);
type Stored = NonNullable<
  Effect.Effect.Success<
    ReturnType<ReturnType<typeof workDevelopmentSuggestionStore>["save"]>
  >
>;
const expose = (row: Stored) => ({ id: row.id, ...row.artifact });
const pullTarget = (pull: WorkPull) =>
  JSON.stringify([pull.id, pull.base, pull.head, pull.headRepositoryId]);
const storageTarget = (repositoryId: string, pull: WorkPull) =>
  `${repositoryId}:${pullTarget(pull)}`;

export const makeWorkDevelopmentSuggestions = (db: typeof Database.Service) =>
  Effect.gen(function* () {
    const runs = yield* RunStore;
    const jev = yield* Jev;
    const app = yield* githubAppConfig;
    const origin = yield* githubApiOrigin;
    const developments = workDevelopmentStore(db);
    const suggestions = workDevelopmentSuggestionStore(db);
    const scopeOf = ({ member, workItemId }: Context) =>
      Effect.map(
        developments.read(member.organizationId, workItemId),
        (row) => ({
          organizationId: member.organizationId,
          workItemId,
          generation: row?.revision ?? 0,
          linked: Boolean(row?.projection),
        })
      );

    const verify = (
      url: string,
      grants: Effect.Effect.Success<ReturnType<typeof developments.listGrants>>,
      repositoryId?: string
    ) =>
      Effect.gen(function* () {
        const identity = githubDevelopmentIdentity(url);
        if (identity?.kind !== "pull" || Option.isNone(app)) {
          return null;
        }
        const result = yield* resolveGithubDevelopment(
          app.value,
          origin,
          grants,
          identity,
          repositoryId
        ).pipe(
          Effect.timeoutOption("5 seconds"),
          Effect.orElseSucceed(Option.none)
        );
        if (Option.isNone(result)) {
          return null;
        }
        const [pull] = result.value.projection.pulls;
        return pull?.state === "open" ? { ...result.value, pull } : null;
      });

    const reported = (context: Context, key: string) =>
      Effect.gen(function* () {
        const listed = yield* runs.list(context.member);
        const relevant = listed
          .filter((run) =>
            run.source._tag === "ChatThread"
              ? run.source.conversationId === context.conversationId
              : titleMatchesKey(run.title, key)
          )
          .slice(0, 4);
        const results = yield* Effect.forEach(
          relevant,
          (run) =>
            Effect.map(
              runs.recentPullRequests(context.member, run.id),
              (urls) =>
                urls.map((url) => ({ url, runTitle: run.title, runId: run.id }))
            ),
          { concurrency: 4 }
        );
        return [
          ...new Map(
            results.flat().map((result) => [result.url, result])
          ).values(),
        ].slice(0, 4);
      });

    const candidatesFor = (
      context: Context,
      key: string,
      grants: Effect.Effect.Success<ReturnType<typeof developments.listGrants>>,
      seen: ReadonlySet<string>
    ) =>
      Effect.gen(function* () {
        const urls = yield* reported(context, key);
        const observed = yield* Effect.forEach(
          urls,
          (candidate) =>
            Effect.map(
              verify(candidate.url, grants.slice(0, 4)),
              (live) => live && { ...live, runTitle: candidate.runTitle }
            ),
          { concurrency: 4 }
        );
        return [
          ...new Map(
            observed.flatMap((entry) =>
              entry && !seen.has(storageTarget(entry.repositoryId, entry.pull))
                ? [[entry.pull.id, entry] as const]
                : []
            )
          ).values(),
        ];
      });

    const livePending = (
      stored: readonly Stored[],
      userId: string,
      grants: Effect.Effect.Success<ReturnType<typeof developments.listGrants>>
    ) =>
      Effect.gen(function* () {
        const pending = stored.filter(
          (row) => !row.rejected && row.suggestedByUserId === userId
        );
        for (const row of pending) {
          const live = yield* verify(
            row.artifact.pull.url,
            grants,
            row.repositoryId
          );
          if (live && pullTarget(live.pull) === pullTarget(row.artifact.pull)) {
            return expose(row);
          }
        }
        return null;
      });

    const suggest = (
      context: Context,
      todo: { readonly key: string; readonly title: string }
    ) =>
      Effect.gen(function* () {
        const scope = yield* scopeOf(context);
        if (scope.linked || Option.isNone(app)) {
          return null;
        }
        const grants = yield* developments.listGrants(scope.organizationId);
        const stored = yield* suggestions.list(scope);
        const own = stored.filter(
          (row) => row.suggestedByUserId === context.member.userId
        );
        const seen = new Set(
          own.map((row) => storageTarget(row.repositoryId, row.artifact.pull))
        );
        const pending = yield* livePending(
          stored,
          context.member.userId,
          grants
        );
        if (pending) {
          return pending;
        }
        const candidates = yield* candidatesFor(
          context,
          todo.key,
          grants,
          seen
        );
        const preferred = yield* suggestDevelopmentCandidate(
          jev,
          todo,
          candidates.map(({ pull, runTitle, projection }) => ({
            id: pull.id,
            runTitle,
            repository: projection.repository,
            branch: pull.head,
          }))
        );
        const match = candidates.find(({ pull }) => pull.id === preferred);
        if (!match) {
          return null;
        }
        const saved = yield* suggestions.save({
          organizationId: scope.organizationId,
          workItemId: scope.workItemId,
          generation: scope.generation,
          repositoryId: match.repositoryId,
          pullId: match.pull.id,
          suggestedByUserId: context.member.userId,
          artifact: {
            pull: match.pull,
            repository: match.projection.repository,
          },
        });
        return saved ? expose(saved) : null;
      }).pipe(Effect.withSpan("WorkDevelopment.suggest"));

    const decide = (context: Context, id: string, accept: boolean) =>
      Effect.gen(function* () {
        const scope = yield* scopeOf(context);
        const stored = yield* suggestions.list(scope);
        const suggestion = stored.find(
          (row) =>
            row.id === id &&
            !row.rejected &&
            row.suggestedByUserId === context.member.userId
        );
        if (scope.linked || !suggestion) {
          return yield* new HttpApiError.Conflict();
        }
        if (!accept) {
          yield* suggestions.reject(scope, context.member.userId, id);
          return null;
        }
        const grants = yield* developments.listGrants(scope.organizationId);
        const live = yield* verify(
          suggestion.artifact.pull.url,
          grants,
          suggestion.repositoryId
        );
        if (
          !live ||
          pullTarget(live.pull) !== pullTarget(suggestion.artifact.pull)
        ) {
          return yield* new HttpApiError.Conflict();
        }
        const linked = yield* developments.link(
          {
            organizationId: scope.organizationId,
            workItemId: scope.workItemId,
            installationId: live.installationId,
            repositoryId: live.repositoryId,
            conversationId: context.conversationId,
            linkedByUserId: context.member.userId,
            observedAt: new Date(yield* Clock.currentTimeMillis),
          },
          live.projection,
          null,
          { revision: scope.generation, suggestionId: id }
        );
        return linked ?? (yield* new HttpApiError.Conflict());
      }).pipe(Effect.withSpan("WorkDevelopment.decideSuggestion"));

    return { suggest, decide };
  });
