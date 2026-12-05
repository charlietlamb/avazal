import type {
  SnapshotCommit,
  SnapshotPullRequest,
} from "../avazal/snapshot-schema";
import type { RefModel } from "./refs";

export interface PushedCommit extends SnapshotCommit {
  readonly pushedAt: string;
  readonly ref: string;
}

export interface Membership {
  readonly commits: readonly PushedCommit[];
  readonly later: ReadonlySet<string>;
  readonly opening: readonly string[] | null;
}

type Pr = Pick<
  SnapshotPullRequest,
  | "baseRef"
  | "closedAt"
  | "commits"
  | "createdAt"
  | "headRef"
  | "mergedAt"
  | "number"
>;

const at = (iso: string) => Date.parse(iso);
const endOf = ({ mergedAt, closedAt }: Pr) =>
  at(mergedAt ?? closedAt ?? "9999-12-31T00:00:00Z");

export const memberships = (
  prs: readonly Pr[],
  openingBase: (pr: Pr) => string,
  model: RefModel
): ReadonlyMap<number, Membership> => {
  const byHead = Map.groupBy(
    prs.toSorted((a, b) => at(a.createdAt) - at(b.createdAt)),
    ({ headRef }) => headRef
  );
  const opening = new Map(
    prs.map((pr) => {
      const time = at(pr.createdAt);
      const head = model.tipAt(pr.headRef, time);
      const base = model.tipAt(openingBase(pr), time);
      return [
        pr.number,
        head && base ? model.between(head, base) : null,
      ] as const;
    })
  );
  const openingOwner = new Map<string, number>();
  for (const pr of prs.toSorted((a, b) => at(a.createdAt) - at(b.createdAt))) {
    for (const sha of opening.get(pr.number) ?? []) {
      if (!openingOwner.has(sha)) {
        openingOwner.set(sha, pr.number);
      }
    }
  }
  const ownerOf = (sha: string) => {
    const delivery = model.delivered.get(sha);
    const onHead = delivery
      ? byHead
          .get(delivery.ref)
          ?.find((pr) => at(delivery.at) <= endOf(pr))?.number
      : undefined;
    return onHead ?? openingOwner.get(sha);
  };
  const logins = new Map(
    prs.flatMap(({ commits }) =>
      commits.map(({ sha, authorLogin }) => [sha, authorLogin] as const)
    )
  );
  const owned = Map.groupBy(
    [...model.delivered.keys()].filter((sha) => ownerOf(sha) !== undefined),
    (sha) => ownerOf(sha) ?? 0
  );
  const pushed = (sha: string): PushedCommit => {
    const commit = model.commits.get(sha);
    const delivery = model.delivered.get(sha);
    return {
      sha,
      message: commit?.subject ?? "",
      authorName: commit?.authorName ?? "",
      authorLogin: logins.get(sha) ?? null,
      authoredDate: commit?.authoredDate ?? "",
      pushedAt: delivery?.at ?? "",
      ref: delivery?.ref ?? "",
    };
  };
  return new Map(
    prs.map((pr) => {
      const opened = at(pr.createdAt);
      const later = model
        .onRef(pr.headRef, opened, endOf(pr))
        .filter((sha) => {
          const time = at(model.delivered.get(sha)?.at ?? "");
          const bases = [openingBase(pr), pr.baseRef].map((ref) =>
            model.ancestors(model.tipAt(ref, time))
          );
          return (
            ownerOf(sha) === pr.number && !bases.some((set) => set.has(sha))
          );
        });
      return [
        pr.number,
        {
          commits: (owned.get(pr.number) ?? [])
            .map(pushed)
            .toSorted((a, b) => at(a.pushedAt) - at(b.pushedAt)),
          later: new Set(later),
          opening: opening.get(pr.number) ?? null,
        },
      ] as const;
    })
  );
};
