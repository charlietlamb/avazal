import { queryOptions } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { request } from "@/lib/network/api";

export const fileTextQuery = (href: string | null, enabled: boolean) =>
  queryOptions({
    queryKey: chatKeys.snippet(href),
    queryFn: async () => (await request(href ?? "")).text(),
    enabled: enabled && href !== null,
    staleTime: Number.POSITIVE_INFINITY,
    meta: INLINE_ERRORS,
  });
