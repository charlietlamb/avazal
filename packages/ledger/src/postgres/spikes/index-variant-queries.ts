const events = "pg_temp.ledger_spike_events";
const jsonEvents = "pg_temp.ledger_spike_json_events";
const refs = "pg_temp.ledger_spike_refs";
const pageOrder = "ORDER BY occurred_at DESC, id DESC LIMIT 26";
const refIndex = `ON ${refs} (org_id, target, rel, basis, event_id)`;
const jsonIndex = `ON ${jsonEvents} USING gin ((body->'refs') jsonb_path_ops)`;
const timelineIndex = "(org_id, occurred_at DESC, id DESC)";
const githubPrefix = "type LIKE 'github.%'";
const document =
  "(coalesce(body->>'title', '') || ' ' || coalesce(body->>'text', ''))";
const fts = `to_tsvector('simple', ${document})`;
const whitespace = /\s+/u;

interface Samples {
  readonly basis: string;
  readonly org: string;
  readonly rel: string;
  readonly searchText: string;
  readonly since: string;
  readonly target: string;
  readonly until: string;
}

const likePattern = (term: string) =>
  `%${term.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;

export const indexVariantQueries = (sample: Samples) => {
  const { basis, org, rel, searchText, since, target, until } = sample;
  const timeline = `SELECT id, occurred_at, body FROM ${events}
    WHERE org_id = $1 AND occurred_at >= $2::timestamptz AND occurred_at <= $3::timestamptz`;
  const typeQuery = `${timeline} AND ${githubPrefix}`;
  const search = `SELECT id, occurred_at, body FROM ${events} WHERE org_id = $1`;
  const patterns = searchText.split(whitespace).map(likePattern);
  const trigrams = patterns.map(
    (_, index) => `${document} ILIKE $${index + 2}`
  );

  return [
    {
      name: "refs.normalized-btree",
      index: refIndex,
      relations: [events, refs],
      baseSql: `SELECT e.id FROM ${events} AS e WHERE e.org_id = $1 AND EXISTS (
        SELECT 1 FROM ${refs} AS r WHERE r.org_id = e.org_id AND r.event_id = e.id
          AND r.target = $2 AND r.rel = $3 AND r.basis = $4
      )`,
      params: [org, target, rel, basis],
      order: "",
    },
    {
      name: "refs.embedded-jsonb-gin",
      index: jsonIndex,
      relations: [jsonEvents],
      baseSql: `SELECT id FROM ${jsonEvents} WHERE org_id = $1 AND (body->'refs') @> $2::jsonb`,
      params: [org, JSON.stringify([{ to: target, rel, basis }])],
      order: "",
    },
    {
      name: "time.btree",
      index: `ON ${events} ${timelineIndex}`,
      relations: [events],
      baseSql: timeline,
      params: [org, since, until],
      order: pageOrder,
    },
    {
      name: "time.brin",
      index: `ON ${events} USING brin (occurred_at) WITH (pages_per_range = 32)`,
      relations: [events],
      baseSql: timeline,
      params: [org, since, until],
      order: pageOrder,
    },
    {
      name: "type.prefix-btree",
      index: `ON ${events} (org_id, type text_pattern_ops, occurred_at DESC, id DESC)`,
      relations: [events],
      baseSql: typeQuery,
      params: [org, since, until],
      order: pageOrder,
    },
    {
      name: "type.github-partial-btree",
      index: `ON ${events} ${timelineIndex} WHERE ${githubPrefix}`,
      relations: [events],
      baseSql: typeQuery,
      params: [org, since, until],
      order: pageOrder,
    },
    {
      name: "search.fts-gin",
      index: `ON ${events} USING gin (${fts})`,
      relations: [events],
      baseSql: `${search} AND ${fts} @@ plainto_tsquery('simple', $2)`,
      params: [org, searchText],
      order: pageOrder,
    },
    {
      name: "search.trigram-gin",
      index: `ON ${events} USING gin (${document} gin_trgm_ops)`,
      relations: [events],
      baseSql: `${search} AND ${trigrams.join(" AND ")}`,
      params: [org, ...patterns],
      order: pageOrder,
    },
  ];
};
