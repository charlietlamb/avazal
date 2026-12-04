import { Effect, Either } from "effect";
import type { CallRecord } from "./cascade";
import type { Clusters } from "./clusters";
import type { ActorHint, Member } from "./identity";
import { LinkJudge } from "./judge";
import type { OrgState } from "./observe";
import { identityPack } from "./prompts";

export interface IdentityCase {
  readonly hint: ActorHint;
  readonly members: readonly Member[];
  readonly orgId: string;
  readonly shared: readonly number[];
}

export interface IdentityDecision {
  readonly actor: string;
  readonly chosen: boolean;
  readonly failed: boolean;
  readonly orgId: string;
  readonly p: number;
  readonly personId: string;
}

const normal = (value: string) => value.trim().toLowerCase();

const nameSeparators = /[._-]+/gu;

const emailName = (email: string) =>
  normal(email.split("@")[0] ?? "").replaceAll(nameSeparators, " ");

const namespaceOf = (actor: string) => {
  const [source, kind, scope] = actor.split(":");
  if (source === "git") {
    return undefined;
  }
  return source === "slack" ? `${source}:${kind}:${scope}` : `${source}:${kind}`;
};

const holdsAccountIn = (member: Member, actor: string) => {
  const namespace = namespaceOf(actor);
  return (
    namespace !== undefined &&
    member.actorKeys.some(
      (key) => key !== actor && namespaceOf(key) === namespace
    )
  );
};

const evidenceRank = (entry: {
  readonly emailed: boolean;
  readonly named: boolean;
  readonly shared: number;
}) => Number(entry.emailed) * 1000 + Number(entry.named) * 100 + entry.shared;

const rootsByPerson = (state: OrgState, clusters: Clusters) => {
  const roots = new Map<string, Set<string>>();
  for (const info of state.index.subjects.values()) {
    const root = clusters.find(info.subject);
    for (const person of info.people) {
      const set = roots.get(person) ?? new Set<string>();
      set.add(root);
      roots.set(person, set);
    }
  }
  return roots;
};

const overlap = (
  a: ReadonlySet<string> | undefined,
  b: ReadonlySet<string> | undefined
) => (a && b ? [...a].filter((value) => b.has(value)).length : 0);

export const identityCases = (
  orgId: string,
  state: OrgState,
  clusters: Clusters
) => {
  const { directory } = state;
  const roots = rootsByPerson(state, clusters);
  const cases: IdentityCase[] = [];
  for (const hint of directory.hints.values()) {
    if (directory.person(hint.actor) || hint.actor.includes(":bot:")) {
      continue;
    }
    const names = new Set([
      ...[...hint.names].map(normal),
      ...[...hint.claimedEmails, ...hint.verifiedEmails].map(emailName),
    ]);
    const scored = [...directory.members.values()]
      .filter((member) => !holdsAccountIn(member, hint.actor))
      .map((member) => ({
        member,
        shared: overlap(roots.get(hint.actor), roots.get(member.personId)),
        named: names.has(normal(member.displayName)),
        emailed: member.verifiedEmails.some((email) =>
          hint.claimedEmails.has(normal(email))
        ),
      }))
      .filter(({ shared, named, emailed }) => named || emailed || shared >= 2)
      .sort((a, b) => evidenceRank(b) - evidenceRank(a))
      .slice(0, 4);
    if (scored.length > 0) {
      cases.push({
        orgId,
        hint,
        members: scored.map(({ member }) => member),
        shared: scored.map(({ shared }) => shared),
      });
    }
  }
  return cases;
};

export const judgeIdentities = (
  cases: readonly IdentityCase[],
  suggestAbove: number,
  concurrency: number
) =>
  Effect.gen(function* () {
    const judge = yield* LinkJudge;
    const calls: CallRecord[] = [];
    const decisions = yield* Effect.forEach(
      cases,
      (item) => {
        const packed = identityPack(item.hint, item.members, item.shared);
        return judge.decide(packed.state, packed.questions).pipe(
          Effect.either,
          Effect.map((result): IdentityDecision[] => {
            const base = {
              purpose: "identity" as const,
              orgId: item.orgId,
              groups: 1,
              questions: packed.questions.length,
            };
            if (Either.isLeft(result)) {
              calls.push({
                ...base,
                model: judge.model,
                inputTokens: 0,
                outputTokens: 0,
                costUsd: 0,
                ms: 0,
                failure: result.left.reason,
              });
              return item.members.map((member) => ({
                orgId: item.orgId,
                actor: item.hint.actor,
                personId: member.personId,
                p: 0,
                chosen: false,
                failed: true,
              }));
            }
            const { answers, usage, costUsd, ms, model } = result.right;
            calls.push({
              ...base,
              model,
              ...usage,
              costUsd,
              ms,
              failure: undefined,
            });
            const ps = item.members.map(
              (_, i) => answers[`candidate_${i + 1}`] ?? 0
            );
            const best = ps.indexOf(Math.max(...ps));
            const runnerUp = Math.max(0, ...ps.filter((_, i) => i !== best));
            return item.members.map((member, i) => ({
              orgId: item.orgId,
              actor: item.hint.actor,
              personId: member.personId,
              p: ps[i] ?? 0,
              chosen:
                i === best &&
                (ps[i] ?? 0) >= suggestAbove &&
                runnerUp < suggestAbove,
              failed: false,
            }));
          })
        );
      },
      { concurrency }
    );
    return { decisions: decisions.flat(), calls };
  });
