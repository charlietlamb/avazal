import type { Member } from "@avazal/schema/chat";
import type { ChatPreferences } from "@avazal/schema/chat-saved";

export type NameStyle = ChatPreferences["names"];

export const shownName = (
  member: Member | undefined,
  fallback: string,
  names: NameStyle
) => {
  if (member === undefined) {
    return fallback;
  }
  const display = member.displayName?.trim() ?? "";
  return names === "display" && display !== "" ? display : member.name;
};
