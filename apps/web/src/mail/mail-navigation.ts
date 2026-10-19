import type { Tab } from "@avazal/schema/mail-ai";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";

export type MailTarget =
  | { readonly tab: Tab }
  | { readonly thread: string | undefined };

export const patchSearch =
  (target: MailTarget) =>
  <Search extends object>(prev: Search) =>
    "tab" in target
      ? { ...prev, tab: target.tab, thread: undefined }
      : { ...prev, thread: target.thread };

export function useMailNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (target: MailTarget) => navigate({ to: ".", search: patchSearch(target) }),
    [navigate]
  );
}
