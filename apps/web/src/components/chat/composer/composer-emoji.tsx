import { EmojiIcon } from "@/components/chat/chat-icons";
import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerTool } from "@/components/chat/composer/composer-tool";

export function ComposerEmoji() {
  const { actions } = useComposer();
  return (
    <ComposerTool aria-label="Emoji" onClick={() => actions.insertTrigger(":")}>
      <EmojiIcon />
    </ComposerTool>
  );
}
