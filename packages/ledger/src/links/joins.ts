import type { LinkMethod, LinkRel } from "./link";
import type { LinkInput } from "./link-input";
import type { Pending } from "./pending";
import { emptyFindings, type Findings, merge } from "./proposal";

export const str = (value: unknown) =>
  typeof value === "string" && value.length > 0 ? value : undefined;

const githubRepo = /^github:([^/]+\/[^/]+)\//u;

export const repoOf = (subject: string) => githubRepo.exec(subject)?.[1];

export interface Join {
  readonly field: string;
  readonly method: LinkMethod;
  readonly rel: LinkRel;
}

export const proposal = (
  input: LinkInput,
  to: string,
  join: Join
): Findings => {
  const found = emptyFindings();
  if (to !== input.subject) {
    found.proposals.push({
      from: input.id,
      fromSubject: input.subject,
      to,
      rel: join.rel,
      method: join.method,
      evidence: { eventId: input.id, field: join.field },
    });
  }
  return found;
};

export const mergeAll = (parts: readonly Findings[]) =>
  parts.reduce((found, part) => merge(found, part), emptyFindings());

export const viaKey = (
  pending: Pending,
  key: string,
  owners: readonly string[],
  emit: (target: string) => Findings
) => {
  if (owners.length > 0) {
    return mergeAll(owners.map(emit));
  }
  pending.wait(key, emit);
  return emptyFindings();
};
