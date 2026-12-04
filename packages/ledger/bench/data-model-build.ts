import { bridge, linkKey, relClass } from "./data-model-schema";

const judge = "linker@1/judge:jev-1.13.0";
const previousJudge = "linker@1/judge:jev-1.12.0";

const envelopeEdges = `
  WITH refs AS (
    SELECT r.org_id, r.event_id, r.target, e.seq,
      CASE WHEN r.basis = 'derived' THEN 'mentions' ELSE r.rel END AS rel,
      CASE r.basis WHEN 'derived' THEN 'extracted' ELSE r.basis END AS tier
    FROM ledger.refs r JOIN ledger.events e ON e.id = r.event_id
  ), classed AS (SELECT refs.*, ${relClass("rel")} AS rel_class FROM refs)
  INSERT INTO ledger_dm.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, bridge, seq)
  SELECT org_id, ${linkKey("event_id", "target", "rel")}, event_id, target, rel, rel_class,
    tier, 1, ${bridge("rel_class", "tier")}, seq
  FROM classed ON CONFLICT DO NOTHING
`;

const inferredLinks = (version: string, share: number) => `
  WITH prs AS (
    SELECT org_id, subject, row_number() OVER (PARTITION BY org_id ORDER BY subject) - 1 AS n,
      count(*) OVER (PARTITION BY org_id) AS total
    FROM (SELECT DISTINCT org_id, subject FROM ledger.events
      WHERE type = 'github.pull_request.opened') opened
  ), picked AS (
    SELECT e.org_id, e.subject, abs(hashtext(e.id)) AS h FROM ledger.events e
    WHERE e.type LIKE 'slack.%' AND abs(hashtext(e.id)) % 1000 < ${share}
  )
  INSERT INTO ledger_dm.link_log
    (org_id, key, op, from_ref, to_ref, rel, tier, confidence, method, linker_version, evidence)
  SELECT picked.org_id, ${linkKey("picked.subject", "prs.subject", "'discusses'")}, 'assert',
    picked.subject, prs.subject, 'discusses', 'inferred', 0.3 + (h % 70) / 100.0, 'judge', '${version}',
    jsonb_build_array(jsonb_build_object('judge', jsonb_build_object('model', '${version}', 'answer', 0.3 + (h % 70) / 100.0)))
  FROM picked JOIN prs ON prs.org_id = picked.org_id AND prs.n = picked.h % prs.total
  ORDER BY picked.org_id, picked.subject
  ON CONFLICT DO NOTHING
`;

const humanDecisions = `
  INSERT INTO ledger_dm.link_log
    (org_id, key, op, from_ref, to_ref, rel, tier, confidence, method, linker_version, decided_by)
  SELECT org_id, key, 'assert', from_ref, to_ref, rel,
    CASE WHEN abs(hashtext(from_ref)) % 3 = 0 THEN 'rejected' ELSE 'confirmed' END,
    CASE WHEN abs(hashtext(from_ref)) % 3 = 0 THEN 0 ELSE 1 END,
    'human', 'human', 'per_fixture_reviewer'
  FROM ledger_dm.link_log
  WHERE linker_version = '${judge}' AND abs(hashtext(from_ref || to_ref)) % 100 < 2
`;

const projectLog = `
  INSERT INTO ledger_dm.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, bridge,
    version, evidence_hash, seq)
  SELECT DISTINCT ON (org_id, key) org_id, key, from_ref, to_ref, rel, ${relClass("rel")}, tier,
    confidence, ${bridge(relClass("rel"), "tier")}, linker_version, evidence_hash, seq
  FROM ledger_dm.link_log
  ORDER BY org_id, key, (decided_by IS NOT NULL) DESC, seq DESC
  ON CONFLICT DO NOTHING
`;

const identityLog = `
  INSERT INTO ledger_dm.identity_log (org_id, actor, person_id, op, tier, confidence, method, linker_version)
  SELECT org_id, actor, person_id, 'assert', 'verified', 1, 'account', 'identity@1'
  FROM ledger.identities
  UNION ALL
  SELECT i.org_id, i.actor, other.id, 'assert', 'inferred', 0.55, 'judge', 'identity@1/judge:jev-1.13.0'
  FROM ledger.identities i
  JOIN ledger.people p ON p.org_id = i.org_id AND p.id = i.person_id
  JOIN ledger.people other ON other.org_id = p.org_id AND other.name = p.name AND other.id <> p.id
  UNION ALL
  SELECT p.org_id, 'github:user:unlinked-' || p.id || '-' || g, p.id, 'assert', 'inferred',
    0.4 + g * 0.15, 'judge', 'identity@1/judge:jev-1.13.0'
  FROM ledger.people p CROSS JOIN generate_series(1, 3) g
`;

const projectIdentities = `
  INSERT INTO ledger_dm.identities
  SELECT DISTINCT ON (org_id, actor, person_id) org_id, actor, person_id, tier, confidence,
    tier IN ('verified', 'confirmed'), seq
  FROM ledger_dm.identity_log
  ORDER BY org_id, actor, person_id, (decided_by IS NOT NULL) DESC, seq DESC
`;

export const buildStatements = [
  envelopeEdges,
  inferredLinks(previousJudge, 15),
  inferredLinks(judge, 75),
  humanDecisions,
  projectLog,
  identityLog,
  projectIdentities,
];

export const buildCounts = `
  SELECT
    (SELECT count(*)::int FROM ledger_dm.edges) AS edges,
    (SELECT count(*)::int FROM ledger_dm.edges WHERE tier = 'inferred') AS inferred,
    (SELECT count(*)::int FROM ledger_dm.edges WHERE tier IN ('confirmed', 'rejected')) AS decided,
    (SELECT count(*)::int FROM ledger_dm.edges WHERE bridge) AS bridges,
    (SELECT count(*)::int FROM ledger_dm.link_log) AS "linkLog",
    (SELECT count(*)::int FROM ledger_dm.identities) AS identities,
    (SELECT count(*)::int FROM ledger_dm.identities WHERE applied) AS "appliedIdentities",
    (SELECT count(*)::int FROM ledger_dm.work_items) AS "workItems",
    (SELECT count(*)::int FROM ledger_dm.work_items WHERE state = 'merged') AS "mergedWorkItems",
    (SELECT count(*)::int FROM ledger_dm.work_members) AS "workMembers",
    pg_total_relation_size('ledger_dm.edges')::float8 AS "edgeBytes",
    pg_total_relation_size('ledger.refs')::float8 AS "refBytes",
    pg_total_relation_size('ledger_dm.link_log')::float8 AS "linkLogBytes",
    pg_total_relation_size('ledger_dm.work_members')::float8 AS "workMemberBytes"
`;
