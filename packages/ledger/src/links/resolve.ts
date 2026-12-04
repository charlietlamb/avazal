import type { LinkMethod } from "./link";
import type { Mention } from "./mentions";
import type { OrgIndex } from "./org-index";
import type { Pending } from "./pending";
import { emptyFindings, type Findings } from "./proposal";
import type { SubjectKind } from "./subject-kind";

export interface MentionContext {
  readonly eventId: string;
  readonly subject: string;
  readonly source: string;
  readonly kind: SubjectKind;
}

const titleKinds: ReadonlySet<SubjectKind> = new Set(["pr", "session", "commit"]);

const contextMethod: Record<Mention["kind"], LinkMethod> = {
  url: "url",
  key: "key",
  "repo-number": "url",
  "pr-number": "pr-number",
};

const trustedMethod = (context: MentionContext, mention: Mention): LinkMethod | undefined => {
  if (mention.cue === "closing") {
    return "closing-word";
  }
  if (mention.cue === "magic") {
    return "magic-word";
  }
  const titled =
    mention.field === "title" &&
    mention.kind !== "pr-number" &&
    titleKinds.has(context.kind) &&
    !mention.hedged;
  return titled ? "title-key" : undefined;
};

const produce = (
  context: MentionContext,
  mention: Mention,
  target: string,
  ambiguity: number
): Findings => {
  const found = emptyFindings();
  if (target === context.subject) {
    return found;
  }
  const evidence = { eventId: context.eventId, field: mention.field, quote: mention.quote };
  const trusted = trustedMethod(context, mention);
  if (trusted) {
    found.proposals.push({
      from: context.eventId,
      fromSubject: context.subject,
      to: target,
      rel: trusted === "closing-word" ? "fixes" : "refs",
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
    method: contextMethod[mention.kind],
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
  const key = `number:${mention.target}`;
  const byNumber = () => {
    const found = emptyFindings();
    const owners = [...(index.prNumbers.get(Number(mention.target)) ?? [])];
    for (const owner of owners) {
      const next = produce(context, mention, owner, owners.length);
      found.proposals.push(...next.proposals);
      found.requests.push(...next.requests);
    }
    return found;
  };
  pending.watch(key, byNumber);
  return byNumber();
};
