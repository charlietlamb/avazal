import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { ToastIcon } from "@avazal/ui/components/toast/toast-icon";
import {
  ToastAlertIcon,
  ToastInfoIcon,
} from "@avazal/ui/components/toast/toast-icons";
import { STICKY } from "@avazal/ui/lib/notifications/toast-durations";
import type { ToastIconTone } from "@avazal/ui/lib/notifications/toast-styles";
import { SPIN } from "@avazal/ui/lib/utils";
import { CircleNotchIcon } from "@phosphor-icons/react";
import type { ReactElement } from "react";

interface ToastVariantStyle {
  readonly duration: number;
  readonly icon: ReactElement;
  readonly role: "alert" | "status";
  readonly spin: boolean;
  readonly tone: ToastIconTone;
}

export const TOAST_VARIANTS = {
  success: {
    duration: 3000,
    icon: <CheckIcon />,
    role: "status",
    spin: false,
    tone: "muted",
  },
  info: {
    duration: 5000,
    icon: <ToastInfoIcon />,
    role: "status",
    spin: false,
    tone: "ink",
  },
  error: {
    duration: STICKY,
    icon: <ToastAlertIcon />,
    role: "alert",
    spin: false,
    tone: "destructive",
  },
  loading: {
    duration: STICKY,
    icon: <CircleNotchIcon />,
    role: "status",
    spin: true,
    tone: "muted",
  },
} satisfies Record<string, ToastVariantStyle>;

export type ToastVariant = keyof typeof TOAST_VARIANTS;

export function ToastVariantIcon({
  icon,
  variant,
}: {
  readonly icon?: ReactElement;
  readonly variant: ToastVariant;
}) {
  const style: ToastVariantStyle = TOAST_VARIANTS[variant];
  return (
    <ToastIcon
      className={style.spin ? SPIN : undefined}
      render={icon ?? style.icon}
      tone={style.tone}
    />
  );
}
