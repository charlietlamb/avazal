import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { runImageOf } from "@/agents/run-image";
import { fileTitle, isImageFile } from "@/chat/media/file-kinds";
import { useFileHref } from "@/components/chat/surfaces/file-image";

const fetched = async (href: string | null, name: string) => {
  if (href === null) {
    return null;
  }
  const response = await fetch(href).catch(() => null);
  return response?.ok ? runImageOf(await response.blob(), name) : null;
};

export function useChatImages() {
  const hrefOf = useFileHref();
  return async (files: readonly ChatFile[]) =>
    (
      await Promise.all(
        files
          .filter(isImageFile)
          .map((file) => fetched(hrefOf(file, "full"), fileTitle(file)))
      )
    ).filter((image) => image !== null);
}
