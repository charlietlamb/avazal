import geistFont from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import { useTheme } from "next-themes";
import { useMemo, useState } from "react";
import {
  type EmailTheme,
  type EmailView,
  emailDocument,
} from "@/mail/email-html";

const INITIAL_VIEW: EmailView = { showImages: false, showQuoted: false };

const cssVariable = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const currentTheme = (): EmailTheme => ({
  ink: cssVariable("--ink-body"),
  link: cssVariable("--ink"),
  muted: cssVariable("--ink-ghost"),
  quiet: cssVariable("--ink-muted"),
  fontUrl: new URL(geistFont, window.location.href).href,
});

export function useEmailDocument(html: string) {
  const [view, setView] = useState(INITIAL_VIEW);
  const dark = useTheme().resolvedTheme === "dark";
  const email = useMemo(
    () =>
      typeof window === "undefined"
        ? null
        : emailDocument(html, view, currentTheme(), dark),
    [html, view, dark]
  );
  return {
    email,
    view,
    showImages: () => setView((current) => ({ ...current, showImages: true })),
    toggleQuoted: () =>
      setView((current) => ({ ...current, showQuoted: !current.showQuoted })),
  };
}
