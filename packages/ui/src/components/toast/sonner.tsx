import { cn, SPIN } from "@avazal/ui/lib/utils";
import {
  CheckCircleIcon,
  InfoIcon,
  SpinnerIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "@avazal/ui/lib/theme/css-variables";
import {
  PANEL_TOASTER,
  panelToasterMounted,
} from "@avazal/ui/lib/notifications/notify";
import { useToastHost } from "@avazal/ui/lib/notifications/toast-host";
import { themeMode } from "@avazal/ui/lib/theme/themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

type ToasterTheme = NonNullable<ToasterProps["theme"]>;

const toasterTheme = (theme: string | undefined): ToasterTheme =>
  theme === undefined || theme === "system" ? "system" : themeMode(theme);

const ICON = "size-4";

export function Toaster({ ...props }: ToasterProps) {
  const { theme } = useTheme();

  return (
    <Sonner
      className="toaster group"
      dir="ltr"
      gap={8}
      icons={{
        success: <CheckCircleIcon className={ICON} weight="fill" />,
        info: <InfoIcon className={ICON} weight="fill" />,
        warning: <WarningIcon className={ICON} weight="fill" />,
        error: (
          <XCircleIcon
            className={cn(ICON, "text-destructive/80")}
            weight="fill"
          />
        ),
        loading: <SpinnerIcon className={cn(ICON, SPIN)} />,
      }}
      offset={{
        bottom: "calc(var(--composer-height, 0px) + 16px)",
        right: 16,
      }}
      position="bottom-right"
      style={{ "--width": "320px" }}
      theme={toasterTheme(theme)}
      toastOptions={{
        duration: 6000,
        unstyled: true,
        classNames: {
          toast:
            "flex w-(--width) items-start gap-2.5 overflow-hidden rounded-lg bg-panel px-3 py-2.5 font-sans text-ink shadow-(--shadow-popover)",
          icon: "mt-px flex shrink-0 items-center text-ink-muted",
          content: "flex min-w-0 flex-1 flex-col gap-0.5",
          title: "font-medium text-label text-ink leading-4.5",
          description: "whitespace-pre-line text-xs text-ink-muted! leading-4",
          actionButton:
            "-my-0.5 h-6 shrink-0 cursor-pointer self-center rounded-sm px-2 font-medium text-xs text-brand-text transition-colors hover:bg-brand/8 focus-visible:outline-2 focus-visible:outline-ring",
        },
      }}
      {...props}
    />
  );
}

const createContents = () => {
  const element = document.createElement("div");
  element.className = "contents";
  return element;
};

export const PanelToaster = memo(function PanelToaster() {
  const { theme } = useTheme();
  const host = useToastHost();
  const anchor = useRef<HTMLDivElement>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const element = createContents();
    setContainer(element);
    return () => element.remove();
  }, []);

  useLayoutEffect(() => {
    if (container !== null) {
      (host ?? anchor.current)?.append(container);
    }
  }, [container, host]);

  return (
    <div className="contents" ref={anchor}>
      {container === null
        ? null
        : createPortal(<PanelSonner theme={theme} />, container)}
    </div>
  );
});

function PanelSonner({ theme }: { readonly theme: string | undefined }) {
  useEffect(panelToasterMounted, []);
  return (
    <Sonner
      className="toaster group"
      dir="ltr"
      expand={false}
      gap={8}
      id={PANEL_TOASTER}
      offset={12}
      position="bottom-center"
      style={{ position: "absolute", "--width": "480px" }}
      theme={toasterTheme(theme)}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group/toast flex w-full data-[expanded=false]:data-[front=false]:[--y:translateY(calc(var(--toasts-before)*-4px))]!",
        },
      }}
      visibleToasts={3}
    />
  );
}
