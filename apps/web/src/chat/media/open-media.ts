import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { MessagePlace } from "@/chat/messages/message-ui-store";
import { createStore, useStore } from "@/lib/storage/external-store";

interface OpenMedia {
  readonly index: number;
  readonly key: string;
}

const openMedia = createStore<OpenMedia | null>(null);

const mediaKey = (place: MessagePlace | null, files: readonly ChatFile[]) =>
  [place ?? "share", ...files.map((file) => file.id)].join(" ");

export function useOpenMedia(
  place: MessagePlace | null,
  files: readonly ChatFile[]
) {
  const key = mediaKey(place, files);
  const index = useStore(openMedia, (open) =>
    open?.key === key ? open.index : null
  );
  return {
    index,
    close: () => openMedia.set(null),
    open: (next: number) => openMedia.set({ index: next, key }),
  };
}
