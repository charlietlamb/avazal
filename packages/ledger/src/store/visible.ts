import { type SQL, sql } from "drizzle-orm";
import { erasureCovers } from "./erasure";

export interface Audience {
  readonly orgId: string;
  readonly viewer: string | null;
}

export const wholeOrg = (orgId: string): Audience => ({ orgId, viewer: null });

export const sharedOnly = (orgId: string): Audience => ({ orgId, viewer: "" });

export const audienceOf = (viewer: {
  readonly orgId: string;
  readonly person?: string;
}): Audience => ({ orgId: viewer.orgId, viewer: viewer.person ?? "" });

export const liveAt = (alias: string, asOfSeq: number | SQL): SQL => {
  const row = sql.raw(alias);
  return sql`${row}.seq <= ${asOfSeq} and (${row}.until_seq is null or ${row}.until_seq > ${asOfSeq})`;
};

export const SLACK_CHANNEL_REPLY = "judge-slack-channel-reply";

export const nativeReply = (alias: string): SQL => {
  const edge = sql.raw(alias);
  return sql`${edge}.basis not in ('addressed', 'resumed', ${SLACK_CHANNEL_REPLY})`;
};

export const channelReplyEdit = (post: SQL, asOfSeq: number): SQL =>
  sql`select 1 from ledger.events edit
    where edit.org_id = ${post}.org_id and edit.subject = ${post}.subject
      and edit.key_scope = ${post}.key_scope and edit.type = 'slack.message.edited'
      and edit.occurred_at >= ${post}.occurred_at and edit.seq <= ${asOfSeq}`;

const uneditedChannelReply = (edge: SQL, asOfSeq: number) =>
  sql`(${edge}.basis <> ${SLACK_CHANNEL_REPLY} or not exists (
    select 1 from ledger.events post
    where post.org_id = ${edge}.org_id and post.id = ${edge}.from_ref
      and exists (${channelReplyEdit(sql`post`, asOfSeq)})
  ))`;

const rejectedPair = (edge: SQL, from: string, to: string, asOfSeq: number) =>
  sql`exists (
    select 1 from ledger.edges rejected
    where rejected.org_id = ${edge}.org_id and rejected.from_ref = ${edge}.${sql.raw(from)} and rejected.to_ref = ${edge}.${sql.raw(to)}
      and rejected.tier = 'rejected' and ${liveAt("rejected", asOfSeq)}
  )`;

export const effectiveEdge = (alias: string, asOfSeq: number): SQL => {
  const edge = sql.raw(alias);
  return sql`${edge}.tier <> 'rejected' and (${edge}.tier = 'confirmed' or (
    not ${rejectedPair(edge, "from_ref", "to_ref", asOfSeq)} and not ${rejectedPair(edge, "to_ref", "from_ref", asOfSeq)}
    and ${uneditedChannelReply(edge, asOfSeq)}
  ))`;
};

export const appliedIdentity = (asOfSeq: number): SQL =>
  sql`i.applied and ${liveAt("i", asOfSeq)}`;

const sharedWith = (viewer: string | null) =>
  viewer === null
    ? sql``
    : sql` and (s.private_to is null or s.private_to = ${viewer})`;

const scopeOpenTo = (viewer: string | null) =>
  viewer === null
    ? sql``
    : sql` and not exists (
  select 1 from ledger.restricted_scopes r
  where r.org_id = e.org_id and r.key_scope = e.key_scope and not (${viewer} = any(r.viewers))
)`;

const sourceVisible = (viewer: string | null) => sql`exists (
  select 1 from ledger.sources s
  where s.org_id = e.org_id and s.id = e.source_id and s.enabled${sharedWith(viewer)}
)${scopeOpenTo(viewer)}`;

const matchingVersions = (condition: SQL) => sql`
  select 1 from ledger.current_versions v
  where v.org_id = e.org_id and v.logical_id = e.logical_id and v.event_id = e.id
    and ${condition}
`;

const receivedBefore = sql`e.received_at <= x.erased_at`;

const notErased = sql`not exists (
  select 1 from ledger.erasures x
  where x.org_id = e.org_id and x.source_id = e.source_id and ${erasureCovers(
    { logicalId: sql`e.logical_id`, keyScope: sql`e.key_scope` },
    { source: receivedBefore, channel: receivedBefore }
  )}
)`;

const currentAt = (asOfSeq: number | SQL) =>
  sql`exists (${matchingVersions(liveAt("v", asOfSeq))})`;

export const currentUnerasedEvent = sql`exists (${matchingVersions(sql`v.until_seq is null`)} offset 0) and ${notErased}`;

export const holds = (condition: SQL): SQL =>
  sql`(select 1 where ${condition}) is not null`;

const visibility = (wrap: (condition: SQL) => SQL) => {
  const visible = ({ orgId, viewer }: Audience, asOfSeq: number | SQL): SQL =>
    sql`e.org_id = ${orgId} and e.seq <= ${asOfSeq} and ${wrap(sourceVisible(viewer))} and ${wrap(currentAt(asOfSeq))} and ${wrap(notErased)}`;

  const visibleEvent = (audience: Audience, asOfSeq: number, ref: SQL) =>
    wrap(
      sql`exists (select 1 from ledger.events e where e.org_id = ${audience.orgId} and e.id = ${ref} and ${visible(audience, asOfSeq)})`
    );

  const visibleSubject = (audience: Audience, asOfSeq: number, ref: SQL) =>
    wrap(
      sql`exists (select 1 from ledger.events e where e.org_id = ${audience.orgId} and e.subject = ${ref} and ${visible(audience, asOfSeq)})`
    );

  const visibleAnchor = (
    audience: Audience,
    asOfSeq: number,
    anchor: SQL
  ): SQL =>
    sql`case when ${visibleSubject(audience, asOfSeq, anchor)} then ${anchor} end`;

  const visibleRef = (audience: Audience, asOfSeq: number, ref: SQL) =>
    sql`(case when ${ref} like 'evt\\_%' then ${visibleEvent(audience, asOfSeq, ref)} when ${ref} like 'gmail:%' then ${visibleSubject(audience, asOfSeq, ref)} else true end)`;

  const visibleEntityEndpoint = (
    audience: Audience,
    asOfSeq: number,
    ref: SQL
  ) =>
    sql`(case when ${ref} like 'evt\\_%' then ${visibleEvent(audience, asOfSeq, ref)} else ${visibleSubject(audience, asOfSeq, ref)} end)`;

  return {
    visible,
    visibleEvent,
    visibleSubject,
    visibleAnchor,
    visibleRef,
    visibleEntityEndpoint,
  };
};

export const { visible, visibleSubject, visibleRef } = visibility(
  (condition) => condition
);

export const probe = visibility(holds);
