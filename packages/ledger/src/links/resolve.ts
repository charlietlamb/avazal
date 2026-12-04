import type { LinkMethod, LinkRel } from "./link";
import type { Mention } from "./mentions";
import type { OrgIndex } from "./org-index";
import type { Pending } from "./pending";
import { emptyFindings, type Findings, merge } from "./proposal";
import type { SubjectKind } from "./subject-kind";

export interface MentionContext {
  readonly eventId: string;
  readonly freeText: "extract" | "mention";
  readonly kind: SubjectKind;
  readonly source: string;
  readonly subject: string;
}

const githubRepo = /^github:([^/]+\/[^/]+)\//u;

const titleKinds: ReadonlySet<SubjectKind> = new Set([
  "pr",
  "session",
  "commit",
]);

const looseMethod: Record<Mention["kind"], LinkMethod> = {
  url: "url",
  key: "key",
  "repo-number": "url",
  "pr-number": "pr-number",
};

const trustedMethod = (
  context: MentionContext,
  mention: Mention
): LinkMethod | undefined => {
  if (mention.hedged || mention.kind === "pr-number") {
    return;
  }
  if (mention.cue === "closing") {
    return "closing-word";
  }
  if (mention.cue === "magic") {
    return "magic-word";
  }
  if (mention.field === "title" && titleKinds.has(context.kind)) {
    return "title-key";
  }
  return mention.question || context.freeText === "mention"
    ? undefined
    : looseMethod[mention.kind];
};

const trustedRel = (context: MentionContext, method: LinkMethod): LinkRel => {
  if (method === "closing-word") {
    return "fixes";
  }
  return context.kind === "message" ? "discusses" : "refs";
};

const produce = (
  context: MentionContext,
  mention: Mention,
  target: string,
  ambiguity: number
): Findings => {
  const found = emptyFindings();
  if (target === context.subject || target === context.source) {
    return found;
  }
  const evidence = {
    eventId: context.eventId,
    field: mention.field,
    quote: mention.quote,
  };
  const trusted = ambiguity === 1 ? trustedMethod(context, mention) : undefined;
  if (trusted) {
    found.proposals.push({
      from: context.eventId,
      fromSubject: context.subject,
      to: target,
      rel: trustedRel(context, trusted),
      method: trusted,
      evidence,
    });
    return found;
  }
  found.proposals.push({
    from: context.eventId,
    fromSubject: context.subject,
    to: target,
    rel: "mentions",
    method: looseMethod[mention.kind],
    evidence,
  });
  found.requests.push({
    source: context.source,
    target,
    eventId: context.eventId,
    mention: {
      kind: mention.kind,
      hedged: mention.hedged,
      question: mention.question,
      inFile: mention.field.startsWith("data.files"),
      ambiguity,
    },
  });
  return found;
};

export const resolveMention = (
  index: OrgIndex,
  pending: Pending,
  context: MentionContext,
  mention: Mention
): Findings => {
  if (typeof mention.target === "string") {
    const target = mention.target;
    if (index.subjects.has(target)) {
      return produce(context, mention, target, 1);
    }
    pending.wait(target, (found) => produce(context, mention, found, 1));
    return emptyFindings();
  }
  const number = mention.target;
  const repo = githubRepo.exec(context.subject)?.[1];
  const byNumber = () => {
    const owners = [...(index.prNumbers.get(number) ?? [])].filter(
      (owner) => repo === undefined || owner.startsWith(`github:${repo}/`)
    );
    return owners.reduce(
      (found, owner) =>
        merge(found, produce(context, mention, owner, owners.length)),
      emptyFindings()
    );
  };
  pending.watch(`number:${number}`, byNumber);
  return byNumber();
};
