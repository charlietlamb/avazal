import { useComposer } from "@/components/chat/composer/composer-context";
import { LinkDialog } from "@/components/chat/composer/link-dialog";

export function ComposerLink() {
  const { actions, state } = useComposer();
  if (state.dialog !== "link") {
    return null;
  }
  return (
    <LinkDialog
      onClose={() => actions.openDialog("none")}
      onSave={actions.addLink}
      text={state.linkText}
    />
  );
}
