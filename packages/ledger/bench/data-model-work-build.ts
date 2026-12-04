const workId = (org: string, subject: string) =>
  `'wrk_' || left(md5(${org} || ${subject}), 26)`;

const anchors = `
  CREATE TABLE ledger_dm.anchors AS
  SELECT org_id, subject COLLATE "C" AS subject, min(occurred_at) AS opened_at,
    max(occurred_at) AS last_at, min(seq) AS seq,
    bool_or(type = 'github.pull_request.merged') AS merged, bool_or(type LIKE 'linear.%') AS ticket
  FROM ledger.events
  WHERE type IN ('github.pull_request.opened', 'github.pull_request.merged',
    'linear.issue.created', 'linear.issue.updated')
  GROUP BY org_id, subject
`;

const subjectEdges = `
  CREATE TABLE ledger_dm.subject_edges AS
  SELECT ed.org_id, ed.key, ed.rel_class, ed.seq,
    coalesce(f.subject COLLATE "C", ed.from_ref) AS a, coalesce(t.subject COLLATE "C", ed.to_ref) AS b
  FROM ledger_dm.edges ed
  LEFT JOIN ledger.events f ON f.id = ed.from_ref
  LEFT JOIN ledger.events t ON t.id = ed.to_ref
  WHERE ed.bridge
`;

const prTicket = `
  CREATE TABLE ledger_dm.pr_ticket AS
  SELECT DISTINCT ON (p.org_id, p.subject) p.org_id, p.subject AS pr, t.subject AS ticket
  FROM ledger_dm.subject_edges se
  JOIN ledger_dm.anchors p ON p.org_id = se.org_id AND p.subject = se.a AND NOT p.ticket
  JOIN ledger_dm.anchors t ON t.org_id = se.org_id AND t.subject = se.b AND t.ticket
  WHERE se.rel_class = 'cluster'
  ORDER BY p.org_id, p.subject, t.opened_at
`;

const workItems = `
  INSERT INTO ledger_dm.work_items
  SELECT a.org_id, ${workId("a.org_id", "a.subject")},
    CASE WHEN pt.ticket IS NOT NULL THEN 'merged' WHEN a.merged THEN 'closed' ELSE 'open' END,
    a.subject, CASE WHEN pt.ticket IS NOT NULL THEN ${workId("a.org_id", "pt.ticket")} END,
    a.opened_at, a.last_at, a.seq
  FROM ledger_dm.anchors a
  LEFT JOIN ledger_dm.pr_ticket pt ON pt.org_id = a.org_id AND pt.pr = a.subject
`;

const closeTickets = `
  UPDATE ledger_dm.work_items w SET state = 'closed', last_at = greatest(w.last_at, p.last_at)
  FROM ledger_dm.pr_ticket pt
  JOIN ledger_dm.anchors p ON p.org_id = pt.org_id AND p.subject = pt.pr AND p.merged
  WHERE w.org_id = pt.org_id AND w.id = ${workId("pt.org_id", "pt.ticket")}
`;

const anchorMembers = `
  INSERT INTO ledger_dm.work_members
  SELECT a.org_id, a.subject, coalesce(${workId("a.org_id", "pt.ticket")}, ${workId("a.org_id", "a.subject")}),
    'part_of', NULL, a.seq
  FROM ledger_dm.anchors a
  LEFT JOIN ledger_dm.pr_ticket pt ON pt.org_id = a.org_id AND pt.pr = a.subject
`;

const hop = (kind: "part_of" | "touches") => `
  INSERT INTO ledger_dm.work_members
  SELECT DISTINCT ON (org_id, other) org_id, other, work_id, '${kind}', key, seq
  FROM (
    SELECT se.org_id, se.a AS other, m.work_id, se.key, se.seq, se.rel_class
    FROM ledger_dm.subject_edges se
    JOIN ledger_dm.work_members m ON m.org_id = se.org_id AND m.subject = se.b AND m.kind = 'part_of'
    UNION ALL
    SELECT se.org_id, se.b, m.work_id, se.key, se.seq, se.rel_class
    FROM ledger_dm.subject_edges se
    JOIN ledger_dm.work_members m ON m.org_id = se.org_id AND m.subject = se.a AND m.kind = 'part_of'
  ) linked
  WHERE rel_class = '${kind === "part_of" ? "cluster" : "shared"}'
  ORDER BY org_id, other, seq
  ON CONFLICT DO NOTHING
`;

export const workBuildStatements = [
  anchors,
  subjectEdges,
  prTicket,
  workItems,
  closeTickets,
  anchorMembers,
  hop("part_of"),
  hop("part_of"),
  hop("touches"),
  "DROP TABLE ledger_dm.anchors, ledger_dm.subject_edges, ledger_dm.pr_ticket",
  "VACUUM ANALYZE ledger_dm.edges",
  "VACUUM ANALYZE ledger_dm.link_log",
  "VACUUM ANALYZE ledger_dm.work_items",
  "VACUUM ANALYZE ledger_dm.work_members",
  "VACUUM ANALYZE ledger_dm.identities",
];
