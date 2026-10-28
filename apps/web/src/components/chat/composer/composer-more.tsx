import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerMoreIcon } from "@/components/chat/composer/composer-icons";
import { ComposerTool } from "@/components/chat/composer/composer-tool";

export function ComposerMore() {
  const { actions } = useComposer();
  return (
    <ComposerTool aria-label="More" onClick={() => actions.openMenu("plus")}>
      <ComposerMoreIcon />
    </ComposerTool>
  );
}
