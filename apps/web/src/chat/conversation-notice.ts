import type { ChatOrg, Conversation } from "@avazal/schema/chat";
import { plural } from "@avazal/ui/lib/plural";

export type ConversationNoticeKind = "external" | "pending" | "shared";

export interface ConversationNotice {
  readonly kind: ConversationNoticeKind;
  readonly text: string;
}

export interface ConversationNoticeInput {
  readonly conversation: Pick<Conversation, "dmMemberId" | "shared">;
  readonly dm: { readonly name: string; readonly org: ChatOrg | null } | null;
  readonly home: string | null;
  readonly shared: {
    readonly orgs: readonly ChatOrg[];
    readonly people: number;
  } | null;
}

export const listNames = (names: readonly string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const externalText = (name: string, org: ChatOrg, home: string | null) =>
  home === null
    ? `${name} is from ${org.name}. Keep anything internal out of this DM.`
    : `${name} is from ${org.name}, outside ${home}. Keep anything internal out of this DM.`;

const peopleText = (people: number, orgs: number) => {
  const who = plural(people, "person", "people");
  return `${who} from ${orgs > 1 ? "their orgs" : "their org"}`;
};

const sharedText = (shared: ConversationNoticeInput["shared"]) => {
  if (shared === null) {
    return "";
  }
  const names = listNames(shared.orgs.map((org) => org.name));
  return `Shared with ${names || "another company"}. ${peopleText(shared.people, shared.orgs.length)} can read everything here.`;
};

const pendingText = (shared: ConversationNoticeInput["shared"]) => {
  const names = listNames((shared?.orgs ?? []).map((org) => org.name));
  return `Waiting for ${names || "the other company"} to accept. They'll see everything sent here once they join.`;
};

export const conversationNotice = ({
  conversation,
  dm,
  home,
  shared,
}: ConversationNoticeInput): ConversationNotice | null => {
  if (conversation.dmMemberId !== null) {
    const org = dm?.org ?? null;
    return dm === null || org === null
      ? null
      : { kind: "external", text: externalText(dm.name, org, home) };
  }
  if (conversation.shared === "pending") {
    return { kind: "pending", text: pendingText(shared) };
  }
  return conversation.shared === "none"
    ? null
    : { kind: "shared", text: sharedText(shared) };
};
