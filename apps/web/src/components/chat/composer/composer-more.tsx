import { DotsIcon } from "@/components/chat/chat-icons";
import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerTool } from "@/components/chat/composer/composer-tool";

export function ComposerMore() {
  const { actions } = useComposer();
  return (
    <ComposerTool aria-label="More" onClick={() => actions.openMenu("plus")}>
      <DotsIcon />
    </ComposerTool>
  );
}
