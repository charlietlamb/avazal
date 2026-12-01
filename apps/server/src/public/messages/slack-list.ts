import { SEARCH_PAGE } from "@avazal/schema/chat/api/search";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { doneIndex, isActivityDone } from "@avazal/schema/chat/messages/saved";
import type { PublicMessage } from "@avazal/schema/public/messages";
import { Effect } from "effect";
import { delegateWith } from "../delegate";
import type { InternalClient } from "../internal-api";
import { type Key, openPage, paginateFrom, timeOf } from "../page";
import { expectTarget, unsupported } from "../target";
import { chatDraft, chatMessages, chatScheduled } from "./shape-slack";
import { conversationOf, workspaceIn, workspaceOf } from "./slack-ids";
import type { MessageProvider, MessageQuery } from "./types";

const MOST_THREADS = 500;

interface Scope {
  readonly anchor: ChatWorkspaceId | ConversationId;
  readonly conversationId: ConversationId | null;
  readonly from: ExternalId | undefined;
  readonly rootId: ExternalId | null;
}

type Lister = (
  api: InternalClient,
  query: MessageQuery,
  scope: Scope,
  workspaceId: ChatWorkspaceId
) => Effect.Effect<readonly PublicMessage[], unknown>;

const scopeOf = (query: MessageQuery) =>
  Effect.gen(function* () {
    const root =
      query.thread === undefined
        ? null
        : yield* expectTarget(
            query.thread,
            ["ChatMessage"],
            "a chat message (chcv_…@<ts>)"
          );
    const conversationId =
      query.conversation === undefined
        ? (root?.conversationId ?? null)
        : yield* conversationOf(query.conversation);
    const workspaceId =
      query.account === undefined ? null : yield* workspaceOf(query.account);
    const anchor = workspaceId ?? conversationId;
    if (anchor === null) {
      return yield* unsupported(
        "Pass account (a Slack workspace from accounts_list) or conversation."
      );
    }
    const from =
      query.from === undefined
        ? undefined
        : (yield* expectTarget(
            query.from,
            ["SlackMember"],
            "a Slack member (chws_…@U…)"
          )).memberId;
    return { anchor, conversationId, from, rootId: root?.messageId ?? null };
  });

const onlyIn = (scope: Scope) => (message: PublicMessage) =>
  scope.conversationId === null ||
  message.conversation === scope.conversationId;

const sortedBy =
  (time: (message: PublicMessage) => number, direction: 1 | -1) =>
  (messages: readonly PublicMessage[]) =>
    messages.toSorted((a, b) => direction * (time(a) - time(b)));

const sentAt = (message: PublicMessage) => timeOf(message.at);

const search: Lister = (api, query, scope, workspaceId) =>
  api.chatSearch
    .search({
      urlParams: {
        workspaceId,
        q: query.query ?? "",
        type: "messages",
        in: scope.conversationId ?? undefined,
        from: scope.from,
        after: query.after,
        before: query.before,
        has: query.has,
        threads: false,
        sort: query.sort ?? "relevant",
        limit: SEARCH_PAGE,
      },
    })
    .pipe(
      Effect.map(({ messages, members }) =>
        messages.map(({ message }) => chatMessages(members)(message))
      )
    );

const replies: Lister = (api, _query, scope) =>
  api.chatRead
    .replies({
      path: {
        conversationId: scope.conversationId as ConversationId,
        messageId: scope.rootId as ExternalId,
      },
    })
    .pipe(
      Effect.map(({ root, replies: rest, members }) =>
        [root, ...rest].map(chatMessages(members))
      )
    );

const pins: Lister = (api, _query, scope) =>
  api.chatSurfaces
    .pins({ path: { conversationId: scope.conversationId as ConversationId } })
    .pipe(
      Effect.map(({ messages, members }) => messages.map(chatMessages(members)))
    );

const saved: Lister = (api, query, _scope, workspaceId) =>
  api.chatSaved
    .later({ urlParams: { workspaceId, state: query.saved ?? "in_progress" } })
    .pipe(
      Effect.map(({ items, members }) =>
        items.flatMap(({ message, state, remindAt }) =>
          message === null
            ? []
            : [
                {
                  ...chatMessages(members)(message),
                  saved: { state, remindAt },
                },
              ]
        )
      )
    );

