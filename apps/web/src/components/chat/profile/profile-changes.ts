import type { ProfileRequest } from "@avazal/schema/chat/api/people";
import type { Member } from "@avazal/schema/chat/chat";

export interface ProfileDraft {
  readonly displayName: string;
  readonly name: string;
  readonly pronouns: string;
  readonly title: string;
}

const FIELDS = ["name", "displayName", "title", "pronouns"] as const;

export const draftOf = (member: Member): ProfileDraft => ({
  name: member.name,
  displayName: member.displayName ?? "",
  title: member.title ?? "",
  pronouns: member.pronouns ?? "",
});

export const profileChanges = (
  before: ProfileDraft,
  after: ProfileDraft
): ProfileRequest =>
  Object.fromEntries(
    FIELDS.flatMap((field) => {
      const value = after[field].trim();
      return value === before[field] ? [] : [[field, value]];
    })
  );
