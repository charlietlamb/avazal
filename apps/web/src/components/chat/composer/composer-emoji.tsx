import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerEmojiIcon } from "@/components/chat/composer/composer-icons";
import { ComposerTool } from "@/components/chat/composer/composer-tool";

export function ComposerEmoji() {
  const { actions } = useComposer();
  return (
    <ComposerTool aria-label="Emoji" onClick={() => actions.insertTrigger(":")}>
      <ComposerEmojiIcon />
    </ComposerTool>
  );
}
