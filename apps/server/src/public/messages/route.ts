import { Effect } from "effect";
import { unsupported } from "../target";
import { mailConversations } from "./mail-conversations";
import { mailMessages } from "./mail-messages";
import { slackConversations } from "./slack-conversations";
import { slackMessages } from "./slack-messages";
import type { ConversationProvider, MessageProvider } from "./types";

const MAIL_PREFIXES = ["mthr_", "mmsg_", "mdrf_", "mcmp_", "mout_", "macc_"];
const SLACK_PREFIXES = ["chcv_", "chws_"];

const startsWithAny = (id: string, prefixes: readonly string[]) =>
  prefixes.some((prefix) => id.startsWith(prefix));

const sourceOf = (id: string | undefined) => {
  if (id !== undefined && startsWithAny(id, SLACK_PREFIXES)) {
    return "slack";
  }
  return id !== undefined && startsWithAny(id, MAIL_PREFIXES) ? "gmail" : null;
};

const CHOOSE =
  "Pass source, account or a conversation id to say whether this is Slack or email.";

const choose = <P>(
  providers: { readonly slack: P; readonly gmail: P },
  hints: readonly (string | undefined)[]
) => {
  const source = hints.map(sourceOf).find((found) => found !== null);
  return source === undefined || source === null
    ? unsupported(CHOOSE)
    : Effect.succeed(providers[source]);
};

export const conversationProvider = (hints: readonly (string | undefined)[]) =>
  choose<ConversationProvider>(
    { slack: slackConversations, gmail: mailConversations },
    hints
  );

export const messageProvider = (hints: readonly (string | undefined)[]) =>
  choose<MessageProvider>({ slack: slackMessages, gmail: mailMessages }, hints);

const HINTS = { slack: "chws_", gmail: "macc_" } as const;

export const sourceHint = (source: keyof typeof HINTS | undefined) =>
  source === undefined ? undefined : HINTS[source];
