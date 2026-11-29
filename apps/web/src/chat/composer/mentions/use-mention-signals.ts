import type { Affinity } from "@avazal/schema/chat/api/people";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  isChannel,
  mentionPriority,
  type Suggestion,
  suggestionKey,
} from "@/chat/composer/mentions/autocomplete";
import type { MentionSignals } from "@/chat/composer/mentions/mention-candidates";
import { messagesQuery, repliesQuery } from "@/chat/data/chat-queries";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { affinityQuery } from "@/chat/directory/directory-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const RECENT_SPEAKERS = 30;
const CHANNEL_SPEAKER = 0.5;
const THREAD_SPEAKER = 1;
const CHOSEN = 4;
const NO_AFFINITY: readonly Affinity[] = [];
const NO_MESSAGES: readonly ChatMessage[] = [];

const authors = (messages: readonly ChatMessage[]) =>
  messages.flatMap(({ author }) =>
    author._tag === "Member" ? [author.memberId] : []
  );

export const speakersOf = (
  channel: readonly ChatMessage[],
  thread: readonly ChatMessage[]
): ReadonlyMap<ExternalId, number> =>
  new Map([
    ...authors(channel.slice(-RECENT_SPEAKERS)).map(
      (id) => [id, CHANNEL_SPEAKER] as const
    ),
    ...authors(thread).map((id) => [id, THREAD_SPEAKER] as const),
  ]);

export const affinityMap = (entries: readonly Affinity[]) =>
  new Map(entries.map(({ key, score }) => [key, score]));

export function useMentionSignals(
  conversation: Conversation,
  listed: readonly Member[],
  rootId: ExternalId | null,
  enabled: boolean
): MentionSignals {
  const { now, orgs } = useChatDirectory();
  const backend = useDirectoryBackend();
  const { workspaceId, id } = conversation;
  const affinity =
    useQuery({ ...affinityQuery(backend, workspaceId), enabled }).data ??
    NO_AFFINITY;
  const channel =
    useQuery({ ...messagesQuery(workspaceId, id), enabled }).data?.messages ??
    NO_MESSAGES;
  const thread = useQuery({
    ...repliesQuery(workspaceId, id, rootId),
    enabled: enabled && rootId !== null,
  }).data;
  const shared = isChannel(conversation);
  const at = now.getTime();
  return useMemo(() => {
    const inConversation = new Set(listed.map((member) => member.externalId));
    return {
      affinity: affinityMap(affinity),
      band: mentionPriority(inConversation, orgs),
      now: at,
      outside: (member: Member) =>
        shared && !inConversation.has(member.externalId),
      speakers: speakersOf(
        channel,
        thread ? [thread.root, ...thread.replies] : NO_MESSAGES
      ),
    };
  }, [affinity, at, channel, listed, orgs, shared, thread]);
}

export function useRecordMention(conversation: Conversation) {
  const client = useQueryClient();
  const { queryKey } = affinityQuery(
    useDirectoryBackend(),
    conversation.workspaceId
  );
  return (suggestion: Suggestion) => {
    const key = suggestionKey(suggestion);
    client.setQueryData(queryKey, (entries = NO_AFFINITY) => [
      { key, score: (affinityMap(entries).get(key) ?? 0) + CHOSEN },
      ...entries.filter((entry) => entry.key !== key),
    ]);
  };
}
