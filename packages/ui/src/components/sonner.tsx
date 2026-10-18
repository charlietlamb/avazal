import { cn, SPIN } from "@avazal/ui/lib/utils";
import {
  CheckCircleIcon,
  InfoIcon,
  SpinnerIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import "@avazal/ui/lib/css-variables";
import { Toaster as Sonner, type ToasterProps } from "sonner";

type ToasterTheme = NonNullable<ToasterProps["theme"]>;

const isToasterTheme = (value: string | undefined): value is ToasterTheme =>
  value === "dark" || value === "light" || value === "system";

export function Toaster({ ...props }: ToasterProps) {
  const { theme } = useTheme();

  return (
    <Sonner
      className="toaster group"
      icons={{
        success: <CheckCircleIcon className="size-4" weight="fill" />,
        info: <InfoIcon className="size-4" weight="fill" />,
        warning: <WarningIcon className="size-4" weight="fill" />,
        error: (
          <XCircleIcon className="size-4 text-destructive" weight="fill" />
        ),
        loading: <SpinnerIcon className={cn("size-4", SPIN)} />,
      }}
      position="top-center"
      style={{
        "--normal-bg": "var(--popover)",
        "--normal-text": "var(--popover-foreground)",
        "--normal-border": "var(--border)",
        "--border-radius": "var(--radius-lg)",
      }}
      theme={isToasterTheme(theme) ? theme : "system"}
      {...props}
    />
  );
}
