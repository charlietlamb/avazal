import type { StoredGrant } from "@avazal/access/repositories/grant-row";
import { ChatReads } from "@avazal/chat/repositories/chat-reads";
import { Database } from "@avazal/db/client";
import { member, organization, user } from "@avazal/db/schema";
import type { Grant, GrantAudience } from "@avazal/schema/access/api";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { count, eq, inArray } from "drizzle-orm";
import { DateTime, Effect, Match, Option } from "effect";

const PRIVATE_CHANNEL = "Private channel";

interface Person {
  readonly email: string;
  readonly id: string;
  readonly image: string | null;
  readonly name: string;
}

export const makeGrantViews = Effect.gen(function* () {
  const db = yield* Database;
  const chats = yield* ChatReads;

  const people = (ids: readonly string[]) =>
    ids.length === 0
      ? Effect.succeed(new Map<string, Person>())
      : Effect.promise(() =>
          db
            .select({
              id: user.id,
              name: user.name,
              email: user.email,
              image: user.image,
            })
            .from(user)
            .where(inArray(user.id, [...ids]))
        ).pipe(Effect.map((rows) => new Map(rows.map((row) => [row.id, row]))));

  const organizationOf = (organizationId: string) =>
    Effect.promise(async () => {
      const [named] = await db
        .select({ name: organization.name })
        .from(organization)
        .where(eq(organization.id, organizationId));
      const [members] = await db
        .select({ total: count() })
        .from(member)
        .where(eq(member.organizationId, organizationId));
      return { name: named?.name ?? "", memberCount: members?.total ?? 0 };
    });

  const channel = (viewer: Member, conversationId: ConversationId) =>
    Effect.map(
      chats.conversation(viewer, conversationId),
      Option.match({
        onNone: (): GrantAudience => ({
          _tag: "Conversation",
          conversationId,
          name: PRIVATE_CHANNEL,
          kind: "private",
          memberCount: 0,
        }),
        onSome: (detail): GrantAudience => ({
          _tag: "Conversation",
          conversationId,
          name: detail.conversation.name ?? "",
          kind: detail.conversation.kind,
          memberCount: detail.memberCount,
        }),
      })
    );

  return Effect.fn("GrantViews.render")(function* (
    viewer: Member,
    grants: readonly StoredGrant[]
  ) {
    const named = yield* people([
      ...new Set(
        grants.flatMap((grant) => [
          ...(grant.to._tag === "Person" ? [grant.to.userId] : []),
          ...(grant.grantedBy === null ? [] : [grant.grantedBy]),
        ])
      ),
    ]);
    const wide = grants.some((grant) => grant.to._tag === "Organization")
      ? Option.some(yield* organizationOf(viewer.organizationId))
      : Option.none();

    const audience = (grant: StoredGrant) =>
      Match.value(grant.to).pipe(
        Match.tagsExhaustive({
          Person: ({ userId }) => {
            const person = named.get(userId);
            return Effect.succeed<GrantAudience>({
              _tag: "Person",
              userId,
              name: person?.name ?? "",
              email: person?.email ?? "",
              image: person?.image ?? null,
            });
          },
          Conversation: ({ conversationId }) => channel(viewer, conversationId),
          Organization: () =>
            Effect.succeed<GrantAudience>({
              _tag: "Organization",
              ...Option.getOrElse(wide, () => ({ name: "", memberCount: 0 })),
            }),
        })
      );

    return yield* Effect.forEach(
      grants,
      (grant) =>
        Effect.map(
          audience(grant),
          (to): Grant => ({
            id: grant.id,
            ref: grant.ref,
            to,
            level: grant.level,
            sharedBy:
              grant.grantedBy === null
                ? null
                : {
                    userId: grant.grantedBy,
                    name: named.get(grant.grantedBy)?.name ?? "",
                  },
            createdAt: DateTime.unsafeMake(grant.createdAt),
            card: null,
          })
        ),
      { concurrency: 4 }
    );
  });
});
