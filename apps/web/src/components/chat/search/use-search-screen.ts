import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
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
  const input = searchInput({ filters, now, query, type, workspaceId });
  const result = useQuery(chatSearchQuery(backend, input));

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
    return show(lifted);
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
    page: result.data ?? placeholderSearch(now),
    pending: result.isFetching,
    remember: () => recordRecentSearch(query),
    retry: () => result.refetch().catch(() => undefined),
    searched: input !== null,
    show,
    submit,
  };
}
