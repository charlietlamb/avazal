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

export const NOTIFY_ABOUT_LABEL: Readonly<
  Record<ChatPreferences["notifyAbout"], string>
> = {
  all: "All new messages",
  mentions: "DMs, mentions and keywords",
  nothing: "Nothing",
};

export const NAMES_LABEL: Readonly<Record<NameStyle, string>> = {
  display: "Display names",
  full: "Full names",
};

export const SORT_LABEL: Readonly<Record<ChatPreferences["sort"], string>> = {
  alphabetical: "A to Z",
  recent: "Recent",
};

export const DENSITY_LABEL: Readonly<
  Record<ChatPreferences["density"], string>
> = {
  comfortable: "Comfortable",
  compact: "Compact",
};