const activity: Lister = (api, query, _scope, workspaceId) =>
  Effect.all(
    [
      api.chatRead.activity({
        urlParams: { workspaceId, tab: query.activity ?? "all" },
      }),
      api.chatSaved.activityDone({ urlParams: { workspaceId } }),
    ],
    { concurrency: "unbounded" }
  ).pipe(
    Effect.map(([{ items, members }, done]) => {
      const cleared = doneIndex(done.items);
      return items.map(({ kind, at, message }) => ({
        ...chatMessages(members)(message),
        activity: {
          kind,
          at,
          done: isActivityDone(
            cleared,
            { conversationId: message.conversationId, messageId: message.id },
            at
          ),
        },
      }));
    })
  );

const following: Lister = (api, _query, _scope, workspaceId) =>
  api.chatRead
    .threads({ urlParams: { workspaceId, limit: MOST_THREADS } })
    .pipe(
      Effect.map(({ threads }) =>
        threads.map(({ root, members }) => chatMessages(members)(root))
      )
    );

const drafts: Lister = (api, _query, _scope, workspaceId) =>
  api.chatSaved
    .drafts({ urlParams: { workspaceId } })
    .pipe(
      Effect.map(({ drafts: found }) =>
        sortedBy(sentAt, -1)(found.map(chatDraft))
      )
    );

const scheduled: Lister = (api, _query, _scope, workspaceId) =>
  api.chatWrite
    .scheduled({ path: { workspaceId } })
    .pipe(Effect.map((found) => sortedBy(sentAt, 1)(found.map(chatScheduled))));

const sent: Lister = (api, _query, _scope, workspaceId) =>
  api.chatSurfaces
    .sent({ path: { workspaceId } })
    .pipe(
      Effect.map(({ messages, members }) => messages.map(chatMessages(members)))
    );

const LISTERS: readonly (readonly [
  (query: MessageQuery) => boolean,
  Lister,
])[] = [
  [(query) => query.query !== undefined, search],
  [(query) => query.thread !== undefined, replies],
  [(query) => query.pinned === true, pins],
  [(query) => query.saved !== undefined, saved],
  [(query) => query.activity !== undefined, activity],
  [(query) => query.following === true, following],
  [(query) => query.state === "draft", drafts],
  [(query) => query.state === "scheduled", scheduled],
  [(query) => query.mine === true, sent],
];

const beforeOf = (key: Key | undefined) =>
  key === undefined ? undefined : (String(key[0]) as ExternalId);

const history = (query: MessageQuery, conversationId: ConversationId) =>
  Effect.gen(function* () {
    const pager = yield* openPage("messages.list", query);
    return yield* delegateWith(
      (api) =>
        api.chatRead.messages({
          path: { conversationId },
          urlParams: { before: beforeOf(pager.after), limit: pager.limit },
        }),
      ({ messages, members, hasOlder }) => {
        const page = pager.page(
          messages.toReversed(),
          (message) => [message.id],
          hasOlder
        );
        return {
          items: page.items.map(chatMessages(members)),
          nextCursor: page.nextCursor,
        };
      }
    );
  });

export const listSlack: MessageProvider["list"] = (query) =>
  Effect.gen(function* () {
    const scope = yield* scopeOf(query);
    const lister = LISTERS.find(([applies]) => applies(query))?.[1];
    if (lister === undefined) {
      return scope.conversationId === null
        ? yield* unsupported(
            "Pass conversation, thread, query, state, mine, pinned, saved, following or activity."
          )
        : yield* history(query, scope.conversationId);
    }
    return yield* paginateFrom(
      "messages.list",
      query,
      (api) =>
        Effect.flatMap(workspaceIn(api, scope.anchor), (workspaceId) =>
          lister(api, query, scope, workspaceId)
        ),
      (items): [readonly PublicMessage[], object] => [
        items.filter(onlyIn(scope)),
        {},
      ]
    );
  });
