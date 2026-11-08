import { themeMode } from "@avazal/ui/lib/theme/themes";
import { useTheme } from "next-themes";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  type EmailTheme,
  type EmailView,
  emailDocument,
} from "@/mail/email/email-html";

const ignoreChanges = () => () => undefined;

const INITIAL_VIEW: EmailView = { original: false, showQuoted: false };

const cssVariable = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const currentTheme = (): EmailTheme => ({
  ink: cssVariable("--ink-body"),
  link: cssVariable("--ink"),
  muted: cssVariable("--ink-ghost"),
  quiet: cssVariable("--ink-muted"),
  fontFamily: getComputedStyle(document.body).fontFamily,
});

export type EmailDocumentState = ReturnType<typeof useEmailDocument>;

export function useEmailDocument(html: string | null) {
  const [view, setView] = useState(INITIAL_VIEW);
  const { resolvedTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    ignoreChanges,
    () => true,
    () => false
  );
  const email = useMemo(
    () =>
      html === null || !hydrated
        ? null
        : emailDocument(
            html,
            view,
            currentTheme(),
            themeMode(resolvedTheme) === "dark"
          ),
    [html, view, resolvedTheme, hydrated]
  );
  return {
    email,
    view,
    toggleQuoted: () =>
      setView((current) => ({ ...current, showQuoted: !current.showQuoted })),
    toggleOriginal: () =>
      setView((current) => ({ ...current, original: !current.original })),
  };
}
