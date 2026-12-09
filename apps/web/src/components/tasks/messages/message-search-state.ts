import type { RemoteMessageHit } from "@avazal/schema/chat/api/search";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  type SearchLookups,
  searchLookups,
} from "@/chat/search/search-lookups";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { MessageReferenceFailure } from "@/components/tasks/messages/message-reference-failure";
import { messageSearchQuery } from "@/components/tasks/messages/message-search-query";
import { messageSearchRefQuery } from "@/components/tasks/messages/message-search-ref-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { slackMessageRef } from "@/tasks/links/task-message";

const URL_QUERY = /^(?:[a-z][\w+.-]*:\/\/|www\.)/iu;

export const useMessageSearch = (
  onSelect: (ref: TaskRef) => void,
  disabled: boolean
) => {
  const directory = useChatDirectory();
  const client = useQueryClient();
  const [input, setInput] = useState("");
  const [debounced, setDebounced] = useState("");
  const q = input.trim();
  const pasted = slackMessageRef(q);
  const searchable = q.length > 1 && pasted === null && !URL_QUERY.test(q);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q), 180);
    return () => clearTimeout(timer);
  }, [q]);
  const enabled = searchable && q === debounced && !disabled;
  const search = useInfiniteQuery({
    ...messageSearchQuery(directory.workspaceId, debounced, directory.me),
    enabled: enabled && directory.workspaceId !== null,
  });
  const pages = enabled ? (search.data?.pages ?? []) : [];
  const messages = [
    ...new Map(
      pages.flatMap((page) =>
        (page.remoteMessages ?? []).map(
          (message) =>
            [`${message.conversationId}:${message.messageId}`, message] as const
        )
      )
    ).values(),
  ];
  const lookups = pages.reduce<SearchLookups>(
    (known, page) => searchLookups(page, known),
    directory
  );
  const select = useMutation({
    mutationKey: [
      "todo-message-selection",
      directory.workspaceId,
      directory.me,
    ],
    mutationFn: async (message: RemoteMessageHit) => {
      const ref = slackMessageRef(message.url);
      if (ref === null) {
        throw new MessageReferenceFailure("MissingLink");
      }
      const current = await client.fetchQuery(
        messageSearchRefQuery(directory.workspaceId, ref.url, directory.me)
      );
      if (current.message === null) {
        throw new MessageReferenceFailure("MissingMessage");
      }
      return ref;
    },
    meta: INLINE_ERRORS,
  });
  const warning = pages.some(
    (page) =>
      page.provider === "busy" ||
      page.provider === "unavailable" ||
      page.provider === "unused"
  );
  return {
    state: {
      ready: enabled && directory.workspaceId !== null,
      workspaceAvailable: directory.workspaceId !== null,
      input,
      pasted,
      messages,
      lookups,
      warning,
      search,
      select,
      searching: searchable && (q !== debounced || search.isPending),
      searchable,
    },
    actions: {
      setInput: (value: string) => {
        select.reset();
        setInput(value);
      },
      pick: (message: RemoteMessageHit) =>
        select.mutate(message, {
          onSuccess: onSelect,
          onError: () =>
            client.resetQueries({
              queryKey: messageSearchQuery(
                directory.workspaceId,
                debounced,
                directory.me
              ).queryKey,
              exact: true,
            }),
        }),
    },
  };
};
