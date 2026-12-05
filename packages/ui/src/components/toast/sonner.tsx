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

const PANEL_OFFSET = {
  top: 12,
  right: 12,
  bottom: "calc(12px + var(--toast-lift, 0px))",
  left: 12,
};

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
      className="toaster group max-[600px]:w-auto!"
      dir="ltr"
      expand={false}
      gap={8}
      id={PANEL_TOASTER}
      mobileOffset={PANEL_OFFSET}
      offset={PANEL_OFFSET}
      position="bottom-center"
      style={{ position: "absolute", "--width": "480px" }}
      theme={toasterTheme(theme)}
      toastOptions={{
        unstyled: true,
        classNames: {
          content: "min-w-0 grow",
          toast:
            "group/toast flex w-full max-[600px]:w-full! data-[expanded=false]:data-[front=false]:[--y:translateY(calc(var(--toasts-before)*-4px))]!",
        },
      }}
      visibleToasts={3}
    />
  );
}
