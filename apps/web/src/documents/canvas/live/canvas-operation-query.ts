import type { DocumentId } from "@avazal/schema/documents/documents";
import type { DocumentOperation } from "@avazal/schema/documents/sync";
import {
  type QueryClient,
  QueryObserver,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { POLL } from "@/data/policy";
import { fetchDocumentOperation } from "@/documents/api/document-sync-api";
import { documentKeys } from "@/documents/api/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const canvasOperationQuery = (
  id: DocumentId,
  published: DocumentOperation | undefined
) =>
  queryOptions({
    queryKey: documentKeys.operation(id, published?.id),
    queryFn: published
      ? ({ signal }) => fetchDocumentOperation(id, published.id, signal)
      : skipToken,
    initialData: published,
    meta: INLINE_ERRORS,
  });

export const canvasOperationPollInterval = (
  operation: DocumentOperation | undefined
) => {
  const state = operation?.state;
  if (state === "queued" || state === "applying") {
    return POLL.live;
  }
  return state === "unknown" ? POLL.steady : false;
};

export function trackCanvasOperation(
  client: QueryClient,
  published: DocumentOperation,
  refresh: (operation: DocumentOperation) => void
) {
  const id = published.documentId;
  const observer = new QueryObserver(client, {
    ...canvasOperationQuery(id, published),
    refetchInterval: ({ state }) => canvasOperationPollInterval(state.data),
  });
  const query = observer.getCurrentQuery();
  if (query.isActive()) {
    return;
  }
  const readBack = (operation: DocumentOperation | undefined) => {
    if (operation?.state === "verified" || operation?.state === "conflict") {
      refresh(operation);
    }
  };
  const initial = observer.getCurrentResult().data;
  if (canvasOperationPollInterval(initial) === false) {
    readBack(initial);
    return;
  }

  const stopWatchingCache = client.getQueryCache().subscribe((event) => {
    if (event.type === "removed" && event.query === query) {
      stop();
    }
  });
  const stop = () => {
    stopWatchingCache();
    observer.destroy();
  };
  observer.subscribe(({ data }) => {
    if (canvasOperationPollInterval(data) === false) {
      stop();
      readBack(data);
    }
  });
}
