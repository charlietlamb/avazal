import type { ReactNode } from "react";
import { useComposer } from "@/components/chat/composer/frame/composer-context";
import { SendButton } from "@/components/chat/composer/toolbar/send-button";

export function ComposerSubmit({
  children,
}: {
  readonly children?: ReactNode;
}) {
  const { actions, state } = useComposer();
  return (
    <SendButton
      keys="mod+enter"
      label="Send"
      onSubmit={actions.submit}
      ready={state.ready}
    >
      {children}
    </SendButton>
  );
}
