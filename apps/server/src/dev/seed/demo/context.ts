import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Clock, Effect } from "effect";
import { memberOf } from "../../demo-owner";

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

export const ownerMember = (context: DemoContext) => memberOf(context.owner);
