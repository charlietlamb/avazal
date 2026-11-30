import type {
  IssueScope,
  LinearProviderShape,
} from "@avazal/linear/linear-provider";
import type { LinearAccess } from "@avazal/linear/repositories/linear-connections";
import {
  linearCommentMessage,
  linearTaskComments,
} from "@avazal/linear/tasks/linear-task-comments";
import {
  linearCreate,
  linearEdit,
  linearTask,
  linearTaskSource,
  linearWorkspaceId,
} from "@avazal/linear/tasks/linear-task-source";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { richTextMarkdown } from "@avazal/schema/chat/messages/rich-text-markdown";
import type { LinearIssue } from "@avazal/schema/linear/linear";
import type { LinearSourceRef } from "@avazal/schema/linear/linear-tasks";
import type { Member } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Array as Arr, Effect, type Option } from "effect";
import { makeLinearAccess } from "./linear-access";

const SOURCE_PAGES = 4;
const MY_ISSUES = "My issues";

const badRequest = <A>(option: Option.Option<A>) =>
  Effect.orElseFail(option, () => new HttpApiError.BadRequest());

const allPages = (
  provider: LinearProviderShape,
  { token }: LinearAccess,
  scope: IssueScope
) =>
  Effect.iterate(
    {
      issues: [] as readonly LinearIssue[],
      cursor: undefined as string | undefined,
      pages: 0,
      more: true,
    },
    {
      while: ({ more, pages }) => more && pages < SOURCE_PAGES,
      body: ({ issues, cursor, pages }) =>
        Effect.map(provider.issues(token, scope, cursor), (page) => ({
          issues: [...issues, ...page.issues],
          cursor: page.nextCursor ?? undefined,
          pages: pages + 1,
          more: page.nextCursor !== null,
        })),
    }
  );

export const LinearTasksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "linearTasks",
  (handlers) =>
    Effect.gen(function* () {
      const { provider, connected, actorOf, mine, issueOf } =
        yield* makeLinearAccess;

      const sourceOf = (
        access: LinearAccess,
        member: Member,
        query: { readonly team?: string; readonly view?: string }
      ) =>
        Effect.gen(function* () {
          const teams = yield* provider.teams(access.token);
          if (query.team !== undefined) {
            const team = yield* Effect.orElseFail(
              Arr.findFirst(teams, ({ id }) => id === query.team),
              () => new HttpApiError.NotFound()
            );
            const ref: LinearSourceRef = {
              _tag: "LinearTeam",
              teamId: team.id,
            };
            const scope = { _tag: "Team", teamId: team.id } as const;
            return { ref, title: team.name, teams, scope };
          }
          if (query.view !== undefined) {
            const view = yield* Effect.flatMap(
              provider.views(access.token),
              (views) =>
                Effect.orElseFail(
                  Arr.findFirst(views, ({ id }) => id === query.view),
                  () => new HttpApiError.NotFound()
                )
            );
            const ref: LinearSourceRef = {
              _tag: "LinearView",
              viewId: view.id,
            };
            const scope = { _tag: "View", viewId: view.id } as const;
            return { ref, title: view.name, teams, scope };
          }
          const ref: LinearSourceRef = { _tag: "LinearMine" };
          return { ref, title: MY_ISSUES, teams, scope: yield* mine(member) };
        });

      return handlers
        .handle("sources", () =>
          connected("sources", ({ token }) =>
            Effect.map(
              Effect.all([provider.teams(token), provider.views(token)], {
                concurrency: 2,
              }),
              ([teams, views]) => [
                { ref: { _tag: "LinearMine" as const }, title: MY_ISSUES },
                ...teams.map(({ id, name }) => ({
                  ref: { _tag: "LinearTeam" as const, teamId: id },
                  title: name,
                })),
                ...views.map(({ id, name }) => ({
                  ref: { _tag: "LinearView" as const, viewId: id },
                  title: name,
                })),
              ]
            )
          )
        )
        .handle("source", ({ urlParams }) =>
          connected("source", (access, member) =>
            Effect.gen(function* () {
              const { scope, ...source } = yield* sourceOf(
                access,
                member,
                urlParams
              );
              const { issues, more } = yield* allPages(provider, access, scope);
              return linearTaskSource({
                ...source,
                workspace: access.workspace,
                issues,
                truncated: more,
              });
            })
          )
        )
        .handle("create", ({ payload }) =>
          connected("createTask", ({ token }, member) =>
            Effect.all([
              badRequest(linearCreate(payload.teamId, payload.values)),
              actorOf(member),
            ]).pipe(
              Effect.flatMap(([input, actor]) =>
                provider.create(token, input, actor)
              ),
              Effect.map(linearTask)
            )
          )
        )
        .handle("update", ({ path: { key }, payload }) =>
          connected("updateTask", ({ token }) =>
            Effect.all([
              issueOf(token, key),
              badRequest(linearEdit(payload.fieldId, payload.value)),
            ]).pipe(
              Effect.flatMap(([{ id }, edit]) =>
                provider.update(token, id, edit)
              ),
              Effect.map(linearTask)
            )
          )
        )
        .handle("comments", ({ path: { key }, urlParams }) =>
          connected("taskComments", ({ token, workspace }) =>
            Effect.flatMap(issueOf(token, key), ({ id }) =>
              Effect.map(
                provider.comments(token, id, urlParams.cursor),
                (page) =>
                  linearTaskComments(linearWorkspaceId(workspace), id, page)
              )
            )
          )
        )
        .handle("comment", ({ path: { key }, payload }) =>
          connected("commentOnTask", ({ token }, member) =>
            Effect.gen(function* () {
              const body = richTextMarkdown(payload.content);
              if (body === "") {
                return yield* new HttpApiError.BadRequest();
              }
              const [{ id }, actor] = yield* Effect.all([
                issueOf(token, key),
                actorOf(member),
              ]);
              const comment = yield* provider.comment(token, id, body, actor);
              return linearCommentMessage(id, comment);
            })
          )
        );
    })
);
