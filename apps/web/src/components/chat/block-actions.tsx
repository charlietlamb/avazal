import type { ChatMessage } from "@avazal/schema/chat-message";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { cn, SPIN } from "@avazal/ui/lib/utils";
import { CircleNotchIcon } from "@phosphor-icons/react";
import { createContext, type ReactNode, use, useState } from "react";
import type { AppAction, AppConfirm } from "@/chat/app-content/app-content";
import { speakerOf } from "@/chat/chat-directory";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useMessageTarget } from "@/components/chat/message/message-context";
import { useMessageActions } from "@/components/chat/message-actions-context";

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

interface Request {
  readonly action: AppAction | null;
  readonly confirm: AppConfirm;
  readonly key: string;
}

function useActionState() {
  const { capabilities, ownAppId, operations, provider } = useChatDirectory();
  const target = useMessageTarget();
  const value = useMessageActions();
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<Request | null>(null);
  const message = target?.message ?? null;
  const mode = modeOf(
    message === null || value === null,
    (operations?.appAction._tag === "Available" || provider === "sandbox") &&
      message !== null &&
      isOwnApp(message, ownAppId),
    capabilities?.linkOut !== undefined && capabilities.linkOut !== null
  );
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
    setPending(key);
    setFailed(false);
    return value.actions
      .runAction(message, action)
      .then(
        () => undefined,
        () => setFailed(true)
      )
      .finally(() => setPending(null));
  };
  const scope: ActionScope = {
    failed,
    mode,
    pending,
    run: (key, action, confirm) => {
      if (confirm === null || mode !== "inline") {
        perform(key, action);
        return;
      }
      setAsking({ key, action, confirm });
    },
  };
  const dialog =
    asking === null ? null : (
      <ConfirmDialog
        cancelLabel={asking.confirm.deny}
        confirmLabel={asking.confirm.confirm}
        description={asking.confirm.text}
        destructive={asking.confirm.danger}
        onClose={() => setAsking(null)}
        onConfirm={() => perform(asking.key, asking.action)}
        open
        title={asking.confirm.title}
      />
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

export function ActionSpinner() {
  return <CircleNotchIcon className={cn("size-2.5", SPIN)} weight="bold" />;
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
