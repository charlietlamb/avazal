import { Button } from "@avazal/ui/components/buttons/button";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import type { useMessageSearch } from "@/components/tasks/messages/message-search-state";

export function MessageSearchStatus({
  state,
}: {
  readonly state: ReturnType<typeof useMessageSearch>["state"];
}) {
  if (state.pasted !== null) {
    return null;
  }
  if (!state.workspaceAvailable) {
    return (
      <p className={MENU_NOTE}>
        Choose a workspace to search, or paste a Slack message link.
      </p>
    );
  }
  if (!state.ready) {
    return (
      <p className={MENU_NOTE} role="status">
        {state.searching
          ? "Searching messages…"
          : "Type at least two characters or paste a Slack message link."}
      </p>
    );
  }
  return (
    <>
      {state.searching ? (
        <p className={MENU_NOTE} role="status">
          Searching messages…
        </p>
      ) : null}
      {!state.searchable && state.pasted === null ? (
        <p className={MENU_NOTE}>
          Type at least two characters or paste a Slack message link.
        </p>
      ) : null}
      {state.searchable &&
      !state.searching &&
      !state.search.isError &&
      !state.warning &&
      state.messages.length === 0 ? (
        <p className={MENU_NOTE}>
          No matching messages. Try different words or paste a Slack link.
        </p>
      ) : null}
      {state.warning ? (
        <p className={MENU_NOTE} role="status">
          Slack search is busy or unavailable. These results may be incomplete;
          retry or paste a link.
        </p>
      ) : null}
      {state.search.isError || state.warning ? (
        <Button
          disabled={state.search.isFetching}
          onClick={() => state.search.refetch()}
          size="mail"
          variant="quiet"
        >
          Retry search
        </Button>
      ) : null}
      {state.search.isError ? (
        <p className={MENU_NOTE} role="alert">
          Couldn’t search messages. Retry or paste a Slack link.
        </p>
      ) : null}
      {state.search.hasNextPage ? (
        <Button
          disabled={state.search.isFetchingNextPage}
          onClick={() => state.search.fetchNextPage()}
          size="mail"
          variant="quiet"
        >
          {state.search.isFetchingNextPage ? "Loading more…" : "Show more"}
        </Button>
      ) : null}
      {!state.search.hasNextPage &&
      (state.search.data?.pages.at(-1)?.more ||
        state.search.data?.pages.at(-1)?.refine) ? (
        <p className={MENU_NOTE}>Refine your search to find more messages.</p>
      ) : null}
    </>
  );
}
