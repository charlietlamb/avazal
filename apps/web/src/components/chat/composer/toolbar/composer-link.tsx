import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { LinkDialog } from "@/components/chat/composer/toolbar/link-dialog";

export function ComposerLink() {
  const { actions, state } = useComposer();
  return (
    <DialogPresence value={state.dialog === "link"}>
      {() => (
        <LinkDialog
          onClose={() => actions.openDialog("none")}
          onSave={actions.addLink}
          text={state.linkText}
        />
      )}
    </DialogPresence>
  );
}
