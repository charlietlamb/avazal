import type { Speaker } from "@/chat/directory/chat-directory";

export const speakerOf = (
  name: string,
  image: string | null = null
): Speaker => ({
  emoji: null,
  id: name,
  imageUrl: image,
  isApp: false,
  name,
});
