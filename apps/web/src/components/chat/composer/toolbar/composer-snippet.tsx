import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { SnippetDialog } from "@/components/chat/composer/toolbar/snippet-dialog";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";

export function ComposerSnippet() {
  const { actions, state } = useComposer();
  const snippet = useConversationComposer();
  if (state.dialog !== "snippet") {
    return null;
  }
  return (
    <SnippetDialog
      error={snippet.state.shareFailed ? "Couldn't share the snippet." : null}
      onClose={() => actions.openDialog("none")}
      onShare={snippet.actions.share}
      open
      sharing={snippet.state.sharing}
    />
  );
}
