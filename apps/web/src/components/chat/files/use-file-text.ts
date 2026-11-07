import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { useQuery } from "@tanstack/react-query";
import { fileTextQuery } from "@/chat/media/file-text-query";
import { useFileHref } from "@/components/chat/surfaces/file-image";

export function useFileText(file: ChatFile, enabled = true) {
  const href = useFileHref()(file, "full");
  const text = useQuery(fileTextQuery(href, enabled));
  return { href, text };
}
