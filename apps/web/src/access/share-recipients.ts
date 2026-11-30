import type { Grant, GrantAudience } from "@avazal/schema/access/api";
import type { Grantee } from "@avazal/schema/access/object-ref";
import { matchesWords } from "@avazal/schema/match";
import { plural } from "@avazal/ui/lib/text/plural";
import type { ShareCandidates } from "@/access/share-api";

const SECTION_LIMIT = 5;

export interface Recipient {
  readonly detail: string;
  readonly image: string | null;
  readonly key: string;
  readonly name: string;
  readonly to: Grantee;
}

export interface RecipientOption {
  readonly granted: boolean;
  readonly recipient: Recipient;
}

export const granteeKey = (to: Grantee) => {
  switch (to._tag) {
    case "Person":
      return `person:${to.userId}`;
    case "Conversation":
      return `conversation:${to.conversationId}`;
    default:
      return "organization";
  }
};

export const displayName = (to: Grantee, name: string) =>
  to._tag === "Organization" ? `Everyone at ${name}` : name;

export const granteeLabel = (to: Grantee, name: string) =>
  to._tag === "Conversation" ? `#${name}` : displayName(to, name);

export const audienceDetail = (to: GrantAudience) => {
  switch (to._tag) {
    case "Person":
      return to.email;
    case "Conversation":
      return plural(to.memberCount, "member");
    default:
      return `All ${plural(to.memberCount, "member")} of your workspace`;
  }
};

const recipient = (
  to: Grantee,
  name: string,
  detail: string,
  image: string | null = null
): Recipient => ({ key: granteeKey(to), to, name, detail, image });

const organizationRecipient = ({ organization }: ShareCandidates) =>
  recipient(
    { _tag: "Organization" },
    organization.name,
    plural(organization.size, "person", "people")
  );

export const recipientOptions = (
  query: string,
  candidates: ShareCandidates,
  grants: readonly Grant[]
): readonly RecipientOption[] => {
  if (query.trim() === "") {
    return [];
  }
  const granted = new Set(grants.map((grant) => granteeKey(grant.to)));
  const option = (picked: Recipient): RecipientOption => ({
    recipient: picked,
    granted: granted.has(picked.key),
  });
  const channels = candidates.channels
    .filter((channel) => matchesWords(query, channel.name))
    .slice(0, SECTION_LIMIT)
    .map((channel) =>
      recipient(
        { _tag: "Conversation", conversationId: channel.conversationId },
        channel.name,
        channel.external
          ? "Slack Connect"
          : plural(channel.memberCount, "member")
      )
    );
  const people = candidates.people
    .filter(
      (person) =>
        person.userId !== candidates.me &&
        matchesWords(query, person.name, person.email)
    )
    .slice(0, SECTION_LIMIT)
    .map((person) =>
      recipient(
        { _tag: "Person", userId: person.userId },
        person.name,
        person.email,
        person.image
      )
    );
  const workspace = organizationRecipient(candidates);
  const everyone = matchesWords(
    query,
    displayName(workspace.to, workspace.name)
  )
    ? [workspace]
    : [];
  return [...channels, ...people, ...everyone].map(option);
};
