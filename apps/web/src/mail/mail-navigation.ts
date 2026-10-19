import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import type { MailView } from "@/mail/mail-view";

export type MailTarget = MailView | { readonly thread: string | undefined };

export const patchSearch =
  (target: MailTarget) =>
  <Search extends object>(prev: Search) => {
    if ("tab" in target) {
      return { ...prev, tab: target.tab, label: undefined, thread: undefined };
    }
    if ("label" in target) {
      return { ...prev, label: target.label, thread: undefined };
    }
    return { ...prev, thread: target.thread };
  };

export function useMailNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (target: MailTarget) => navigate({ to: ".", search: patchSearch(target) }),
    [navigate]
  );
}
