import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { SnippetDialog } from "@/components/chat/composer/toolbar/snippet-dialog";
import { useConversationComposer } from "@/components/chat/composer/variants/conversation-composer-context";

export function ComposerSnippet() {
  const { actions, state } = useComposer();
  const snippet = useConversationComposer();
  return (
    <DialogPresence value={state.dialog === "snippet"}>
      {() => (
        <SnippetDialog
          error={
            snippet.state.shareFailed ? "Couldn't share the snippet." : null
          }
          onClose={() => actions.openDialog("none")}
          onShare={snippet.actions.share}
          sharing={snippet.state.sharing}
        />
      )}
    </DialogPresence>
  );
}
