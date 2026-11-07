import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import type { ComposeTarget } from "@/mail/data/mail-search";
import type { MailView } from "@/mail/state/mail-view";

export type MailTarget =
  | MailView
  | { readonly thread: string | undefined }
  | { readonly compose: ComposeTarget | undefined }
  | { readonly send: OutboxId | undefined };

const CLOSED = {
  thread: undefined,
  compose: undefined,
  send: undefined,
} as const;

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
    if ("scheduled" in target) {
      return { ...prev, ...CLOSED, folder: "scheduled", label: undefined };
    }
    if ("compose" in target) {
      return { ...prev, ...CLOSED, compose: target.compose };
    }
    if ("send" in target) {
      return { ...prev, ...CLOSED, send: target.send };
    }
    return { ...prev, ...CLOSED, thread: target.thread };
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
