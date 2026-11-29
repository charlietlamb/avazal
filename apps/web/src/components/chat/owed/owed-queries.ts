import type { OwedCursor } from "@avazal/schema/assistant/owed";
import { infiniteQueryOptions } from "@tanstack/react-query";
import { fetchOwedPage } from "@/components/chat/owed/owed-api";

export const OWED_KEY = ["assistant", "owed"] as const;

const firstPage = (): OwedCursor | null => null;

export const owedQuery = () =>
  infiniteQueryOptions({
    queryKey: OWED_KEY,
    initialPageParam: firstPage(),
    queryFn: ({ pageParam, signal }) => fetchOwedPage(pageParam, signal),
    getNextPageParam: (last) => last.next ?? null,
  });
