const visible = `EXISTS (SELECT 1 FROM ledger.sources s
  WHERE s.org_id = e.org_id AND s.id = e.source_id AND s.enabled)`;

const memberAsOf =
  "m.seq <= $5::bigint AND (m.until_seq IS NULL OR m.until_seq > $5::bigint)";

const concise = `jsonb_build_object('id', e.id, 'type', e.type, 'subject', e.subject,
  'occurredAt', e.occurred_at, 'title', e.body -> 'title')`;

export const workReadSql = `
  WITH root AS (
    SELECT coalesce(
      (SELECT e.subject COLLATE "C" FROM ledger.events e WHERE e.org_id = $1 AND e.id = $2),
      $2::text COLLATE "C") AS subject
  ), work AS MATERIALIZED (
    SELECT coalesce(w.merged_into, w.id) AS id, w.state
    FROM root
    JOIN ledger_dm.work_members m ON m.org_id = $1 AND m.subject = root.subject AND m.kind = 'part_of' AND m.until_seq IS NULL
    JOIN ledger_dm.work_items w ON w.org_id = $1 AND w.id = m.work_id
  ), members AS MATERIALIZED (
    SELECT m.subject, m.kind FROM ledger_dm.work_members m
    WHERE m.org_id = $1 AND m.work_id IN (SELECT id FROM work) AND m.until_seq IS NULL
  ), items AS MATERIALIZED (
    SELECT e.*, members.kind FROM members
    CROSS JOIN LATERAL (
      SELECT e.* FROM ledger.events e
      WHERE e.org_id = $1 AND e.subject = members.subject COLLATE "default" AND ${visible}
      ORDER BY e.occurred_at DESC, e.id DESC LIMIT 500
    ) e
    ORDER BY e.occurred_at DESC, e.id DESC LIMIT 500
  ), suggestions AS (
    SELECT ed.from_ref, ed.to_ref, ed.rel, ed.confidence FROM members
    CROSS JOIN LATERAL (
      SELECT ed.* FROM ledger_dm.edges ed
      WHERE ed.org_id = $1 AND ed.to_ref = members.subject AND ed.tier = 'inferred' AND ed.until_seq IS NULL
      ORDER BY ed.confidence DESC LIMIT 20
    ) ed
    ORDER BY ed.confidence DESC LIMIT 20
  )
  SELECT (SELECT id FROM work LIMIT 1) AS work, (SELECT count(*)::int FROM members) AS members,
    (SELECT count(*)::int FROM items) AS items,
    (SELECT jsonb_agg(${concise} || jsonb_build_object('kind', e.kind) ORDER BY e.occurred_at, e.id)
      FROM items e) AS events,
    (SELECT coalesce(jsonb_agg(s), '[]') FROM suggestions s) AS suggestions
`;

export const workTimelineSql = (paged: boolean) => `
  WITH touches AS MATERIALIZED (
    SELECT e.subject, e.occurred_at FROM ${identityAsOf("$1", "$5")} i
    CROSS JOIN LATERAL (
      SELECT e.subject, e.occurred_at FROM ledger.events e
      WHERE e.org_id = $1 AND e.actor = i.actor AND e.occurred_at >= $3 AND e.occurred_at < $4
        AND e.seq <= $5::bigint AND ${visible}
      OFFSET 0
    ) e
    WHERE i.person_id = $2 AND i.applied
  ), grouped AS MATERIALIZED (
    SELECT coalesce(m.work_id, t.subject COLLATE "C") AS group_id, m.work_id IS NOT NULL AS is_work,
      max(t.occurred_at) AS last_at, count(*)::int AS touches
    FROM touches t
    LEFT JOIN ledger_dm.work_members m
      ON m.org_id = $1 AND m.subject = t.subject COLLATE "C" AND m.kind = 'part_of' AND ${memberAsOf}
    GROUP BY 1, 2
  ), page AS MATERIALIZED (
    SELECT * FROM grouped
    ${paged ? `WHERE (last_at, group_id) < ($6::timestamptz, $7::text COLLATE "C")` : ""}
    ORDER BY last_at DESC, group_id DESC LIMIT 26
  )
  SELECT page.group_id AS "groupId", page.is_work AS "isWork", page.last_at AS "lastAt",
    page.touches, w.state, latest.event
  FROM page
  LEFT JOIN ledger_dm.work_items w ON w.org_id = $1 AND w.id = page.group_id
  CROSS JOIN LATERAL (
    SELECT ${concise} AS event
    FROM (
      SELECT page.group_id AS subject WHERE NOT page.is_work
      UNION ALL
      SELECT m.subject FROM ledger_dm.work_members m
      WHERE page.is_work AND m.org_id = $1 AND m.work_id = page.group_id AND ${memberAsOf}
    ) member
    CROSS JOIN LATERAL (
      SELECT e.* FROM ledger.events e
      WHERE e.org_id = $1 AND e.subject = member.subject COLLATE "default"
        AND e.occurred_at < $4 AND e.seq <= $5::bigint AND ${visible}
      ORDER BY e.occurred_at DESC, e.id DESC LIMIT 1
    ) e
    ORDER BY e.occurred_at DESC, e.id DESC LIMIT 1
  ) latest
  ORDER BY page.last_at DESC, page.group_id DESC
`;

export const identityAsOf = (org: string, asOf: string) => `(
  SELECT DISTINCT ON (actor) org_id, actor, person_id,
    op = 'assert' AND tier IN ('verified', 'confirmed') AS applied
  FROM ledger_dm.identity_log WHERE org_id = ${org} AND seq <= ${asOf}::bigint
  ORDER BY actor, (decided_by IS NOT NULL) DESC, tier = 'verified' DESC, seq DESC
)`;
