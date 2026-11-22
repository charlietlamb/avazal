import { MAX_SEARCH_LIMIT, SEARCH_PAGE } from "@avazal/schema/chat/api/search";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { chatSearchQuery } from "@/chat/directory/directory-queries";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import { recordRecentSearch } from "@/chat/search/recent-searches";
import { searchInput } from "@/chat/search/search-filters";
import { liftSearchOperators } from "@/chat/search/search-operators";
import { placeholderSearch } from "@/chat/search/search-placeholder";
import type { SearchView } from "@/chat/view/chat-view";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useSearchScreen(view: SearchView) {
  const backend = useDirectoryBackend();
  const { conversations, me, members, now, workspaceId } = useChatDirectory();
  const navigate = useNavigate();
  const router = useRouter();
  const { filters, query, type } = view;
  const base = searchInput({ filters, now, query, type, workspaceId });
  const key = JSON.stringify(base);
  const [grown, setGrown] = useState({ key, limit: SEARCH_PAGE });
  const limit = grown.key === key ? grown.limit : SEARCH_PAGE;
  const input = base === null ? null : { ...base, limit };
  const result = useQuery(chatSearchQuery(backend, input));
  const growing = result.isPlaceholderData && limit > SEARCH_PAGE;

  const show = (next: Partial<Omit<SearchView, "kind">>) =>
    navigate({
      to: ".",
      replace: true,
      search: patchChatSearch({ ...view, ...next }),
    }).catch(() => undefined);

  const submit = (raw: string) => {
    const lifted = liftSearchOperators(raw, filters, {
      conversations: conversations.values(),
      me,
      members: members.values(),
      now,
    });
    recordRecentSearch(raw);
    show(lifted);
    return lifted.query;
  };

  const close = () => {
    if (router.history.canGoBack()) {
      router.history.back();
      return;
    }
    navigate({
      to: ".",
      search: patchChatSearch({ kind: "activity", tab: "unread" }),
    }).catch(() => undefined);
  };

  return {
    close,
    failed: result.isError && result.data === undefined,
    loading: input !== null && result.data === undefined && !result.isError,
    growing,
    more: () =>
      setGrown({
        key,
        limit: Math.min(limit + SEARCH_PAGE, MAX_SEARCH_LIMIT),
      }),
    page: result.data ?? placeholderSearch(now),
    pending: result.isFetching && !growing,
    remember: () => recordRecentSearch(query),
    retry: () => result.refetch().catch(() => undefined),
    searched: input !== null,
    show,
    submit,
  };
}
