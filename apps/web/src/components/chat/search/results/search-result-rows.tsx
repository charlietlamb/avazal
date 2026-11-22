import type { SearchPage, SearchType } from "@avazal/schema/chat/api/search";
import type { SearchLookups } from "@/chat/search/search-lookups";
import { SearchChannelRow } from "@/components/chat/search/results/search-channel-row";
import { SearchFileRow } from "@/components/chat/search/results/search-file-row";
import { SearchMessageRow } from "@/components/chat/search/results/search-message-row";
import { SearchPersonRow } from "@/components/chat/search/results/search-person-row";

type Section = "channels" | "people" | "files" | "messages";

const SECTIONS: Readonly<Record<SearchType, readonly Section[]>> = {
  all: ["channels", "people", "files", "messages"],
  messages: ["messages"],
  dms: ["messages"],
  people: ["people"],
  channels: ["channels"],
  files: ["files"],
  canvases: ["files"],
};

export const rowCount = (page: SearchPage, type: SearchType) =>
  SECTIONS[type].reduce((total, section) => total + page[section].length, 0);

export function Rows({
  lookups,
  page,
  terms,
  type,
}: {
  readonly lookups: SearchLookups;
  readonly page: SearchPage;
  readonly terms: readonly string[];
  readonly type: SearchType;
}) {
  const { conversations, members } = lookups;
  return SECTIONS[type].map((section) => {
    switch (section) {
      case "channels":
        return page.channels.map((conversation) => (
          <SearchChannelRow
            conversation={conversation}
            key={conversation.id}
            members={members}
            terms={terms}
          />
        ));
      case "people":
        return page.people.map((member) => (
          <SearchPersonRow
            key={member.externalId}
            member={member}
            members={members}
            terms={terms}
          />
        ));
      case "files":
        return page.files.map((hit) => (
          <SearchFileRow
            hit={hit}
            key={hit.file.id}
            lookups={lookups}
            terms={terms}
          />
        ));
      default:
        return page.messages.map(({ message }) => (
          <SearchMessageRow
            conversation={conversations.get(message.conversationId)}
            key={`${message.conversationId}:${message.id}`}
            members={members}
            message={message}
            terms={terms}
          />
        ));
    }
  });
}
