import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import type { ComposeTarget } from "@/mail/mail-search";
import type { MailView } from "@/mail/mail-view";

export type MailTarget =
  | MailView
  | { readonly thread: string | undefined }
  | { readonly compose: ComposeTarget | undefined };

const CLOSED = { thread: undefined, compose: undefined } as const;

export const patchSearch =
  (target: MailTarget) =>
  <Search extends object>(prev: Search) => {
    if ("tab" in target) {
      return {
        ...prev,
        ...CLOSED,
        tab: target.tab,
        label: undefined,
        folder: undefined,
      };
    }
    if ("label" in target) {
      return { ...prev, ...CLOSED, label: target.label, folder: undefined };
    }
    if ("folder" in target) {
      return { ...prev, ...CLOSED, folder: target.folder, label: undefined };
    }
    if ("compose" in target) {
      return { ...prev, compose: target.compose, thread: undefined };
    }
    return { ...prev, thread: target.thread, compose: undefined };
  };

const patchAll =
  (targets: readonly MailTarget[]) =>
  <Search extends object>(prev: Search) =>
    targets.reduce<object>(
      (search, target) => patchSearch(target)(search),
      prev
    );

export function useMailNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (...targets: readonly MailTarget[]) =>
      navigate({ to: ".", search: patchAll(targets) }),
    [navigate]
  );
}
