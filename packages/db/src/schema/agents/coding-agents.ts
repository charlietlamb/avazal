import {
  ConnectionAccessKind,
  PERSONAL_ONLY,
  Provider,
  RunAccess,
} from "@avazal/schema/agents/connections/access";
import { RunState } from "@avazal/schema/agents/runs/events";
import {
  type CaptainSnapshot,
  HarnessId,
} from "@avazal/schema/agents/runs/harness";
import { TriggerCause } from "@avazal/schema/agents/runs/run";
import {
  DEFAULT_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import {
  PauseReason,
  SourceKind,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { member } from "../auth/members";
import { instant, oneOf, organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { agentDevice } from "./devices";

export const agentConnection = pgTable(
  "agent_connections",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    ownerUserId: text("owner_user_id").notNull(),
    provider: text("provider").notNull(),
    accessKind: text("access_kind").notNull(),
    label: text("label").notNull(),
    principal: text("principal").notNull(),
    hint: text("hint").notNull(),
    shared: boolean("shared").notNull(),
    status: text("status").notNull(),
    secret: sealed("secret"),
    deviceId: text("device_id").references(() => agentDevice.id, {
      onDelete: "cascade",
    }),
    targets: jsonb("targets").$type<unknown>().notNull(),
    scopes: text("scopes").array(),
    expiresAt: instant("expires_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    index("agent_connections_org_idx").on(table.organizationId),
    uniqueIndex("agent_connections_device_key").on(
      table.deviceId,
      table.provider
    ),
    check(
      "agent_connections_device_check",
      sql`(${table.accessKind} = 'device') = (${table.secret} is null) and (${table.accessKind} = 'device') = (${table.deviceId} is not null)`
    ),
    check(
      "agent_connections_personal_check",
      sql`not (${table.accessKind} in (${sql.raw(
        [...PERSONAL_ONLY].map((kind) => `'${kind}'`).join(", ")
      )}) and ${table.shared})`
    ),
    oneOf(
      "agent_connections_provider_check",
      table.provider,
      Provider.literals
    ),
    oneOf(
      "agent_connections_access_kind_check",
      table.accessKind,
      ConnectionAccessKind.literals
    ),
    oneOf("agent_connections_status_check", table.status, ["ok", "broken"]),
    sameTenant(
      "agent_connections_member_fk",
      [table.organizationId, table.ownerUserId],
      [member.organizationId, member.userId]
    ),
  ]
);

export const agentOAuthState = pgTable(
  "agent_oauth_states",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    userId: text("user_id").notNull(),
    provider: text("provider").notNull(),
    clientId: text("client_id").notNull(),
    redirectUri: text("redirect_uri").notNull(),
    shared: boolean("shared").notNull(),
    verifier: sealed("verifier").notNull(),
    expiresAt: instant("expires_at").notNull(),
  },
  (table) => [
    index("agent_oauth_states_expires_idx").on(table.expiresAt),
    oneOf(
      "agent_oauth_states_provider_check",
      table.provider,
      Provider.literals
    ),
    sameTenant(
      "agent_oauth_states_member_fk",
      [table.organizationId, table.userId],
      [member.organizationId, member.userId]
    ),
  ]
);

export const trigger = pgTable(
  "triggers",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    ownerUserId: text("owner_user_id").notNull(),
    scope: text("scope").notNull(),
    name: sealed("name").notNull(),
    kind: text("kind").default("message"),
    sources: text("sources")
      .array()
      .notNull()
      .default(sql`array['message']::text[]`),
    when: sealed("when"),
    events: jsonb("events").$type<unknown>(),
    schedule: jsonb("schedule").$type<unknown>(),
    github: jsonb("github").$type<unknown>(),
    fitsPrompt: boolean("fits_prompt").notNull().default(false),
    nextRunAt: instant("next_run_at"),
    leaseUntil: instant("lease_until"),
    agentKind: text("agent_kind"),
    nativeSlack: jsonb("native_slack").$type<unknown>(),
    revision: integer("revision").notNull().default(1),
    routes: jsonb("routes")
      .$type<unknown>()
      .notNull()
      .default(sql`'[{"_tag":"Thread","mode":"draft"}]'::jsonb`),
    prompt: sealed("prompt").notNull(),
    refs: sealed("refs"),
    sensitivity: text("sensitivity").notNull().default(DEFAULT_SENSITIVITY),
    connectionId: text("connection_id"),
    targetId: text("target_id"),
    model: text("model"),
    enabled: boolean("enabled").notNull(),
    enabledAt: instant("enabled_at"),
    pausedReason: text("paused_reason"),
    pausedUntil: instant("paused_until"),
    notifiedAt: instant("notified_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    index("triggers_enabled_idx").on(table.organizationId, table.enabled),
    index("triggers_due_idx")
      .on(table.nextRunAt)
      .where(sql`${table.enabled} and 'schedule' = any(${table.sources})`),
    index("triggers_sources_idx").using("gin", table.sources),
    oneOf("triggers_scope_check", table.scope, TriggerScope.literals),
    check(
      "triggers_sources_check",
      sql`cardinality(${table.sources}) > 0 and ${table.sources} <@ array[${sql.raw(SourceKind.literals.map((kind) => `'${kind}'`).join(", "))}]::text[]`
    ),
    oneOf(
      "triggers_sensitivity_check",
      table.sensitivity,
      TriggerSensitivity.literals
    ),
    oneOf("triggers_agent_kind_check", table.agentKind, [
      "avazal",
      "connected",
    ]),
    oneOf(
      "triggers_paused_reason_check",
      table.pausedReason,
      PauseReason.literals
    ),
    sameTenant(
      "triggers_member_fk",
      [table.organizationId, table.ownerUserId],
      [member.organizationId, member.userId]
    ),
    foreignKey({
      name: "triggers_connection_fk",
      columns: [table.connectionId],
      foreignColumns: [agentConnection.id],
    }).onDelete("set null"),
  ]
);

export const agentRun = pgTable(
  "agent_runs",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    requesterUserId: text("requester_user_id").notNull(),
    connectionId: text("connection_id"),
    access: text("access").notNull(),
    triggerId: text("trigger_id"),
    triggerCause: text("trigger_cause"),
    executor: text("executor", { enum: ["connected", "native"] })
      .notNull()
      .default("connected"),
    nativeInput: sealed("native_input"),
    nativeResult: sealed("native_result"),
    nativeProgress: jsonb("native_progress").$type<unknown>(),
    harness: text("harness").notNull(),
    model: text("model"),
    modelFallback: text("model_fallback"),
    title: sealed("title").notNull(),
    target: jsonb("target").$type<unknown>(),
    state: text("state").notNull(),
    externalId: text("external_id"),
    externalUrl: text("external_url"),
    source: sealed("source").notNull(),
    bound: boolean("bound").notNull(),
    reply: jsonb("reply").$type<unknown>(),
    cursor: text("cursor"),
    lastSeq: integer("last_seq").notNull().default(0),
    watch: boolean("watch").notNull().default(true),
    preapproved: jsonb("preapproved").$type<unknown>(),
    places: jsonb("places").$type<unknown>(),
    reads: jsonb("reads").$type<unknown>(),
    routes: jsonb("routes").$type<unknown>(),
    routesQueuedAt: instant("routes_queued_at"),
    outcome: sealed("outcome"),
    deliveries: jsonb("deliveries").$type<unknown>(),
    match: jsonb("match").$type<unknown>(),
    threadKey: text("thread_key"),
    leaseOwner: text("lease_owner"),
    leaseUntil: instant("lease_until"),
    captain: jsonb("captain").$type<CaptainSnapshot>(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    unique("agent_runs_tenant_unique").on(table.id, table.organizationId),
    index("agent_runs_requester_idx").on(
      table.organizationId,
      table.requesterUserId,
      table.updatedAt
    ),
    index("agent_runs_trigger_idx").on(
      table.organizationId,
      table.triggerId,
      table.createdAt
    ),
    index("agent_runs_watch_idx")
      .on(table.leaseUntil)
      .where(sql`${table.watch}`),
    index("agent_runs_unrouted_idx")
      .on(table.updatedAt)
      .where(
        sql`${table.routesQueuedAt} is null and ${table.routes} is not null`
      ),
    oneOf("agent_runs_harness_check", table.harness, HarnessId.literals),
    oneOf("agent_runs_access_check", table.access, RunAccess.literals),
    oneOf(
      "agent_runs_trigger_cause_check",
      table.triggerCause,
      TriggerCause.literals
    ),
    oneOf("agent_runs_state_check", table.state, RunState.literals),
    sameTenant(
      "agent_runs_member_fk",
      [table.organizationId, table.requesterUserId],
      [member.organizationId, member.userId]
    ),
    foreignKey({
      name: "agent_runs_connection_fk",
      columns: [table.connectionId],
      foreignColumns: [agentConnection.id],
    }).onDelete("set null"),
    foreignKey({
      name: "agent_runs_trigger_fk",
      columns: [table.triggerId],
      foreignColumns: [trigger.id],
    }).onDelete("set null"),
  ]
);

export const agentRunEvent = pgTable(
  "agent_run_events",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    key: text("key"),
    at: instant("at").notNull(),
    event: sealed("event").notNull(),
  },
  (table) => [
    uniqueIndex("agent_run_events_seq_key").on(table.runId, table.seq),
    uniqueIndex("agent_run_events_dedupe_key").on(table.runId, table.key),
  ]
);
