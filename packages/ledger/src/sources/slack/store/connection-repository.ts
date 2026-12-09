import { type SQL, sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { LedgerDb, LedgerTx } from "../../../store/ledger-db";
import { textArray } from "../../../store/pg-array";
import { select, selectOne, storeCall } from "../../../store/store-call";

import { audienceOf, visible } from "../../../store/visible";

export interface ConnectionFields {
  readonly bot: boolean;
  readonly personId: string;
  readonly recordBotGrant?: boolean;
  readonly scopes: readonly string[];
  readonly slackUserId: string;
  readonly userId: string;
}

export interface Membership {
  readonly id: string;
  readonly name: string;
  readonly restricted: boolean;
}

const HolderRow = Schema.Struct({
  slack_user_id: Schema.String,
  token: Schema.Uint8ArrayFromSelf,
  bot: Schema.Boolean,
});

export interface HolderPick {
  readonly bot?: boolean;
  readonly channel?: string;
  readonly slackUserId?: string;
  readonly userId?: string;
}

const captures = (channel: SQL) =>
  sql`(not k.bot or not exists (select 1 from ledger.slack_channels rc
    where rc.org_id = k.org_id and rc.source_id = k.source_id and rc.channel_id = ${channel} and rc.restricted))`;

const pickOf = (pick: HolderPick) =>
  sql.join(
    [
      pick.channel === undefined
        ? sql``
        : sql`and exists (select 1 from ledger.slack_memberships m
          where m.org_id = k.org_id and m.source_id = k.source_id and m.slack_user_id = k.slack_user_id and m.channel_id = ${pick.channel})
          and ${captures(sql`${pick.channel}`)}`,
      pick.slackUserId === undefined
        ? sql``
        : sql`and k.slack_user_id = ${pick.slackUserId}`,
      pick.userId === undefined
        ? sql``
        : sql`and k.user_id = ${pick.userId} and not k.bot`,
      pick.bot === undefined ? sql`` : sql`and k.bot = ${pick.bot}`,
    ],
    sql` `
  );

export const readHolder = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  pick: HolderPick
) =>
  selectOne(
    db,
    HolderRow,
    sql`select k.slack_user_id, k.token, k.bot from ledger.slack_connections k
      where k.org_id = ${orgId} and k.source_id = ${sourceId} and k.token is not null ${pickOf(pick)}
      order by k.bot, k.synced_at desc nulls last, k.connected_at desc limit 1`
  );

const DmRoute = Schema.Struct({
  source_id: Schema.String,
  slack_user_id: Schema.NullOr(Schema.String),
  can_preview: Schema.Boolean,
});

export const readDmRoute = (
  db: LedgerDb,
  orgId: string,
  personId: string,
  preview?: { readonly sourceId: string; readonly eventId: string }
) => {
  const canPreview =
    preview === undefined
      ? sql`false`
      : sql`p.token is not null and b.source_id = ${preview.sourceId} and exists (
      select 1 from ledger.events e
      join ledger.watermarks w on w.org_id = e.org_id
      where e.id = ${preview.eventId} and e.source_id = b.source_id
        and ${visible(audienceOf({ orgId, person: personId }), sql`w.seq`)}
    )`;
  return selectOne(
    db,
    DmRoute,
    sql`select b.source_id, p.slack_user_id, ${canPreview} as can_preview
      from ledger.slack_connections b
      join ledger.slack_installs i on i.org_id = b.org_id and i.source_id = b.source_id and i.disabled_at is null
      left join ledger.slack_connections p on p.org_id = b.org_id and p.source_id = b.source_id
        and p.person_id = ${personId} and not p.bot
      where b.org_id = ${orgId} and b.bot and b.token is not null
      order by p.slack_user_id is null, b.connected_at desc limit 1`
  );
};

export const canDm = (db: LedgerDb, orgId: string, personId: string) =>
  Effect.map(
    readDmRoute(db, orgId, personId),
    Option.exists(({ slack_user_id }) => slack_user_id !== null)
  );

const member = sql`exists (select 1 from ledger.slack_memberships m
    join ledger.slack_connections k on k.org_id = m.org_id and k.source_id = m.source_id and k.slack_user_id = m.slack_user_id
    where m.org_id = t.org_id and m.source_id = t.source_id and m.channel_id = t.target and k.token is not null and ${captures(sql`t.target`)})`;

