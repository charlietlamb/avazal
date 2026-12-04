import { createHash } from "node:crypto";
import { isHuman, isLive, type LogRow } from "./revise";

const workId = (orgId: string, anchor: string) =>
  `wrk_${createHash("sha256").update(`${orgId}\n${anchor}`).digest("hex").slice(0, 20)}`;

const workRef = (id: string) => `work:${id}`;

interface Held {
  readonly human: boolean;
  readonly key: string;
  readonly seq: number;
  readonly work: string;
}

export interface PreviousWork {
  readonly heldBy: ReadonlyMap<string, Held>;
  readonly memberOf: (work: string) => string | undefined;
  readonly since: ReadonlyMap<string, number>;
}

export const previousWork = (
  orgId: string,
  view: ReadonlyMap<string, LogRow>
): PreviousWork => {
  const heldBy = new Map<string, Held>();
  const since = new Map<string, number>();
  const anyMember = new Map<string, string>();
  const mergedInto = new Map<string, string>();
  for (const row of view.values()) {
    const { assertion } = row;
    if (assertion.organizationId !== orgId || !isLive(row)) {
      continue;
    }
    if (assertion.rel === "merged_into") {
      mergedInto.set(assertion.from, assertion.to);
    }
    if (assertion.rel !== "part_of") {
      continue;
    }
    const current = heldBy.get(assertion.from);
    if (!current || row.seq > current.seq) {
      heldBy.set(assertion.from, {
        work: assertion.to,
        seq: row.seq,
        key: row.key,
        human: isHuman(row),
      });
    }
    since.set(
      assertion.to,
      Math.min(since.get(assertion.to) ?? row.seq, row.seq)
    );
    anyMember.set(assertion.to, assertion.from);
  }
  const resolve = (work: string) => {
    let at = work;
    for (let hops = 0; hops < 16 && mergedInto.has(at); hops++) {
      at = mergedInto.get(at) ?? at;
    }
    return at;
  };
  return {
    heldBy,
    since,
    memberOf: (work) => anyMember.get(resolve(work)) ?? anyMember.get(work),
  };
};

export interface Claimant {
  readonly anchor: string;
  readonly members: readonly string[];
}

export const assignIds = (
  orgId: string,
  claimants: readonly Claimant[],
  previous: PreviousWork,
  salt: number
) => {
  const claims = claimants.flatMap((claimant, index) => {
    const counts = new Map<string, number>();
    for (const subject of claimant.members) {
      const held = previous.heldBy.get(subject)?.work;
      if (held) {
        counts.set(held, (counts.get(held) ?? 0) + 1);
      }
    }
    return [...counts].map(([work, count]) => ({ index, work, count }));
  });
  claims.sort(
    (a, b) =>
      (previous.since.get(a.work) ?? 0) - (previous.since.get(b.work) ?? 0) ||
      b.count - a.count
  );
  const ids = new Map<number, string>();
  const taken = new Set<string>();
  for (const claim of claims) {
    if (!(ids.has(claim.index) || taken.has(claim.work))) {
      ids.set(claim.index, claim.work);
      taken.add(claim.work);
    }
  }
  claimants.forEach((claimant, index) => {
    if (ids.has(index)) {
      return;
    }
    const fresh = workRef(workId(orgId, claimant.anchor));
    const id = taken.has(fresh)
      ? workRef(workId(orgId, `${claimant.anchor}\n${salt}`))
      : fresh;
    ids.set(index, id);
    taken.add(id);
  });
  const merged = claims
    .filter((claim) => ids.get(claim.index) !== claim.work)
    .filter((claim) => ![...ids.values()].includes(claim.work))
    .map((claim) => ({ from: claim.work, into: ids.get(claim.index) ?? "" }));
  return { ids, merged };
};
