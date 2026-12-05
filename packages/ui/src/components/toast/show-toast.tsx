import { Kbd } from "@avazal/ui/components/kbd";
import { Toast } from "@avazal/ui/components/toast/toast";
import { ToastCloseIcon } from "@avazal/ui/components/toast/toast-icons";
import {
  TOAST_VARIANTS,
  type ToastVariant,
} from "@avazal/ui/components/toast/toast-variant-icon";
import {
  dismissThen,
  panelToasts,
} from "@avazal/ui/lib/notifications/panel-toasts";
import {
  ACTION_MS,
  STICKY,
} from "@avazal/ui/lib/notifications/toast-durations";
import type { ReactElement } from "react";

const SHORTCUT_KEYS = { enter: "↵", undo: "Z" } as const;

export interface ToastAction {
  readonly label: string;
  readonly run: () => void;
  readonly shortcut?: keyof typeof SHORTCUT_KEYS;
}

export interface ToastOptions {
  readonly action?: ToastAction;
  readonly detail?: string;
  readonly duration?: number;
  readonly icon?: ReactElement;
  readonly id: string;
  readonly title: string;
}

const defaultDuration = (variant: ToastVariant, action?: ToastAction) => {
  const { duration } = TOAST_VARIANTS[variant];
  return action === undefined || duration === STICKY ? duration : ACTION_MS;
};

const show =
  (variant: ToastVariant) =>
  ({
    action,
    detail,
    duration = defaultDuration(variant, action),
    icon,
    id,
    title,
  }: ToastOptions) => {
    const run = action && dismissThen(id, action.run);
    const dismissible = duration === STICKY && variant !== "loading";
    panelToasts.show(
      {
        enter: action?.shortcut === "enter" ? run : undefined,
        id,
        render: () => (
          <Toast.Body variant={TOAST_VARIANTS[variant].role}>
            <Toast.VariantIcon icon={icon} variant={variant} />
            <Toast.Lines detail={detail} title={title} />
            {action === undefined ? null : (
              <Toast.Action onClick={run}>
                {action.label}
                {action.shortcut === undefined ? null : (
                  <Kbd>{SHORTCUT_KEYS[action.shortcut]}</Kbd>
                )}
              </Toast.Action>
            )}
            {dismissible ? (
              <Toast.Dismiss onClick={() => panelToasts.dismiss(id)}>
                <ToastCloseIcon />
              </Toast.Dismiss>
            ) : null}
          </Toast.Body>
        ),
        undo:
          action?.shortcut === "undo" && run !== undefined
            ? { run, until: Date.now() + duration }
            : null,
      },
      duration
    );
  };

export const toast = {
  dismiss: panelToasts.dismiss,
  error: show("error"),
  info: show("info"),
  loading: show("loading"),
  success: show("success"),
};
