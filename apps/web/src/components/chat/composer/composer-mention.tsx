import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerMentionIcon } from "@/components/chat/composer/composer-icons";
import { ComposerTool } from "@/components/chat/composer/composer-tool";

export function ComposerMention() {
  const { actions } = useComposer();
  return (
    <ComposerTool
      aria-label="Mention someone"
      onClick={() => actions.insertTrigger("@")}
    >
      <ComposerMentionIcon />
    </ComposerTool>
  );
}
