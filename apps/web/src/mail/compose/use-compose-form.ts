import type { ComposeCreate, ComposeDraft } from "@avazal/schema/mail/ai";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { use, useImperativeHandle, useRef, useState } from "react";
import { cachedSuggestions } from "@/contacts/contacts-queries";
import { composeProblem } from "@/mail/api/compose-api";
import type { AttachmentInput } from "@/mail/compose/compose-attachments";
import { composeDelivery } from "@/mail/compose/compose-delivery";
import {
  type ComposeInput,
  composeCreate,
  composeInput,
  EMPTY_COMPOSE,
  isBlankCompose,
} from "@/mail/compose/compose-saver";
import { ComposeSeedContext } from "@/mail/compose/compose-seed";
import {
  type ComposeValues,
  composeFields,
  hasAddressProblem,
  NO_TYPED,
  planSend,
  RECIPIENT_ROWS,
  type RecipientRow,
} from "@/mail/compose/compose-send";
import { showDiscardToast } from "@/mail/compose/show-discard-toast";
import { useComposeAttachments } from "@/mail/compose/use-compose-attachments";
import { useComposeSaver } from "@/mail/compose/use-compose-saver";
import {
  composeSendersQuery,
  inboxQuery,
  refreshMail,
} from "@/mail/data/mail-queries";
import { TAB_ORDER } from "@/mail/inbox/tabs";
import { SEND_FAILED, sendErrorsWith } from "@/mail/sending/send-errors";
import { useSend } from "@/mail/sending/use-send";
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

export const isSendable = (values: ComposeValues) =>
  hasRecipient(values) && !hasAddressProblem(values);

const hasNoSubject = ({ subject }: ComposeValues) => subject.trim() === "";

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
  const subject = useRef<HTMLInputElement>(null);
  const seed = use(ComposeSeedContext);
  const [subjectAsk, setSubjectAsk] = useState<{
    readonly sendAt: Date | undefined;
  } | null>(null);
  const [shown, setShown] = useState<Record<CopyRow, boolean>>({
    cc: (source?.cc.length ?? 0) > 0,
    bcc: (source?.bcc.length ?? 0) > 0,
  });
  useQueries({ queries: TAB_ORDER.map((tab) => inboxQuery({ tab })) });
  const senders = useQuery(composeSendersQuery(source?.accountId));

  const saver = useComposeSaver({
    draft,
    onError: (error) =>
      sending.setNotice(composeProblem(error) ?? "Couldn't save this draft."),
    prefill,
  });

  const defaultValues = {
    ...fieldsOf(source),
    typed: seed.typed,
  } as ComposeValues;
  const sending = useSend({
    failureNotice: (error) => composeProblem(error) ?? SEND_FAILED,
    meta: COMPOSE_SEND_ERRORS,
    onSent: () => {
      saver.close();
      refreshMail(queryClient);
      navigate({ compose: undefined }).then(() =>
        dispatch({ type: "composeClosed" })
      );
    },
    deliver: (fields: ComposeInput, sendAt) =>
      composeDelivery(saver, fields, sendAt),
  });

  const form = useAppForm({
    defaultValues,
    listeners: {
      onChange: ({ formApi }) => {
        sending.setNotice(null);
        saver.schedule(composeFields(formApi.state.values));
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
    if (!sending.ready(attachments.uploading)) {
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
      sending.setNotice(plan.message);
      inputs.current[plan.row]?.focus();
      return;
    }
    for (const row of RECIPIENT_ROWS) {
      form.setFieldValue(row, plan.fields[row]);
    }
    form.setFieldValue("typed", NO_TYPED);
    sending.send.mutate({ payload: plan.fields, sendAt });
  };

  const attempt = (sendAt: Date | undefined) => {
    const { values } = form.state;
    if (hasNoSubject(values) && hasRecipient(values)) {
      setSubjectAsk({ sendAt });
      return;
    }
    submit(sendAt);
  };

  const attemptSend = () => attempt(undefined);

  const sendWithoutSubject = () => {
    const ask = subjectAsk;
    setSubjectAsk(null);
    if (ask) {
      submit(ask.sendAt);
    }
  };

  const addSubject = () => {
    setSubjectAsk(null);
    subject.current?.focus();
  };

  const restart = (fields: ComposeInput, account: string | undefined) => {
    dispatch({
      type: "composeStarted",
      prefill: composeCreate({ ...fields, accountId: account }),
    });
    navigate({ compose: "new" });
  };

  const accountId = senders.data?.accountId;

  const discard = () => {
    const fields = composeFields(form.state.values);
    saver.discard().finally(() => refreshMail(queryClient));
    navigate({ compose: undefined });
    if (!isBlankCompose(fields)) {
      showDiscardToast(() => restart(fields, accountId));
    }
  };

  const switchMailbox = (id: string) => {
    const fields = { ...composeFields(form.state.values), from: null };
    saver.discard().finally(() => refreshMail(queryClient));
    restart(fields, id);
  };

  useImperativeHandle(editor, () => ({
    canSend: () => !sending.send.isPending && isSendable(form.state.values),
    discard,
    fillGap: () => undefined,
    focus: () => body.current?.focus(),
    gapPending: () => false,
    nextGap: () => undefined,
    schedule: (at: Date) => attempt(at),
    send: attemptSend,
    write: (text: string) => form.setFieldValue("body", text),
  }));

  return {
    accountId,
    addSubject,
    aliases: senders.data?.aliases,
    attachments,
    attemptSend,
    body,
    discard,
    form,
    inputs,
    notice: sending.notice,
    scheduleSend: (at: Date) => attempt(at),
    sendWithoutSubject,
    sending: sending.send.isPending,
    shown,
    subject,
    subjectAsk: subjectAsk !== null,
    dismissSubjectAsk: () => setSubjectAsk(null),
    switchMailbox,
    toggle: (row: CopyRow) =>
      setShown((current) => ({ ...current, [row]: !current[row] })),
  };
}
