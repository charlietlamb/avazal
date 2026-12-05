import type { SnapshotPullRequest } from "../avazal/snapshot-schema";
import type { RefModel } from "./refs";

export interface PushedCommit {
  readonly authorName: string;
  readonly message: string;
  readonly pushedAt: string;
  readonly ref: string;
  readonly sha: string;
}

export interface Membership {
  readonly base: number | undefined;
  readonly commits: readonly PushedCommit[];
  readonly opening: readonly string[] | null;
}

export type MemberPr = Pick<
  SnapshotPullRequest,
  "closedAt" | "createdAt" | "headRef" | "mergedAt" | "number"
> & { readonly openingBase: string };

const at = (iso: string) => Date.parse(iso);
const endOf = ({ mergedAt, closedAt }: MemberPr) =>
  at(mergedAt ?? closedAt ?? "9999-12-31T00:00:00Z");

export const memberships = (
  prs: readonly MemberPr[],
  model: RefModel
): ReadonlyMap<number, Membership> => {
  const byHead = Map.groupBy(
    prs.toSorted((a, b) => at(a.createdAt) - at(b.createdAt)),
    ({ headRef }) => headRef
  );
  const holderOf = (ref: string, time: number) =>
    byHead.get(ref)?.find((pr) => time <= endOf(pr));
  const openOn = (ref: string, time: number) =>
    byHead
      .get(ref)
      ?.find((pr) => at(pr.createdAt) < time && time <= endOf(pr));
  const owned = Map.groupBy(
    [...model.delivered].flatMap(([sha, delivery]) => {
      const holder = holderOf(delivery.ref, at(delivery.at));
      return holder ? [{ sha, delivery, holder: holder.number }] : [];
    }),
    ({ holder }) => holder
  );
  const pushed = ({
    sha,
    delivery,
  }: {
    readonly sha: string;
    readonly delivery: { readonly at: string; readonly ref: string };
  }): PushedCommit => {
    const commit = model.commits.get(sha);
    return {
      sha,
      message: commit?.subject ?? "",
      authorName: commit?.authorName ?? "",
      pushedAt: delivery.at,
      ref: delivery.ref,
    };
  };
  return new Map(
    prs.map((pr) => {
      const opened = at(pr.createdAt);
      const head = model.tipAt(pr.headRef, opened);
      const base = model.tipAt(pr.openingBase, opened);
      return [
        pr.number,
        {
          base: openOn(pr.openingBase, opened)?.number,
          commits: (owned.get(pr.number) ?? [])
            .map(pushed)
            .toSorted(
              (a, b) =>
                at(a.pushedAt) - at(b.pushedAt) || a.sha.localeCompare(b.sha)
            ),
          opening: head && base ? model.between(head, base).toSorted() : null,
        },
      ] as const;
    })
  );
};
