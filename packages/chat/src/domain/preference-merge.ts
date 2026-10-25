import {
  ChatPreferences,
  type ChatPreferencesPatch,
  DEFAULT_CHAT_PREFERENCES,
} from "@avazal/schema/chat-saved";
import { Option, Schema } from "effect";

const decodePreferences = Schema.decodeUnknownOption(ChatPreferences);

const fieldsOf = (stored: unknown): object =>
  typeof stored === "object" && stored !== null ? stored : {};

export const resolvePreferences = (
  stored: unknown,
  patch: ChatPreferencesPatch = {}
): ChatPreferences =>
  Option.getOrElse(
    decodePreferences({
      ...DEFAULT_CHAT_PREFERENCES,
      ...fieldsOf(stored),
      ...patch,
    }),
    () => ({ ...DEFAULT_CHAT_PREFERENCES, ...patch })
  );
