import type { GrantId } from "@avazal/schema/access/ids";
import type { Level } from "@avazal/schema/access/level";
import type { Grantee, ShareableRef } from "@avazal/schema/access/object-ref";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { KeyboardEvent } from "react";
import { type ShareCandidates, useShareBackend } from "@/access/share-api";
import { candidatesQuery, grantsQuery } from "@/access/share-queries";
import {
  type Recipient,
  type RecipientOption,
  recipientOptions,
} from "@/access/share-recipients";
import { useListCursor } from "@/chat/commands/use-list-cursor";
import { INLINE_ERRORS } from "@/errors/error-policy";

type AccessChange =
  | { readonly kind: "level"; readonly to: Grantee; readonly level: Level }
  | { readonly kind: "remove"; readonly grantId: GrantId };

const NO_CANDIDATES: ShareCandidates = {
  me: null,
  organization: { name: "", size: 0 },
  people: [],
  channels: [],
};

export const postsCard = (recipient: Recipient | null) =>
  recipient?.to._tag === "Conversation";

export const useShareDialog = ({
  onClose,
  shareRef,
}: {
  readonly onClose: () => void;
  readonly shareRef: ShareableRef;
}) => {
  const backend = useShareBackend();
  const client = useQueryClient();
  const grantsOptions = grantsQuery(backend, shareRef);
  const grants = useQuery(grantsOptions);
  const candidates = useQuery(candidatesQuery(backend));
  const cursor = useListCursor();
  const refresh = () =>
    client.invalidateQueries({ queryKey: grantsOptions.queryKey });
  const share = useMutation({
    meta: INLINE_ERRORS,
    retry: false,
    mutationFn: backend.share,
    onSettled: refresh,
  });
  const change = useMutation({
    meta: INLINE_ERRORS,
    retry: false,
    mutationFn: async (next: AccessChange) => {
      if (next.kind === "remove") {
        return backend.revoke(next.grantId);
      }
      await backend.share({
        ref: shareRef,
        to: next.to,
        level: next.level,
        card: false,
      });
    },
    onSettled: refresh,
  });
  const form = useAppForm({
    defaultValues: {
      recipient: null as Recipient | null,
      level: "view" as Level,
      card: true,
    },
    onSubmit: ({ value }) => {
      if (value.recipient === null || share.isPending) {
        return;
      }
      return share
        .mutateAsync({
          ref: shareRef,
          to: value.recipient.to,
          level: value.level,
          card: postsCard(value.recipient) && value.card,
        })
        .then(onClose)
        .catch(() => undefined);
    },
  });
  const recipient = useStore(form.store, (state) => state.values.recipient);
  const directory = candidates.data ?? NO_CANDIDATES;
  const options = recipientOptions(
    cursor.query,
    directory,
    grants.data?.grants ?? []
  );
  const pickable = options.filter((option) => !option.granted);
  const active = pickable[Math.min(cursor.active, pickable.length - 1)];
  const choose = (option: RecipientOption) => {
    if (option.granted) {
      return;
    }
    form.setFieldValue("recipient", option.recipient);
    share.reset();
    cursor.setQuery("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (cursor.onKey(event.key, pickable.length)) {
      event.preventDefault();
      return;
    }
    if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      if (active !== undefined) {
        choose(active);
      }
      return;
    }
    if (event.key === "Escape" && cursor.query !== "") {
      event.preventDefault();
      event.stopPropagation();
      cursor.setQuery("");
      return;
    }
    if (event.key === "Backspace" && cursor.query === "" && recipient) {
      form.setFieldValue("recipient", null);
    }
  };
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return {
    state: {
      active,
      candidates,
      directory,
      grants,
      options,
      query: cursor.query,
      recipient,
    },
    actions: {
      change: change.mutate,
      choose,
      onKeyDown,
      setQuery: cursor.setQuery,
      submit,
    },
    meta: { change, form, onClose, share, shareRef },
  };
};

export type ShareDialogValue = ReturnType<typeof useShareDialog>;
