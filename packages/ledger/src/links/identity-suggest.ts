import { Effect, Either } from "effect";
import { type CallRecord, failedCall } from "./cascade";
import type { Clusters } from "./clusters";
import type { ActorHint, Member } from "./identity";
import { LinkJudge } from "./judge";
import type { OrgState } from "./observe";
import { type IdentityCandidate, identityPack } from "./prompts";

export interface IdentityCase {
  readonly candidates: readonly IdentityCandidate[];
  readonly hint: ActorHint;
  readonly orgId: string;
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
    return;
  }
  return source === "slack"
    ? `${source}:${kind}:${scope}`
    : `${source}:${kind}`;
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

const evidenceRank = (entry: IdentityCandidate) =>
  Number(entry.emailed) * 1000 + Number(entry.named) * 100 + entry.shared;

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

const candidatesFor = (
  hint: ActorHint,
  members: Iterable<Member>,
  roots: ReadonlyMap<string, ReadonlySet<string>>
) => {
  const displayed = new Set([...hint.names].map(normal));
  const spelled = new Set(
    [...hint.claimedEmails, ...hint.verifiedEmails].map(emailName)
  );
  return [...members]
    .filter((member) => !holdsAccountIn(member, hint.actor))
    .map((member): IdentityCandidate => {
      const name = normal(member.displayName);
      return {
        member,
        shared: overlap(roots.get(hint.actor), roots.get(member.personId)),
        named: displayed.has(name) || spelled.has(name),
        emailNamed: spelled.has(name),
        emailed: member.verifiedEmails.some((email) =>
          hint.claimedEmails.has(normal(email))
        ),
      };
    })
    .filter(({ shared, named, emailed }) => named || emailed || shared >= 2)
    .sort((a, b) => evidenceRank(b) - evidenceRank(a))
    .slice(0, 4);
};

export const identityCases = (
  orgId: string,
  state: OrgState,
  clusters: Clusters,
  wanted: (actor: string) => boolean
) => {
  const { directory } = state;
  const roots = rootsByPerson(state, clusters);
  const cases: IdentityCase[] = [];
  for (const hint of directory.hints.values()) {
    if (
      directory.person(hint.actor) ||
      hint.actor.includes(":bot:") ||
      !wanted(hint.actor)
    ) {
      continue;
    }
    const candidates = candidatesFor(hint, directory.members.values(), roots);
    if (candidates.length > 0) {
      cases.push({ orgId, hint, candidates });
    }
  }
  return cases;
};

const decisionsOf = (
  item: IdentityCase,
  answers: Readonly<Record<string, number>>,
  suggestAbove: number
) => {
  const ps = item.candidates.map((_, i) => {
    const answer = answers[`candidate_${i + 1}`];
    return typeof answer === "number" && answer >= 0 && answer <= 1
      ? answer
      : undefined;
  });
  const complete = ps.every((p) => p !== undefined);
  const scores = ps.map((p) => p ?? 0);
  const best = scores.indexOf(Math.max(...scores));
  const runnerUp = Math.max(0, ...scores.filter((_, i) => i !== best));
  return item.candidates.map(
    ({ member }, i): IdentityDecision => ({
      orgId: item.orgId,
      actor: item.hint.actor,
      personId: member.personId,
      p: scores[i] ?? 0,
      chosen:
        complete &&
        i === best &&
        (scores[i] ?? 0) >= suggestAbove &&
        runnerUp < suggestAbove,
      failed: !complete,
    })
  );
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
        const packed = identityPack(item.hint, item.candidates);
        const base = {
          purpose: "identity" as const,
          orgId: item.orgId,
          groups: 1,
          questions: packed.questions.length,
        };
        return judge.decide(packed.state, packed.questions).pipe(
          Effect.either,
          Effect.map((result): IdentityDecision[] => {
            if (Either.isLeft(result)) {
              calls.push(failedCall(base, judge.model, result.left.reason));
              return decisionsOf(item, {}, suggestAbove);
            }
            const { answers, usage, costUsd, ms, model, cached } = result.right;
            calls.push({
              ...base,
              model,
              ...usage,
              cached: cached === true,
              costUsd,
              ms,
              failure: undefined,
            });
            return decisionsOf(item, answers, suggestAbove);
          })
        );
      },
      { concurrency }
    );
    return { decisions: decisions.flat(), calls };
  });
