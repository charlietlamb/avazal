import {
  SEARCH_PAGE,
  type SearchPage,
  type SearchType,
} from "@avazal/schema/chat/api/search";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SearchInput } from "@/chat/api/directory-api";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { chatSearchQuery } from "@/chat/directory/directory-queries";
import { cachedCorpus } from "@/chat/search/cached-corpus";
import { localSearch } from "@/chat/search/local-search";
import { rowCount } from "@/components/chat/search/results/search-result-rows";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const shown = (page: SearchPage | undefined, type: SearchType) =>
  page !== undefined && rowCount(page, type) > 0 ? page : undefined;

export function useSearchResults(
  base: SearchInput | null,
  input: SearchInput | null
) {
  const backend = useDirectoryBackend();
  const client = useQueryClient();
  const { conversations, members } = useChatDirectory();
  const full = chatSearchQuery(backend, input);
  const growing = (input?.limit ?? SEARCH_PAGE) > SEARCH_PAGE;
  const answered = client.getQueryData(full.queryKey) !== undefined;
  const early = base === null || answered || growing ? null : base;
  const local = useQuery({
    ...chatSearchQuery(
      backend,
      early === null ? null : { ...early, provider: "never" }
    ),
    retry: false,
  });
  const result = useQuery(full);
  const settled = result.data !== undefined && !result.isPlaceholderData;
  const type = base?.type ?? "all";
  const instant =
    early === null || settled
      ? undefined
      : (shown(local.isPlaceholderData ? undefined : local.data, type) ??
        shown(
          localSearch(
            early,
            cachedCorpus(client, early.workspaceId, { conversations, members })
          ),
          type
        ));
  return {
    growing: result.isPlaceholderData && growing,
    instant: instant !== undefined,
    result,
    page: settled ? result.data : (instant ?? result.data),
  };
}
