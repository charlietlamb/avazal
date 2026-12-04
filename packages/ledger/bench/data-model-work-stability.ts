import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";

type Item =
  | { readonly kind: "anchor"; readonly seq: number; readonly subject: string }
  | {
      readonly kind: "link";
      readonly seq: number;
      readonly pr: string;
      readonly ticket: string;
    };

const workId = (org: string, subject: string) =>
  `wrk_${new Bun.CryptoHasher("md5")
    .update(org + subject)
    .digest("hex")
    .slice(0, 26)}`;

const persisted = (items: readonly Item[], batch: number) => {
  const rootOf = new Map<string, string>();
  const firstSeq = new Map<string, number>();
  const members = new Map<string, string[]>();
  const joined = new Set<string>();
  const pending: Extract<Item, { kind: "link" }>[] = [];
  const union = (pr: string, ticket: string) => {
    const a = rootOf.get(pr);
    const b = rootOf.get(ticket);
    if (!(a && b) || a === b) {
      return;
    }
    const [survivor, merged] =
      (firstSeq.get(a) ?? 0) <= (firstSeq.get(b) ?? 0) ? [a, b] : [b, a];
    for (const subject of members.get(merged) ?? []) {
      rootOf.set(subject, survivor);
      members.get(survivor)?.push(subject);
    }
    members.delete(merged);
    joined.add(pr);
  };
  for (let start = 0; start < items.length; start += batch) {
    for (const item of items.slice(start, start + batch)) {
      if (item.kind === "anchor") {
        rootOf.set(item.subject, item.subject);
        firstSeq.set(item.subject, item.seq);
        members.set(item.subject, [item.subject]);
      } else if (!joined.has(item.pr)) {
        pending.push(item);
      }
    }
    for (const link of pending.splice(0)) {
      if (joined.has(link.pr)) {
        continue;
      }
      if (rootOf.has(link.pr) && rootOf.has(link.ticket)) {
        union(link.pr, link.ticket);
      } else {
        pending.push(link);
      }
    }
  }
  return rootOf;
};

const windowRoots = (window: readonly Item[]) => {
  const parent = new Map<string, string>();
  const seen = new Map<string, number>();
  const find = (s: string): string => {
    const p = parent.get(s) ?? s;
    return p === s ? s : find(p);
  };
  const touch = (subject: string, seq: number) => {
    if (!seen.has(subject)) {
      seen.set(subject, seq);
      parent.set(subject, subject);
    }
  };
  for (const item of window) {
    if (item.kind === "anchor") {
      touch(item.subject, item.seq);
      continue;
    }
    touch(item.pr, item.seq);
    touch(item.ticket, item.seq);
    const [a, b] = [find(item.pr), find(item.ticket)];
    if (a !== b) {
      const keep = (seen.get(a) ?? 0) <= (seen.get(b) ?? 0) ? a : b;
      parent.set(keep === a ? b : a, keep);
    }
  }
  return [...seen.keys()].map((subject) => [subject, find(subject)] as const);
};

const windowed = (items: readonly Item[], batch: number) => {
  const assigned = new Map<string, string>();
  for (let start = 0; start < items.length; start += batch) {
    for (const [subject, root] of windowRoots(
      items.slice(start, start + batch)
    )) {
      assigned.set(subject, root);
    }
  }
  return assigned;
};

const scoped = (org: string, subject: string) => `${org}|${subject}`;

const ids = (roots: Map<string, string>) =>
  new Map(
    [...roots].map(([subject, root]) => {
      const at = root.indexOf("|");
      return [subject, workId(root.slice(0, at), root.slice(at + 1))];
    })
  );

const sorted = (items: Item[]) =>
  items.sort((a, b) => a.seq - b.seq || (a.kind === "anchor" ? -1 : 1));

const compare = (items: readonly Item[], rebuilt?: Map<string, string>) => {
  const reference = ids(persisted(items, items.length));
  const drift = (other: Map<string, string>) => {
    let changed = 0;
    for (const [subject, id] of reference) {
      if (other.get(subject) !== id) {
        changed += 1;
      }
    }
    return { changed, share: Number((changed / reference.size).toFixed(4)) };
  };
  return {
    subjects: reference.size,
    links: items.filter((item) => item.kind === "link").length,
    persistedBatch500: drift(ids(persisted(items, 500))),
    persistedBatch5000: drift(ids(persisted(items, 5000))),
    setBasedRebuild: rebuilt ? drift(rebuilt) : null,
    contextWindow500: drift(ids(windowed(items, 500))),
    contextWindow5000: drift(ids(windowed(items, 5000))),
  };
};

const longRunning = (tickets: number) =>
  sorted(
    Array.from({ length: tickets }, (_, t): Item[] => {
      const ticket = scoped("org_synthetic", `linear:SYN-${t}`);
      return [
        { kind: "anchor", seq: t * 10, subject: ticket },
        ...[1, 2, 3].flatMap((k): Item[] => {
          const pr = scoped("org_synthetic", `github:pr:syn#${t}-${k}`);
          const lag = ((t * 7919 + k * 104_729) % 2000) * 10;
          return [
            { kind: "anchor", seq: t * 10 + k, subject: pr },
            { kind: "link", seq: t * 10 + k + lag + 5, pr, ticket },
          ];
        }),
      ];
    }).flat()
  );

export const workStability = (sql: PgClient.PgClient) =>
  Effect.gen(function* () {
    const anchors = yield* sql<{ org: string; subject: string; seq: string }>`
      SELECT org_id AS org, subject, seq::text FROM ledger_dm.anchors`;
    const links = yield* sql<{
      org: string;
      pr: string;
      ticket: string;
      seq: string;
    }>`
      SELECT DISTINCT ON (ed.org_id, p.subject, t.subject) ed.org_id AS org, p.subject AS pr,
        t.subject AS ticket, ed.seq::text
      FROM ledger_dm.edges ed
      JOIN ledger.events f ON f.id = ed.from_ref
      JOIN ledger_dm.anchors p ON p.org_id = ed.org_id AND p.subject = f.subject COLLATE "C" AND NOT p.ticket
      JOIN ledger_dm.anchors t ON t.org_id = ed.org_id AND t.ticket AND t.subject = coalesce(
        (SELECT e.subject COLLATE "C" FROM ledger.events e WHERE e.id = ed.to_ref), ed.to_ref)
      WHERE ed.bridge AND ed.until_seq IS NULL AND ed.rel_class = 'cluster'
      ORDER BY ed.org_id, p.subject, t.subject, ed.seq`;
    const rebuilt = yield* sql<{ org: string; subject: string; work: string }>`
      SELECT m.org_id AS org, m.subject, m.work_id AS work FROM ledger_dm.work_members m
      JOIN ledger_dm.anchors a ON a.org_id = m.org_id AND a.subject = m.subject
      WHERE m.kind = 'part_of' AND m.until_seq IS NULL`;
    const items = sorted([
      ...anchors.map(
        (a): Item => ({
          kind: "anchor",
          seq: Number(a.seq),
          subject: scoped(a.org, a.subject),
        })
      ),
      ...links.map(
        (l): Item => ({
          kind: "link",
          seq: Number(l.seq),
          pr: scoped(l.org, l.pr),
          ticket: scoped(l.org, l.ticket),
        })
      ),
    ]);
    return {
      fixture: compare(
        items,
        new Map(rebuilt.map((row) => [scoped(row.org, row.subject), row.work]))
      ),
      longRunning: compare(longRunning(5000)),
    };
  });
