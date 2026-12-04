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
  WHERE ed.bridge AND ed.until_seq IS NULL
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

const survivors = `
  CREATE TABLE ledger_dm.survivors AS
  WITH components AS (
    SELECT org_id, ticket, pr AS subject FROM ledger_dm.pr_ticket
    UNION SELECT org_id, ticket, ticket FROM ledger_dm.pr_ticket
  ), ranked AS (
    SELECT c.org_id, c.ticket, c.subject,
      first_value(c.subject) OVER (PARTITION BY c.org_id, c.ticket ORDER BY a.seq, c.subject) AS survivor
    FROM components c JOIN ledger_dm.anchors a ON a.org_id = c.org_id AND a.subject = c.subject
  )
  SELECT org_id, subject, survivor FROM ranked
`;

const workItems = `
  INSERT INTO ledger_dm.work_items
  SELECT a.org_id, ${workId("a.org_id", "a.subject")},
    CASE WHEN s.survivor <> a.subject THEN 'merged' WHEN a.merged THEN 'closed' ELSE 'open' END,
    a.subject, CASE WHEN s.survivor <> a.subject THEN ${workId("a.org_id", "s.survivor")} END,
    a.opened_at, a.last_at, a.seq
  FROM ledger_dm.anchors a
  LEFT JOIN ledger_dm.survivors s ON s.org_id = a.org_id AND s.subject = a.subject
`;

const closeTickets = `
  UPDATE ledger_dm.work_items w SET state = 'closed', last_at = greatest(w.last_at, p.last_at)
  FROM ledger_dm.survivors s
  JOIN ledger_dm.anchors p ON p.org_id = s.org_id AND p.subject = s.subject AND p.merged
  WHERE w.org_id = s.org_id AND w.id = ${workId("s.org_id", "s.survivor")}
`;

const anchorMembers = `
  INSERT INTO ledger_dm.work_members
  SELECT a.org_id, a.subject, ${workId("a.org_id", "coalesce(s.survivor, a.subject)")},
    'part_of', NULL, a.seq
  FROM ledger_dm.anchors a
  LEFT JOIN ledger_dm.survivors s ON s.org_id = a.org_id AND s.subject = a.subject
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
  survivors,
  workItems,
  closeTickets,
  anchorMembers,
  hop("part_of"),
  hop("part_of"),
  hop("touches"),
  "DROP TABLE ledger_dm.subject_edges, ledger_dm.pr_ticket, ledger_dm.survivors",
  "VACUUM ANALYZE ledger_dm.edges",
  "VACUUM ANALYZE ledger_dm.link_log",
  "VACUUM ANALYZE ledger_dm.work_items",
  "VACUUM ANALYZE ledger_dm.work_members",
  "VACUUM ANALYZE ledger_dm.identities",
];