export const settle = async (tx: LedgerTx, orgId: string, sourceId: string) => {
  const prefix = `ledger:${orgId}:${sourceId}:`;
  await tx.execute(
    sql`select 1 from ledger.sources where org_id = ${orgId} and id = ${sourceId} for share`
  );
  await tx.execute(sql`insert into ledger.restricted_scopes (org_id, key_scope, viewers)
    select c.org_id, ${prefix}::text || c.channel_id, coalesce((select array_agg(distinct k.person_id order by k.person_id)
      from ledger.slack_memberships m
      join ledger.slack_connections k on k.org_id = m.org_id and k.source_id = m.source_id and k.slack_user_id = m.slack_user_id
      where m.org_id = c.org_id and m.source_id = c.source_id and m.channel_id = c.channel_id and k.token is not null and not k.bot), '{}')
    from ledger.slack_channels c
    where c.org_id = ${orgId} and c.source_id = ${sourceId} and c.restricted
    on conflict (org_id, key_scope) do update set viewers = excluded.viewers`);
  await tx.execute(sql`delete from ledger.restricted_scopes r
    where r.org_id = ${orgId} and starts_with(r.key_scope, ${prefix})
      and not exists (select 1 from ledger.slack_channels c
        where c.org_id = r.org_id and c.source_id = ${sourceId} and c.restricted and ${prefix}::text || c.channel_id = r.key_scope)`);
  await tx.execute(sql`with gone as (
      update ledger.source_targets t set state = 'removed'
      where t.org_id = ${orgId} and t.source_id = ${sourceId} and t.state = 'recording' and not ${member}
      returning t.target)
    update ledger.slack_channels c set pause_reason = 'no_member'
    from gone where c.org_id = ${orgId} and c.source_id = ${sourceId} and c.channel_id = gone.target`);
  await tx.execute(sql`with back as (
      update ledger.source_targets t set state = 'recording'
      from ledger.slack_channels c
      where t.org_id = ${orgId} and t.source_id = ${sourceId} and t.state = 'removed'
        and c.org_id = t.org_id and c.source_id = t.source_id and c.channel_id = t.target
        and c.pause_reason = 'no_member' and ${member}
      returning t.target)
    update ledger.slack_channels c set pause_reason = null
    from back where c.org_id = ${orgId} and c.source_id = ${sourceId} and c.channel_id = back.target`);
};

const settled =
  (db: LedgerDb, orgId: string, sourceId: string) =>
  (write: (tx: LedgerTx) => Promise<boolean>) =>
    storeCall(() =>
      db.transaction(async (tx) => {
        const done = await write(tx);
        if (done) {
          await settle(tx, orgId, sourceId);
        }
        return done;
      })
    );

const changed = (result: { readonly rowCount?: number | null }) =>
  (result.rowCount ?? 0) > 0;

export const upsertConnection = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  fields: ConnectionFields,
  token: Uint8Array,
  at: Date
) =>
  settled(
    db,
    orgId,
    sourceId
  )(async (tx) => {
    await tx.execute(sql`insert into ledger.slack_connections (org_id, source_id, slack_user_id, user_id, person_id, token, scopes, bot, bot_grant_generation, connected_at)
      values (${orgId}, ${sourceId}, ${fields.slackUserId}, ${fields.userId}, ${fields.personId}, ${token}, ${textArray(fields.scopes)}, ${fields.bot}, case when ${fields.bot && fields.recordBotGrant === true} then gen_random_uuid() end, ${at})
      on conflict (org_id, source_id, slack_user_id) do update set
        user_id = excluded.user_id, person_id = excluded.person_id, token = excluded.token,
        scopes = excluded.scopes, bot = excluded.bot, bot_grant_generation = excluded.bot_grant_generation, connected_at = excluded.connected_at, synced_at = null`);
    return true;
  });

export type Revoked =
  | { readonly slackUserIds: readonly string[] }
  | { readonly userId: string }
  | { readonly bot: true };

const revokedOf = (revoked: Revoked) => {
  if ("bot" in revoked) {
    return sql`k.bot`;
  }
  return "userId" in revoked
    ? sql`k.user_id = ${revoked.userId} and not k.bot`
    : sql`k.slack_user_id = any(${textArray(revoked.slackUserIds)})`;
};

export const revokeConnections = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  revoked: Revoked
) => {
  const which = revokedOf(revoked);
  return settled(
    db,
    orgId,
    sourceId
  )(async (tx) => {
    const { rows } =
      await tx.execute(sql`update ledger.slack_connections k set token = null, bot_grant_generation = null
      where k.org_id = ${orgId} and k.source_id = ${sourceId} and k.token is not null and ${which}
      returning k.slack_user_id`);
    const users = rows.map((row) => String(row.slack_user_id));
    await tx.execute(sql`delete from ledger.slack_memberships
      where org_id = ${orgId} and source_id = ${sourceId} and slack_user_id = any(${textArray(users)})`);
    return users.length > 0;
  });
};

