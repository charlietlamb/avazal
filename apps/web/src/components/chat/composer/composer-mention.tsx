import { MentionIcon } from "@/components/chat/chat-icons";
import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerTool } from "@/components/chat/composer/composer-tool";

export function ComposerMention() {
  const { actions } = useComposer();
  return (
    <ComposerTool
      aria-label="Mention someone"
      onClick={() => actions.insertTrigger("@")}
    >
      <MentionIcon />
    </ComposerTool>
  );
}
