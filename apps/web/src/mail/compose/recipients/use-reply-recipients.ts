import type { DraftRecipients } from "@avazal/schema/mail/ai";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";
import { cachedSuggestions } from "@/contacts/contacts-queries";
import { commitTyped, type RecipientPlan } from "@/mail/compose/compose-send";
import { recipientNames } from "@/mail/compose/recipients/addresses";
import {
  hasReplyChoice,
  type ReplyMode,
  recipientsFor,
  replyModeOf,
} from "@/mail/compose/recipients/reply-mode";

export const REPLY_ROWS = ["to", "cc"] as const;
export type ReplyRow = (typeof REPLY_ROWS)[number];

interface ReplyRecipientValues extends DraftRecipients {
  readonly typed: Readonly<Record<ReplyRow, string>>;
}

const NO_TYPED: ReplyRecipientValues["typed"] = { to: "", cc: "" };

const listsOf = ({ to, cc }: DraftRecipients): DraftRecipients => ({ to, cc });

const isListField = (name: string): name is ReplyRow =>
  name === "to" || name === "cc";

export function useReplyRecipients({
  initial,
  onChange,
}: {
  readonly initial: DraftRecipients;
  readonly onChange: (recipients: DraftRecipients) => void;
}) {
  const queryClient = useQueryClient();
  const [full] = useState(() => listsOf(initial));
  const inputs = useRef<Partial<Record<ReplyRow, HTMLInputElement>>>({});
  const changed = useRef(onChange);
  useLayoutEffect(() => {
    changed.current = onChange;
  }, [onChange]);
  const defaultValues: ReplyRecipientValues = {
    ...listsOf(initial),
    typed: NO_TYPED,
  };
  const form = useAppForm({
    defaultValues,
    listeners: {
      onChange: ({ fieldApi, formApi }) => {
        if (isListField(fieldApi.name)) {
          changed.current(listsOf(formApi.state.values));
        }
      },
    },
  });

  const summary = useStore(
    form.store,
    ({ values }) => `to ${recipientNames([...values.to, ...values.cc])}`
  );
  const mode = useStore(form.store, ({ values }) =>
    replyModeOf(listsOf(values))
  );
  const choose = (next: ReplyMode) => {
    const lists = recipientsFor(next, full);
    for (const row of REPLY_ROWS) {
      form.setFieldValue(row, lists[row]);
    }
    changed.current(lists);
  };

  const commit = (): RecipientPlan<ReplyRow> => {
    const values = form.state.values;
    const plan = commitTyped(
      REPLY_ROWS,
      listsOf(values),
      values.typed,
      cachedSuggestions(
        queryClient,
        REPLY_ROWS.map((row) => values.typed[row])
      )
    );
    if (plan.kind === "blocked") {
      inputs.current[plan.row]?.focus();
      return plan;
    }
    form.setFieldValue("typed", NO_TYPED);
    for (const row of REPLY_ROWS) {
      form.setFieldValue(row, plan.lists[row]);
    }
    return plan;
  };

  return {
    canChoose: hasReplyChoice(full),
    choose,
    commit,
    current: () => listsOf(form.state.values),
    form,
    inputs,
    mode,
    summary,
  };
}

export type ReplyRecipientsField = ReturnType<typeof useReplyRecipients>;
