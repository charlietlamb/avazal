import { queryOptions } from "@tanstack/react-query";
import { fetchShared, isSharedCard } from "@/components/shared/shared-api";
import { POLL, pollWhile } from "@/data/policy";

type Shared = Awaited<ReturnType<typeof fetchShared>>;

const preparing = (shared: Shared) =>
  isSharedCard(shared) && shared.state === "pending";

export const sharedQuery = (id: string) =>
  queryOptions({
    queryKey: ["shared", id],
    queryFn: ({ signal }) => fetchShared(id, signal),
    refetchInterval: pollWhile(preparing, POLL.preparing),
  });
