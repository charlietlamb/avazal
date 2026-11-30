import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { request } from "@/lib/network/api";

export const artifactTextQuery = (path: string) =>
  queryOptions({
    queryKey: ["artifact-text", path] as const,
    queryFn: async () => (await request(path)).text(),
    staleTime: Number.POSITIVE_INFINITY,
    meta: INLINE_ERRORS,
  });
