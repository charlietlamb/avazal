import { chatPresence } from "@avazal/db/schema";
import { sql } from "drizzle-orm";
import type { ChatChangeOf } from "../../domain/changes";
import { notifyPresence } from "../members/presence";
import type { ApplyContext } from "./apply-context";

type ObservationColumn = typeof chatPresence.dndUntil;

const latest = (
  value: ObservationColumn | typeof chatPresence.providerState,
  observedAt: ObservationColumn
) => {
  const incomingTime = sql`excluded.${sql.identifier(observedAt.name)}`;
  return sql`case when ${observedAt} is null or ${incomingTime} >= ${observedAt}
    then excluded.${sql.identifier(value.name)} else ${value} end`;
};

const withoutLegacyScheduleEnd = () => {
  const {
    dndScheduleEnd,
    dndScheduleObservedAt,
    dndSnoozeObservedAt,
    dndUntil,
  } = chatPresence;
  return sql`case when ${dndScheduleObservedAt} is null
    and ${dndSnoozeObservedAt} is null
    and ${dndUntil} = ${dndScheduleEnd}
    then null else ${dndUntil} end`;
};

export const seePresence = async (
  context: ApplyContext,
  change: ChatChangeOf<"PresenceSeen">
) => {
  const presence = {
    ...(change.state === undefined
      ? {}
      : { providerState: change.state, providerCheckedAt: change.at }),
    ...(change.inCall === undefined ? {} : { inCall: change.inCall }),
  };
  const { dndUntil, dndScheduleStart, dndScheduleEnd } = chatPresence;
  const { dndSnoozeObservedAt, dndScheduleObservedAt } = chatPresence;
  const { providerState, providerCheckedAt } = chatPresence;
  const columns = {
    ...(change.state === undefined
      ? {}
      : {
          providerState: latest(providerState, providerCheckedAt),
          providerCheckedAt: latest(providerCheckedAt, providerCheckedAt),
        }),
    ...(change.inCall === undefined ? {} : { inCall: change.inCall }),
    ...(change.dndSchedule === undefined
      ? {}
      : {
          dndUntil: withoutLegacyScheduleEnd(),
          dndScheduleStart: latest(dndScheduleStart, dndScheduleObservedAt),
          dndScheduleEnd: latest(dndScheduleEnd, dndScheduleObservedAt),
          dndScheduleObservedAt: latest(
            dndScheduleObservedAt,
            dndScheduleObservedAt
          ),
        }),
    ...(change.dndUntil === undefined
      ? {}
      : {
          dndUntil: latest(dndUntil, dndSnoozeObservedAt),
          dndSnoozeObservedAt: latest(dndSnoozeObservedAt, dndSnoozeObservedAt),
        }),
  };
  const insert = context.tx.insert(chatPresence).values({
    workspaceId: context.workspaceId,
    memberExternalId: change.memberId,
    organizationId: context.organizationId,
    ...presence,
    ...(change.dndUntil === undefined
      ? {}
      : { dndUntil: change.dndUntil, dndSnoozeObservedAt: change.at }),
    ...(change.dndSchedule === undefined
      ? {}
      : {
          dndScheduleStart: change.dndSchedule?.start ?? null,
          dndScheduleEnd: change.dndSchedule?.end ?? null,
          dndScheduleObservedAt: change.at,
        }),
  });
  await (Object.keys(columns).length === 0
    ? insert.onConflictDoNothing()
    : insert.onConflictDoUpdate({
        target: [chatPresence.workspaceId, chatPresence.memberExternalId],
        set: columns,
      }));
  await notifyPresence(context.tx, context, [change.memberId], context.now);
};
