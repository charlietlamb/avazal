import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatAccount, member } from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { toConversationId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { and, eq, ne, sql } from "drizzle-orm";
import { Effect } from "effect";
import { chatConversationPolicy } from "../../src/access/chat-conversation-policy";
import type { ChatChange } from "../../src/domain/changes";
import { ChatAccounts } from "../../src/repositories/accounts/chat-accounts";
import {
  ChatTestLive,
  conversation,
  joined,
  ME,
  setUpWorkspace,
  x,
} from "../chat-fixtures";

const GENERAL = x("C0GENERAL");
const RANDOM = x("C0RANDOM");
const SECRET = x("G0SECRET");
const FORMER = x("C0FORMER");
const COLLEAGUE = x("U0COLLEAGUE");

interface Judged extends Record<string, unknown> {
  readonly live: boolean;
  readonly organization: string | null;
  readonly reply: boolean;
  readonly view: boolean;
}

const workspace = (slug: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const space = yield* setUpWorkspace(slug);
    const colleague = yield* seedMember(
      space.owner.organizationId,
      `${slug}-colleague`
    );
    yield* (yield* ChatAccounts).upsertAccount({
      workspaceId: space.workspaceId,
      organizationId: space.owner.organizationId,
      userId: colleague.userId,
      authAccountId: null,
      memberExternalId: COLLEAGUE,
      scope: null,
    });
    const membership = (
      conversationId: typeof GENERAL,
      memberId: typeof ME,
      state: "joined" | "left"
    ): ChatChange => ({
      _tag: "MembershipSet",
      conversationId,
      memberId,
      state,
      at: new Date(state === "joined" ? 0 : 1000),
    });
    yield* space.apply([
      conversation(GENERAL),
      joined(GENERAL),
      conversation(RANDOM),
      conversation(FORMER),
      joined(FORMER),
      membership(FORMER, COLLEAGUE, "joined"),
      membership(FORMER, ME, "left"),
      conversation(SECRET, { kind: "private" }),
      membership(SECRET, COLLEAGUE, "joined"),
    ]);
    const policy = yield* chatConversationPolicy;
    const judge = (viewer: Member, externalId: typeof GENERAL) =>
      Effect.gen(function* () {
        const found = yield* Effect.promise(() =>
          db.query.chatConversation.findFirst({
            where: (table, { eq: equals }) =>
              and(
                equals(table.workspaceId, space.workspaceId),
                equals(table.externalId, externalId)
              ),
          })
        );
        if (found === undefined) {
          return yield* Effect.dieMessage(`${externalId} was not stored`);
        }
        const id = sql`${toConversationId(found.id)}::text`;
        const native = policy.native(viewer, id);
        const { rows } = yield* Effect.promise(() =>
          db.execute<Judged>(
            sql`select ${native.view ?? sql`false`} as view, ${native.reply ?? sql`false`} as reply, ${policy.live(id)} as live, ${policy.organization(id)} as organization`
          )
        );
        return rows[0];
      });
    return { ...space, db, judge };
  });

it.layer(ChatTestLive)("chatConversationPolicy", (test) => {
  test.effect(
    "reply when joined, view for an unjoined public channel, nothing for an unjoined private one",
    () =>
      Effect.gen(function* () {
        const { owner, judge } = yield* workspace("policy-native");
        const org = owner.organizationId;
        expect(yield* judge(owner, GENERAL)).toEqual({
          view: true,
          reply: true,
          live: true,
          organization: org,
        });
        expect(yield* judge(owner, RANDOM)).toEqual({
          view: true,
          reply: false,
          live: false,
          organization: org,
        });
        expect(yield* judge(owner, SECRET)).toEqual({
          view: false,
          reply: false,
          live: true,
          organization: org,
        });
        expect(yield* judge(owner, FORMER)).toMatchObject({
          view: true,
          reply: false,
        });
      })
  );

  test.effect(
    "a revoked account keeps nothing and the channel is no longer live",
    () =>
      Effect.gen(function* () {
        const { owner, judge, db } = yield* workspace("policy-revoked");
        yield* Effect.promise(() =>
          db
            .update(chatAccount)
            .set({ status: "revoked" })
            .where(eq(chatAccount.userId, owner.userId))
        );
        expect(yield* judge(owner, GENERAL)).toMatchObject({
          view: false,
          reply: false,
          live: false,
        });
      })
  );

  test.effect("a member removed from the org keeps nothing", () =>
    Effect.gen(function* () {
      const { owner, judge, db } = yield* workspace("policy-removed");
      const inOrg = eq(member.organizationId, owner.organizationId);
      yield* Effect.promise(async () => {
        await db
          .update(member)
          .set({ role: "owner" })
          .where(and(inOrg, ne(member.userId, owner.userId)));
        await db
          .delete(member)
          .where(and(inOrg, eq(member.userId, owner.userId)));
      });
      expect(yield* judge(owner, GENERAL)).toMatchObject({
        view: false,
        reply: false,
        live: false,
      });
    })
  );

  test.effect("a member of another org gets no native level", () =>
    Effect.gen(function* () {
      const { judge } = yield* workspace("policy-home");
      const stranger = yield* seedOrganization("policy-stranger");
      expect(yield* judge(stranger, GENERAL)).toMatchObject({
        view: false,
        reply: false,
        live: true,
      });
    })
  );
});
