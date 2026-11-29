import { queryOptions } from "@tanstack/react-query";
import { fetchShared } from "@/components/shared/shared-api";

export const sharedQuery = (id: string) =>
  queryOptions({
    queryKey: ["shared", id],
    queryFn: ({ signal }) => fetchShared(id, signal),
  });
