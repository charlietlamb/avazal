import {
  ChatPreferences,
  type ChatPreferencesPatch,
  DEFAULT_CHAT_PREFERENCES,
  SidebarFilter,
} from "@avazal/schema/chat/messages/saved";
import { Option, Schema } from "effect";

const decodePreferences = Schema.decodeUnknownOption(ChatPreferences);

const fieldsOf = (stored: unknown): object =>
  typeof stored === "object" && stored !== null ? stored : {};

const decodeLegacyFilter = Schema.decodeUnknownOption(
  Schema.Struct({
    sidebarShow: SidebarFilter.pipe(Schema.pickLiteral("active", "unreads")),
  })
);

/* Saving any preference stored the whole object, so a stored "all" is the old default rather than a choice. */
const legacyFilterOf = (stored: object) =>
  "sidebarFilter" in stored
    ? {}
    : Option.match(decodeLegacyFilter(stored), {
        onNone: () => ({}),
        onSome: ({ sidebarShow }) => ({ sidebarFilter: sidebarShow }),
      });

const legacySortOf = (stored: object) =>
  !("sidebarSort" in stored) && "sort" in stored && stored.sort === "recent"
    ? { sidebarSort: "recent" as const }
    : {};

export const resolvePreferences = (
  stored: unknown,
  patch: ChatPreferencesPatch = {}
): ChatPreferences =>
  Option.getOrElse(
    decodePreferences({
      ...DEFAULT_CHAT_PREFERENCES,
      ...fieldsOf(stored),
      ...legacyFilterOf(fieldsOf(stored)),
      ...legacySortOf(fieldsOf(stored)),
      ...patch,
    }),
    () => ({ ...DEFAULT_CHAT_PREFERENCES, ...patch })
  );