export const replaceMemberships = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  slackUserId: string,
  channels: readonly Membership[],
  at: Date
) =>
  settled(
    db,
    orgId,
    sourceId
  )(async (tx) => {
    const ids = textArray(channels.map(({ id }) => id));
    await tx.execute(sql`delete from ledger.slack_memberships
      where org_id = ${orgId} and source_id = ${sourceId} and slack_user_id = ${slackUserId} and not (channel_id = any(${ids}))`);
    await tx.execute(sql`insert into ledger.slack_memberships (org_id, source_id, channel_id, slack_user_id)
      select ${orgId}, ${sourceId}, unnest(${ids}), ${slackUserId}
      on conflict do nothing`);
    await tx.execute(sql`update ledger.slack_channels c
      set restricted = c.restricted or seen.restricted, name = case when seen.name = '' then c.name else seen.name end
      from unnest(${ids}, ${textArray(channels.map(({ name }) => name))}, ${sql.param(channels.map(({ restricted }) => restricted))}::boolean[])
        as seen(id, name, restricted)
      where c.org_id = ${orgId} and c.source_id = ${sourceId} and c.channel_id = seen.id`);
    await tx.execute(sql`update ledger.slack_connections set synced_at = ${at}
      where org_id = ${orgId} and source_id = ${sourceId} and slack_user_id = ${slackUserId}`);
    return true;
  });

export const changeMembership = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  change: {
    readonly channel: string;
    readonly joined: boolean;
    readonly users: readonly string[];
  }
) =>
  settled(
    db,
    orgId,
    sourceId
  )(async (tx) => {
    const users = textArray(change.users);
    return changed(
      await tx.execute(
        change.joined
          ? sql`insert into ledger.slack_memberships (org_id, source_id, channel_id, slack_user_id)
          select org_id, source_id, ${change.channel}, slack_user_id from ledger.slack_connections
          where org_id = ${orgId} and source_id = ${sourceId} and slack_user_id = any(${users}) and token is not null
          on conflict do nothing`
          : sql`delete from ledger.slack_memberships
          where org_id = ${orgId} and source_id = ${sourceId} and channel_id = ${change.channel} and slack_user_id = any(${users})`
      )
    );
  });

export const restrictChannel = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  channelId: string
) =>
  settled(
    db,
    orgId,
    sourceId
  )(async (tx) =>
    changed(
      await tx.execute(sql`update ledger.slack_channels c set restricted = true
        where c.org_id = ${orgId} and c.source_id = ${sourceId} and c.channel_id = ${channelId}
          and (not c.restricted or not exists (select 1 from ledger.restricted_scopes r
            where r.org_id = c.org_id and r.key_scope = ${`ledger:${orgId}:${sourceId}:`}::text || c.channel_id))`)
    )
  );

const DueSync = Schema.Struct({
  org_id: Schema.String,
  source_id: Schema.String,
  slack_user_id: Schema.String,
});
export type DueSync = typeof DueSync.Type;

export const dueSyncs = (db: LedgerDb, cutoff: Date, limit: number) =>
  select(
    db,
    DueSync,
    sql`select k.org_id, k.source_id, k.slack_user_id from ledger.slack_connections k
      join ledger.sources s on s.org_id = k.org_id and s.id = k.source_id
      where k.token is not null and not k.bot and s.enabled and (k.synced_at is null or k.synced_at < ${cutoff})
      order by k.synced_at nulls first limit ${limit}`
  );

const ChannelId = Schema.Struct({ channel_id: Schema.String });

export const channelsOf = (
  db: LedgerDb,
  orgId: string,
  sourceId: string,
  userId: string
) =>
  select(
    db,
    ChannelId,
    sql`select m.channel_id from ledger.slack_memberships m
      join ledger.slack_connections k on k.org_id = m.org_id and k.source_id = m.source_id and k.slack_user_id = m.slack_user_id
      where m.org_id = ${orgId} and m.source_id = ${sourceId} and k.user_id = ${userId} and k.token is not null and not k.bot`
  );

const Connected = Schema.Struct({
  source_id: Schema.String,
  person_id: Schema.String,
});

export const connectedPeople = (db: LedgerDb, orgId: string) =>
  select(
    db,
    Connected,
    sql`select distinct source_id, person_id from ledger.slack_connections
      where org_id = ${orgId} and token is not null and not bot order by source_id, person_id`
  );

const Asker = Schema.Struct({
  teamId: Schema.String,
  userId: Schema.String,
});

export const readAsker = (db: LedgerDb, orgId: string, personId: string) =>
  selectOne(
    db,
    Asker,
    sql`select i.team_id as "teamId", k.slack_user_id as "userId" from ledger.slack_connections k
      join ledger.slack_installs i on i.org_id = k.org_id and i.source_id = k.source_id
      where k.org_id = ${orgId} and k.person_id = ${personId} and i.disabled_at is null
        and not k.bot and k.token is not null
      order by k.connected_at desc limit 1`
  );

const SlackMember = Schema.Struct({
  org_id: Schema.String,
  user_id: Schema.String,
});

export const readSlackMember = (
  db: LedgerDb,
  teamId: string,
  slackUserId: string
) =>
  selectOne(
    db,
    SlackMember,
    sql`select k.org_id, k.user_id from ledger.slack_connections k
      join ledger.slack_installs i on i.org_id = k.org_id and i.source_id = k.source_id
      where i.team_id = ${teamId} and i.disabled_at is null
        and k.slack_user_id = ${slackUserId} and not k.bot and k.token is not null
      limit 1`
  );
