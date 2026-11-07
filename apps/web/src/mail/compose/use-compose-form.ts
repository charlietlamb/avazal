import type { ComposeCreate, ComposeDraft } from "@avazal/schema/mail/ai";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useImperativeHandle, useRef, useState } from "react";
import { cachedSuggestions } from "@/contacts/contacts-queries";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { composeProblem } from "@/mail/api/compose-api";
import type { AttachmentInput } from "@/mail/compose/compose-attachments";
import { composeDelivery } from "@/mail/compose/compose-delivery";
import {
  type ComposeInput,
  composeInput,
  EMPTY_COMPOSE,
} from "@/mail/compose/compose-saver";
import {
  type ComposeValues,
  composeFields,
  NO_TYPED,
  planSend,
  RECIPIENT_ROWS,
  type RecipientRow,
} from "@/mail/compose/compose-send";
import { useComposeAttachments } from "@/mail/compose/use-compose-attachments";
import { useComposeSaver } from "@/mail/compose/use-compose-saver";
import {
  composeSendersQuery,
  inboxQuery,
  refreshMail,
} from "@/mail/data/mail-queries";
import { TAB_ORDER } from "@/mail/inbox/tabs";
import { SEND_FAILED, sendErrorsWith } from "@/mail/sending/send-errors";
import { useGatedSend } from "@/mail/sending/use-gated-send";
import type { SendCheckSource } from "@/mail/sending/use-send-gate";
import { useMailNavigate } from "@/mail/state/mail-navigation";
import { useDraftEditor, useMailUiDispatch } from "@/mail/state/use-mail-ui";

type CopyRow = Exclude<RecipientRow, "to">;

const NO_ATTACHMENTS: readonly AttachmentInput[] = [];

const COMPOSE_SEND_ERRORS = sendErrorsWith(
  "InvalidSender",
  "InvalidSendTime",
  "NoMailbox"
);

export const hasRecipient = (values: ComposeValues) =>
  RECIPIENT_ROWS.some(
    (row) => values[row].length > 0 || values.typed[row].trim() !== ""
  );

const fieldsOf = (source: ComposeDraft | ComposeCreate | null): ComposeInput =>
  source ? composeInput(source) : EMPTY_COMPOSE;

export function useComposeForm(
  draft: ComposeDraft | null,
  prefill: ComposeCreate | null = null
) {
  const source = draft ?? prefill;
  const queryClient = useQueryClient();
  const navigate = useMailNavigate();
  const dispatch = useMailUiDispatch();
  const editor = useDraftEditor();
  const inputs = useRef<Partial<Record<RecipientRow, HTMLInputElement>>>({});
  const body = useRef<HTMLTextAreaElement>(null);
  const [shown, setShown] = useState<Record<CopyRow, boolean>>({
    cc: (source?.cc.length ?? 0) > 0,
    bcc: (source?.bcc.length ?? 0) > 0,
  });
  useQueries({ queries: TAB_ORDER.map((tab) => inboxQuery({ tab })) });
  const senders = useQuery(composeSendersQuery(source?.accountId));

  const saver = useComposeSaver({
    draft,
    onError: (error) =>
      gated.setNotice(composeProblem(error) ?? "Couldn't save this draft."),
    prefill,
  });

  const composeCheck = (values: ComposeValues): SendCheckSource | null => {
    if (!hasRecipient(values)) {
      return null;
    }
    const fields = composeFields(values);
    return {
      key: JSON.stringify(fields),
      request: async () => {
        const id = await saver.flush(fields);
        return id === null
          ? null
          : { _tag: "compose", composeId: id, timeZone: browserTimeZone() };
      },
    };
  };

  const defaultValues = {
    ...fieldsOf(source),
    typed: NO_TYPED,
  } as ComposeValues;
  const gated = useGatedSend({
    failureNotice: (error) => composeProblem(error) ?? SEND_FAILED,
    initial: () => composeCheck(defaultValues),
    meta: COMPOSE_SEND_ERRORS,
    onSent: () => {
      saver.close();
      refreshMail(queryClient);
      navigate({ compose: undefined }).then(() =>
        dispatch({ type: "composeClosed" })
      );
    },
    prepare: (fields: ComposeInput) => composeDelivery(saver, fields),
  });

  const form = useAppForm({
    defaultValues,
    listeners: {
      onChange: ({ formApi }) => {
        gated.setNotice(null);
        saver.schedule(composeFields(formApi.state.values));
        gated.watch(composeCheck(formApi.state.values));
      },
    },
  });

  const attached = useStore(
    form.store,
    (state) => state.values.attachments ?? NO_ATTACHMENTS
  );
  const attachments = useComposeAttachments({
    attached,
    onAttached: (change) => {
      form.setFieldValue(
        "attachments",
        change(form.getFieldValue("attachments") ?? [])
      );
      saver.schedule(composeFields(form.state.values));
    },
  });

  const submit = (sendAt: Date | undefined) => {
    if (!gated.ready(attachments.uploading)) {
      return;
    }
    const plan = planSend(
      form.state.values,
      cachedSuggestions(
        queryClient,
        RECIPIENT_ROWS.map((row) => form.state.values.typed[row])
      )
    );
    if (plan.kind === "blocked") {
      gated.setNotice(plan.message);
      inputs.current[plan.row]?.focus();
      return;
    }
    for (const row of RECIPIENT_ROWS) {
      form.setFieldValue(row, plan.fields[row]);
    }
    form.setFieldValue("typed", NO_TYPED);
    gated.send.mutate({ payload: plan.fields, sendAt });
  };

  const attemptSend = () => submit(undefined);

  const discard = () => {
    saver.discard().finally(() => refreshMail(queryClient));
    navigate({ compose: undefined });
  };

  useImperativeHandle(editor, () => ({
    canSend: () => !gated.send.isPending && hasRecipient(form.state.values),
    discard,
    fillGap: () => undefined,
    focus: () => body.current?.focus(),
    gapPending: () => false,
    nextGap: () => undefined,
    schedule: (at: Date) => submit(at),
    send: attemptSend,
    write: (text: string) => form.setFieldValue("body", text),
  }));

  return {
    attachments,
    attemptSend,
    body,
    discard,
    form,
    inputs,
    notice: gated.notice,
    aliases: senders.data?.aliases,
    scheduleSend: (at: Date) => submit(at),
    sendDialog: gated.dialog,
    sendIssues: gated.issues,
    sending: gated.send.isPending,
    shown,
    toggle: (row: CopyRow) =>
      setShown((current) => ({ ...current, [row]: !current[row] })),
  };
}
