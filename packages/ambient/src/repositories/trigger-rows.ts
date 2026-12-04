import { agentRun, trigger } from "@avazal/db/schema";
import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { TriggerSensitivity } from "@avazal/schema/ambient/policy";
import { SlackNativeSettings } from "@avazal/schema/ambient/triggers/native-slack";
import type { PromptRef } from "@avazal/schema/ambient/triggers/prompt";
import { StoredRule } from "@avazal/schema/ambient/triggers/sources";
import {
  defaultRoutesOf,
  PauseReason,
  type Trigger,
  type TriggerAgent,
  type TriggerConditions,
  type TriggerDraft,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Member } from "@avazal/schema/principal";
import { sql } from "drizzle-orm";
import { Option, Schema } from "effect";

export interface StoredTrigger {
  readonly enabledAt: Date | null;
  readonly organizationId: string;
  readonly owner: Option.Option<Member>;
  readonly ownerTimeZone: string | null;
  readonly revision?: number;
  readonly trigger: Trigger;
}

export interface TriggerRow
  extends Omit<
    typeof trigger.$inferSelect,
    "name" | "when" | "prompt" | "refs"
  > {
  readonly lastRunAt: Date | null;
  readonly name: string;
  readonly ownerMemberId: string | null;
  readonly ownerRole: string | null;
  readonly ownerTimeZone: string | null;
  readonly prompt: string;
  readonly refs: readonly PromptRef[] | null;
  readonly when: TriggerConditions | null;
}

export const decodeId = Schema.decodeUnknownSync(TriggerId);
const decodeMember = Schema.decodeUnknownOption(Member);
const decodeScope = Schema.decodeUnknownSync(TriggerScope);
const decodeReason = Schema.decodeUnknownSync(PauseReason);
const decodeSensitivity = Schema.decodeUnknownSync(TriggerSensitivity);
const decodeRule = Schema.decodeUnknownSync(StoredRule);
const encodeRule = Schema.encodeSync(StoredRule);
const decodeConnectionId = Schema.decodeUnknownSync(AgentConnectionId);

export const ownerOf = (row: TriggerRow) =>
  row.ownerMemberId === null || row.ownerRole === null
    ? Option.none()
    : decodeMember({
        _tag: "Member",
        userId: row.ownerUserId,
        organizationId: row.organizationId,
        memberId: row.ownerMemberId,
        role: parseOrganizationRole(row.ownerRole),
      });

const agentOf = (row: TriggerRow): TriggerAgent | null => {
  if (row.agentKind === "avazal") {
    const slack = Schema.decodeUnknownOption(SlackNativeSettings)(
      row.nativeSlack
    );
    return {
      _tag: "Avazal",
      ...Option.match(slack, {
        onNone: () => ({}),
        onSome: (settings) => ({ slack: settings }),
      }),
    };
  }
  return row.connectionId === null
    ? null
    : {
        _tag: "Connected",
        connectionId: decodeConnectionId(row.connectionId),
        targetId: row.targetId,
        ...(row.model === null ? {} : { model: row.model }),
      };
};

export const ruleOf = ({ when, routes }: TriggerDraft) =>
  encodeRule({
    when,
    routes: routes ?? defaultRoutesOf(when),
  });

const pauseOf = (row: TriggerRow, now: Date): Trigger["paused"] =>
  row.pausedReason === null ||
  (row.pausedUntil !== null && row.pausedUntil <= now)
    ? null
    : {
        reason: decodeReason(row.pausedReason),
        until: row.pausedUntil,
        since: row.notifiedAt ?? row.updatedAt,
      };

export const viewOf = (row: TriggerRow, now: Date): Trigger => ({
  id: decodeId(row.id),
  name: row.name,
  scope: decodeScope(row.scope),
  ownerId: row.ownerUserId,
  ...decodeRule({
    sources: row.sources,
    events: row.events,
    github: row.github,
    fitsPrompt: row.fitsPrompt,
    when: row.when,
    schedule: row.schedule,
    routes: row.routes,
  }),
  agent: agentOf(row),
  prompt: row.prompt,
  ...(row.refs === null ? {} : { refs: row.refs }),
  sensitivity: decodeSensitivity(row.sensitivity),
  enabled: row.enabled,
  paused: pauseOf(row, now),
  lastRunAt: row.lastRunAt,
  suggested: row.enabledAt === null,
});

export const lastRunAt =
  sql<Date | null>`(select max(${agentRun.createdAt}) from ${agentRun} where ${agentRun.organizationId} = ${trigger.organizationId} and ${agentRun.triggerId} = ${trigger.id})`.mapWith(
    agentRun.createdAt
  );

export const resumed = {
  pausedReason: null,
  pausedUntil: null,
  notifiedAt: null,
};
