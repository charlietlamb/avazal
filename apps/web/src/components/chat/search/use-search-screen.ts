import type { SearchType } from "@avazal/schema/chat/api/search";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { patchChatSearch } from "@/chat/chat-search-patches";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { chatSearchQuery } from "@/chat/directory-queries";
import {
  NO_FILTERS,
  type SearchFilters,
  searchInput,
} from "@/chat/search-filters";
import { placeholderSearch } from "@/chat/search-placeholder";
import { useChatDirectory } from "@/components/chat/chat-context";

export function useSearchScreen({
  query,
  type,
}: {
  readonly query: string;
  readonly type: SearchType;
}) {
  const backend = useDirectoryBackend();
  const { now, workspaceId } = useChatDirectory();
  const navigate = useNavigate();
  const router = useRouter();
  const [filters, setFilters] = useState<SearchFilters>(NO_FILTERS);
  const input = searchInput({ filters, now, query, type, workspaceId });
  const result = useQuery(chatSearchQuery(backend, input));

  const show = (next: {
    readonly query?: string;
    readonly type?: SearchType;
  }) =>
    navigate({
      to: ".",
      replace: true,
      search: patchChatSearch({
        kind: "search",
        query: next.query ?? query,
        type: next.type ?? type,
      }),
    }).catch(() => undefined);

  const close = () => {
    if (router.history.canGoBack()) {
      router.history.back();
      return;
    }
    navigate({
      to: ".",
      search: patchChatSearch({ kind: "activity", tab: "all" }),
    }).catch(() => undefined);
  };

  return {
    close,
    failed: result.isError && result.data === undefined,
    filters,
    loading: input !== null && result.data === undefined && !result.isError,
    page: result.data ?? placeholderSearch(now),
    pending: result.isFetching,
    retry: () => result.refetch().catch(() => undefined),
    searched: input !== null,
    setFilters,
    show,
  };
}
