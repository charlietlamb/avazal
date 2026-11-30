import { queryOptions } from "@tanstack/react-query";
import { fetchShared, isSharedCard } from "@/components/shared/shared-api";

const PREPARING_POLL_MS = 3000;

export const sharedQuery = (id: string) =>
  queryOptions({
    queryKey: ["shared", id],
    queryFn: ({ signal }) => fetchShared(id, signal),
    refetchInterval: ({ state }) =>
      state.data !== undefined &&
      isSharedCard(state.data) &&
      state.data.state === "pending"
        ? PREPARING_POLL_MS
        : false,
  });
