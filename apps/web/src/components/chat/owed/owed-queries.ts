import type { OwedCursor } from "@avazal/schema/assistant/owed";
import { infiniteQueryOptions } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { fetchOwedPage } from "@/components/chat/owed/owed-api";

const firstPage = (): OwedCursor | null => null;

export const owedQuery = () =>
  infiniteQueryOptions({
    queryKey: chatKeys.owed,
    initialPageParam: firstPage(),
    queryFn: ({ pageParam, signal }) => fetchOwedPage(pageParam, signal),
    getNextPageParam: (last) => last.next ?? null,
  });
