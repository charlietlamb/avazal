import { ToastAction } from "@avazal/ui/components/toast/toast-action";
import { ToastBody } from "@avazal/ui/components/toast/toast-body";
import { ToastDetail } from "@avazal/ui/components/toast/toast-detail";
import { ToastDismiss } from "@avazal/ui/components/toast/toast-dismiss";
import { ToastIcon } from "@avazal/ui/components/toast/toast-icon";
import { ToastLines } from "@avazal/ui/components/toast/toast-lines";
import { ToastRoot } from "@avazal/ui/components/toast/toast-root";
import { ToastText } from "@avazal/ui/components/toast/toast-text";
import { ToastTitle } from "@avazal/ui/components/toast/toast-title";
import { ToastVariantIcon } from "@avazal/ui/components/toast/toast-variant-icon";

export const Toast = Object.assign(ToastRoot, {
  Action: ToastAction,
  Body: ToastBody,
  Detail: ToastDetail,
  Dismiss: ToastDismiss,
  Icon: ToastIcon,
  Lines: ToastLines,
  Text: ToastText,
  Title: ToastTitle,
  VariantIcon: ToastVariantIcon,
});
