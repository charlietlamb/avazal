import type { ChatFile } from "@avazal/schema/chat-message";
import { useQuery } from "@tanstack/react-query";
import { useFileHref } from "@/components/chat/surfaces/file-image";

const fetchText = async (href: string) => {
  const response = await fetch(href, { credentials: "include" });
  if (!response.ok) {
    throw new Error(`snippet ${response.status}`);
  }
  return response.text();
};

export function useFileText(file: ChatFile, enabled = true) {
  const href = useFileHref()(file, "full");
  const text = useQuery({
    queryKey: ["chat", "snippet", href],
    queryFn: () => fetchText(href ?? ""),
    enabled: enabled && href !== null,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return { href, text };
}
