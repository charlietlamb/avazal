import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { createContext, type ReactNode, use, useState } from "react";
import type { AppAction, AppConfirm } from "@/chat/app-content/app-content";
import { speakerOf } from "@/chat/directory/chat-directory";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { useMessageTarget } from "@/components/chat/message/message-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

type ActionMode = "inline" | "provider" | "none";

export interface ActionScope {
  readonly failed: boolean;
  readonly mode: ActionMode;
  readonly pending: string | null;
  readonly run: (
    key: string,
    action: AppAction | null,
    confirm: AppConfirm | null
  ) => void;
}

const isOwnApp = (message: ChatMessage, ownAppId: string | null) =>
  ownAppId !== null &&
  message.author._tag === "App" &&
  message.author.appId === ownAppId;

const modeOf = (
  detached: boolean,
  own: boolean,
  linkOut: boolean
): ActionMode => {
  if (detached) {
    return "none";
  }
  if (own) {
    return "inline";
  }
  return linkOut ? "provider" : "none";
};

const ActionScopeContext = createContext<ActionScope | null>(null);

export type AppPress = (action: AppAction) => Promise<unknown>;

/* Messages the server never stores, such as Slack's private replies, press their buttons through the provider directly. */
export const AppPressContext = createContext<AppPress | null>(null);

interface Request {
  readonly action: AppAction | null;
  readonly confirm: AppConfirm;
  readonly key: string;
}

type ActionPhase =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Asking"; readonly request: Request }
  | { readonly _tag: "Pending"; readonly key: string }
  | { readonly _tag: "Failed" };

const IDLE: ActionPhase = { _tag: "Idle" };

function useActionState() {
  const { capabilities, ownAppId, operations, provider } = useChatDirectory();
  const target = useMessageTarget();
  const value = useMessageActions();
  const [phase, setPhase] = useState<ActionPhase>(IDLE);
  const press = use(AppPressContext);
  const message = target?.message ?? null;
  const mode =
    press === null
      ? modeOf(
          message === null || value === null,
          (operations?.appAction._tag === "Available" ||
            provider === "sandbox") &&
            message !== null &&
            isOwnApp(message, ownAppId),
          capabilities?.linkOut !== undefined && capabilities.linkOut !== null
        )
      : "inline";
  const perform = (key: string, action: AppAction | null) => {
    if (message === null || value === null) {
      return Promise.resolve();
    }
    if (mode === "provider") {
      value.actions.openInProvider(message);
      return Promise.resolve();
    }
    if (mode !== "inline" || action === null) {
      return Promise.resolve();
    }
    setPhase({ _tag: "Pending", key });
    return (press ?? ((next) => value.actions.runAction(message, next)))(
      action
    ).then(
      () => setPhase(IDLE),
      () => setPhase({ _tag: "Failed" })
    );
  };
  const scope: ActionScope = {
    failed: phase._tag === "Failed",
    mode,
    pending: phase._tag === "Pending" ? phase.key : null,
    run: (key, action, confirm) => {
      if (confirm === null || mode !== "inline") {
        perform(key, action);
        return;
      }
      setPhase({ _tag: "Asking", request: { key, action, confirm } });
    },
  };
  const dialog = (
    <DialogPresence value={phase._tag === "Asking" ? phase.request : null}>
      {(asking) => (
        <ConfirmDialog
          cancelLabel={asking.confirm.deny}
          confirmLabel={asking.confirm.confirm}
          description={asking.confirm.text}
          onClose={() =>
            setPhase((current) => (current._tag === "Asking" ? IDLE : current))
          }
          onConfirm={() => perform(asking.key, asking.action)}
          title={asking.confirm.title}
          tone={asking.confirm.danger ? "destructive" : "brand"}
        />
      )}
    </DialogPresence>
  );
  return { dialog, message, scope };
}

export function useActionScope(): ActionScope {
  const scope = use(ActionScopeContext);
  return (
    scope ?? {
      failed: false,
      mode: "none",
      pending: null,
      run: () => undefined,
    }
  );
}

export function ActionScopeProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { members } = useChatDirectory();
  const { dialog, message, scope } = useActionState();
  return (
    <ActionScopeContext value={scope}>
      {children}
      {scope.failed && message !== null ? (
        <p className="text-destructive text-xs">
          {speakerOf(message.author, members).name} didn't respond. Try again.
        </p>
      ) : null}
      {dialog}
    </ActionScopeContext>
  );
}
