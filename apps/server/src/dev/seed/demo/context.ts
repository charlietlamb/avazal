import { Database } from "@avazal/db/client";
import { member } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { Member, type Session } from "@avazal/schema/principal";
import { and, eq } from "drizzle-orm";
import { Clock, Effect, Schema } from "effect";

export interface DemoContext {
  readonly chatWorkspaceId: ChatWorkspaceId;
  readonly mailAccountId: MailAccountId;
  readonly now: Date;
  readonly owner: Session;
}

const MINUTE = 60_000;

export const minutesAgo = (context: DemoContext, minutes: number) =>
  new Date(context.now.getTime() - minutes * MINUTE);

export const minutesFromNow = (context: DemoContext, minutes: number) =>
  new Date(context.now.getTime() + minutes * MINUTE);

const frozenClock = (at: Date): Clock.Clock => {
  const millis = at.getTime();
  const nanos = BigInt(millis) * 1_000_000n;
  return {
    [Clock.ClockTypeId]: Clock.ClockTypeId,
    unsafeCurrentTimeMillis: () => millis,
    unsafeCurrentTimeNanos: () => nanos,
    currentTimeMillis: Effect.succeed(millis),
    currentTimeNanos: Effect.succeed(nanos),
    sleep: () => Effect.void,
  };
};

export const asOf = (at: Date) => Effect.withClock(frozenClock(at));

export const ownerMember = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [owner] = yield* Effect.promise(() =>
      db
        .select({ id: member.id, role: member.role })
        .from(member)
        .where(
          and(
            eq(member.organizationId, context.owner.organizationId),
            eq(member.userId, context.owner.userId)
          )
        )
    );
    return Schema.decodeUnknownSync(Member)({
      _tag: "Member",
      userId: context.owner.userId,
      organizationId: context.owner.organizationId,
      memberId: owner?.id,
      role: owner?.role,
    });
  });
