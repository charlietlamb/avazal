import {
  startingAgent,
  useComposerAgentContext,
} from "@/components/chat/composer/agent/composer-agent-context";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { ComposerMoreIcon } from "@/components/chat/composer/frame/composer-icons";
import { ComposerTool } from "@/components/chat/composer/toolbar/composer-tool";

export function ComposerMore() {
  const { actions } = useComposer();
  if (startingAgent(useComposerAgentContext())) {
    return null;
  }
  return (
    <ComposerTool aria-label="More" onClick={() => actions.openMenu("plus")}>
      <ComposerMoreIcon />
    </ComposerTool>
  );
}
