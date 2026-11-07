import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { LinkDialog } from "@/components/chat/composer/toolbar/link-dialog";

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
