import { queryOptions } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";

const fetchText = async (href: string) => {
  const response = await fetch(href, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`snippet ${response.status}`);
  }
  return response.text();
};

export const fileTextQuery = (href: string | null, enabled: boolean) =>
  queryOptions({
    queryKey: chatKeys.snippet(href),
    queryFn: () => fetchText(href ?? ""),
    enabled: enabled && href !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });
