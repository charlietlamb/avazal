import { ChatActivityDone } from "@avazal/chat/repositories/activity/chat-activity-done";
import { notifyRealtime } from "@avazal/chat/repositories/members/presence";
import { Database } from "@avazal/db/client";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Verdict } from "@avazal/schema/ambient/verdict";
import type { OwedQuery } from "@avazal/schema/assistant/api";
import { OwedNotFound } from "@avazal/schema/assistant/errors";
import type {
  OwedCounts,
  OwedCursor,
  OwedGroup,
  OwedItem,
  OwedMark,
  OwedPage,
} from "@avazal/schema/assistant/owed";
import {
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { type Member, MemberId } from "@avazal/schema/principal";
import { refKey } from "@avazal/schema/refs/object-ref";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import {
  Array as Arr,
  Clock,
  Config,
  Context,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  Stream,
} from "effect";
import { type Claim, owedGroup } from "../../domain/assistant/owed";
import { messageObject } from "../../domain/links/message-object";
import {
  type OwedCandidate,
  OwedStore,
  OwedStoreLive,
} from "../../repositories/assistant/owed-store";
import { LinkStore } from "../../repositories/link-store";
import { AmbientEffects } from "../ambient-effects";
import { AmbientState } from "../ambient-state";

export interface OwedShape {
  readonly counts: (viewer: Member) => Effect.Effect<OwedCounts>;
  readonly mark: (
    viewer: Member,
    ref: MessageRef,
    mark: OwedMark
  ) => Effect.Effect<void, OwedNotFound>;
  readonly page: (viewer: Member, query: OwedQuery) => Effect.Effect<OwedPage>;
}

export class Owed extends Context.Tag("@avazal/ambient/Owed")<
  Owed,
  OwedShape
>() {}

export const OWED_WINDOW = Duration.days(14);
const COUNTED_PAGES = 10;

const Paging = Config.integer("OWED_PAGE_SIZE").pipe(Config.withDefault(50));

interface Judged {
  readonly candidate: OwedCandidate;
  readonly group: OwedGroup;
  readonly verdict: Verdict;
}

const keyOf = (ref: MessageRef) => refKey(messageObject(ref));

const chatKey = (ref: MessageRef) => ({
  conversationId: toConversationId(ref.conversationId),
  messageId: toExternalId(ref.id),
});

const claimOf = (viewer: Member, claimedBy: string | null): Claim => {
  if (claimedBy === null) {
    return "nobody";
  }
  return claimedBy === viewer.memberId ? "viewer" : "someone_else";
};

const cursorOf = (candidate: OwedCandidate): OwedCursor => ({
  askedAt: DateTime.unsafeFromDate(candidate.askedAt),
  messageId: candidate.ref.id,
});

const notFound = () =>
  new OwedNotFound({ message: "That ask isn't there any more." });

export const OwedLive = Layer.effect(
  Owed,
  Effect.gen(function* () {
    const db = yield* Database;
    const store = yield* OwedStore;
    const state = yield* AmbientState;
    const links = yield* LinkStore;
    const objects = yield* ObjectRefs;
    const effects = yield* AmbientEffects;
    const done = yield* ChatActivityDone;
    const limit = yield* Paging;

    const answeredOf = (organizationId: string, refs: readonly MessageRef[]) =>
      Effect.map(links.touching(organizationId, refs.map(keyOf)), (found) => {
        const asks = new Set(refs.map(keyOf));
        return new Set(
          found
            .filter(
              (link) =>
                link.kind === "answers" &&
                link.undoneAt === undefined &&
                asks.has(refKey(link.to))
            )
            .map((link) => refKey(link.to))
        );
      });

    const judge = (viewer: Member, found: readonly OwedCandidate[]) =>
      Effect.gen(function* () {
        const refs = found.map(({ ref }) => ref);
        const [ambient, answered] = yield* Effect.all(
          [
            state.messages(viewer, refs, "live"),
            answeredOf(viewer.organizationId, refs),
          ],
          { concurrency: "unbounded" }
        );
        const verdicts = new Map(
          ambient.map(({ message, verdict }) => [keyOf(message), verdict])
        );
        return found.flatMap((candidate): Judged[] => {
          const key = keyOf(candidate.ref);
          const verdict = verdicts.get(key) ?? null;
          if (verdict === null) {
            return [];
          }
          const group = owedGroup(verdict, {
            answered: answered.has(key),
            claim: claimOf(viewer, candidate.claimedBy),
            teamReplied: candidate.teamReplied,
            viewerReplied: candidate.viewerReplied,
          });
          return group === null ? [] : [{ candidate, group, verdict }];
        });
      });

    const window = (viewer: Member, cursor: Option.Option<OwedCursor>) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const found = yield* store.candidates(viewer, {
          cursor,
          limit,
          now: new Date(now),
          since: new Date(now - Duration.toMillis(OWED_WINDOW)),
        });
        const next =
          found.length === limit
            ? Option.map(Arr.last(found), cursorOf)
            : Option.none();
        return { judged: yield* judge(viewer, found), next };
      });

    const itemsOf = (viewer: Member, judged: readonly Judged[]) =>
      Effect.gen(function* () {
        const refs = judged.map(({ candidate }) => candidate.ref);
        const claimers = [
          ...new Set(
            judged.flatMap(({ candidate }) =>
              candidate.claimedBy === null ? [] : [candidate.claimedBy]
            )
          ),
        ];
        const [details, titles, names] = yield* Effect.all(
          [
            store.details(viewer, refs),
            objects.summaries(
              viewer,
              refs.map((ref) => messageObject(ref))
            ),
            store.names(viewer.organizationId, claimers),
          ],
          { concurrency: "unbounded" }
        );
        return judged.flatMap(({ candidate, group, verdict }): OwedItem[] => {
          const { ref } = candidate;
          const detail = details.get(`${ref.conversationId}:${ref.id}`);
          const title = titles.get(keyOf(ref));
          if (
            detail === undefined ||
            title === undefined ||
            verdict.owed === null
          ) {
            return [];
          }
          const claimer =
            candidate.claimedBy === null
              ? undefined
              : {
                  memberId: MemberId.make(candidate.claimedBy),
                  name: names.get(candidate.claimedBy) ?? "A teammate",
                };
          return [
            {
              ref,
              conversationName: title.title,
              ...(candidate.threadRootId === null
                ? {}
                : { threadId: candidate.threadRootId }),
              author: {
                name: detail.author.name,
                external:
                  detail.author.kind === "external" ||
                  detail.author.kind === "guest",
              },
              preview: detail.preview,
              askedAt: DateTime.unsafeFromDate(candidate.askedAt),
              group,
              reason: verdict.owed,
              urgent: verdict.priority === "urgent",
              ...(claimer === undefined ? {} : { claimedBy: claimer }),
              stage: candidate.stage,
            },
          ];
        });
      });

    const page = (viewer: Member, query: OwedQuery) =>
      Effect.gen(function* () {
        const { judged, next } = yield* window(
          viewer,
          Option.fromNullable(query.cursor)
        );
        const items = yield* itemsOf(
          viewer,
          judged.filter(
            ({ group }) => query.group === undefined || group === query.group
          )
        );
        return Option.match(next, {
          onNone: (): OwedPage => ({ items }),
          onSome: (cursor): OwedPage => ({ items, next: cursor }),
        });
      }).pipe(Effect.withSpan("Owed.page"));

    const counts = (viewer: Member) =>
      Stream.paginateEffect(Option.none<OwedCursor>(), (cursor) =>
        Effect.map(window(viewer, cursor), ({ judged, next }) => [
          judged,
          Option.map(next, Option.some),
        ])
      ).pipe(
        Stream.take(COUNTED_PAGES),
        Stream.runFold(
          { yours: 0, customers: 0, urgent: 0 },
          (total, judged): OwedCounts => {
            const counted = judged.filter(
              ({ candidate, group }) =>
                group === "yours" || candidate.claimedBy === null
            );
            return {
              yours:
                total.yours +
                counted.filter(({ group }) => group === "yours").length,
              customers:
                total.customers +
                counted.filter(({ group }) => group === "customers").length,
              urgent:
                total.urgent +
                counted.filter(({ verdict }) => verdict.priority === "urgent")
                  .length,
            };
          }
        ),
        Effect.withSpan("Owed.counts")
      );

    const apply = (viewer: Member, ref: MessageRef, mark: OwedMark) => {
      const key = chatKey(ref);
      const session = {
        organizationId: viewer.organizationId,
        userId: viewer.userId,
      };
      switch (mark.mark) {
        case "done":
          return Effect.flatMap(done.markDone(session, key), (marked) =>
            Option.isSome(marked) ? Effect.void : Effect.fail(notFound())
          );
        case "snoozed":
          return Option.match(Option.fromNullable(mark.until), {
            onNone: () => Effect.fail(notFound()),
            onSome: (until) =>
              effects
                .remind(
                  viewer,
                  { ...key, at: DateTime.toDate(until) },
                  {
                    stepKey: `owed:snooze:${viewer.userId}:${ref.conversationId}:${ref.id}:${DateTime.toEpochMillis(until)}`,
                  }
                )
                .pipe(
                  Effect.asVoid,
                  Effect.catchTag("EffectRejected", () =>
                    Effect.fail(notFound())
                  )
                ),
          });
        case "not_mine":
        case "not_ask": {
          const kind = mark.mark;
          return Effect.flatMap(Clock.currentTimeMillis, (now) =>
            store.feedback(viewer, ref, kind, new Date(now))
          );
        }
        default:
          return mark.mark satisfies never;
      }
    };

    const mark = (viewer: Member, ref: MessageRef, owedMark: OwedMark) =>
      Effect.gen(function* () {
        const place = yield* store.place(viewer, ref);
        if (Option.isNone(place)) {
          return yield* Effect.fail(notFound());
        }
        yield* apply(viewer, ref, owedMark);
        yield* Effect.promise(() =>
          notifyRealtime(db, viewer.organizationId, {
            _tag: "AmbientChanged",
            workspaceId: toWorkspaceId(place.value.workspaceId),
            ...chatKey(ref),
          })
        );
      }).pipe(
        Effect.withSpan("Owed.mark", {
          attributes: { mark: owedMark.mark },
        })
      );

    return Owed.of({ counts, mark, page });
  })
).pipe(Layer.provide(OwedStoreLive));
