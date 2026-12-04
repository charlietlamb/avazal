import { Directory, type Member, ownerEmailsOf } from "./identity";
import type { LinkInput } from "./link-input";
import { findMentions, textFields } from "./mentions";
import { OrgIndex } from "./org-index";
import { Pending } from "./pending";
import { emptyFindings, type Findings, merge } from "./proposal";
import { resolveMention } from "./resolve";
import { ownedKeys, structural, threadRootOf } from "./structural";
import { pullParts, type SubjectKind } from "./subject-kind";

export type FreeText = "extract" | "mention";

export interface OrgState {
  readonly directory: Directory;
  readonly freeText: FreeText;
  readonly index: OrgIndex;
  readonly pending: Pending;
}

export const makeOrgState = (
  members: readonly Member[],
  freeText: FreeText = "extract"
): OrgState => ({
  index: new OrgIndex(),
  pending: new Pending(),
  directory: new Directory(members),
  freeText,
});

const cueKinds: ReadonlySet<SubjectKind> = new Set(["pr", "commit", "session"]);

export const observe = (state: OrgState, input: LinkInput): Findings => {
  const { index, pending, directory } = state;
  const at = Date.parse(input.occurredAt);
  const found = emptyFindings();
  found.proposals.push(...directory.observe(input));
  const person = directory.person(input.actor) ?? input.actor;
  const { info, isNew } = index.observe(input, person, at);
  for (const email of ownerEmailsOf(input)) {
    const owner = directory.soleOwner(email);
    if (owner) {
      index.attribute(info, owner);
    }
  }
  const root = threadRootOf(input);
  if (info.kind === "message") {
    index.thread(root, input, person, at);
  }
  merge(found, structural(index, pending, input));
  const context = {
    eventId: input.id,
    subject: input.subject,
    source: root,
    kind: info.kind,
    freeText: state.freeText,
  };
  for (const mention of findMentions(
    textFields(input.title, input.text, input.data),
    cueKinds.has(info.kind)
  )) {
    merge(found, resolveMention(index, pending, context, mention));
  }
  if (isNew) {
    merge(found, pending.release(input.subject, input.subject));
    const pull = pullParts(input.subject);
    if (pull) {
      merge(found, pending.release(`number:${pull.number}`, input.subject));
    }
  }
  for (const key of ownedKeys(index, input)) {
    merge(found, pending.release(key, input.subject));
  }
  return found;
};
