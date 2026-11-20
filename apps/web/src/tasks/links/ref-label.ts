import type { useRefName } from "@/components/tasks/messages/message-refs";

export const refLabel = ({ glyph, name }: ReturnType<typeof useRefName>) =>
  glyph === "hash" ? `#${name}` : name;
