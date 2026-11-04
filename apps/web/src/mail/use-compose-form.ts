import type { ComposeCreate, ComposeDraft } from "@avazal/schema/mail-ai";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { cachedSuggestions } from "@/contacts/contacts-queries";
import type { ErrorMeta } from "@/errors/error-policy";
import { isNotFound } from "@/lib/api";
import { browserTimeZone } from "@/lib/browser-time-zone";
import {
  composeProblem,
  createComposeDraft,
  removeComposeDraft,
  saveComposeDraft,
  sendComposeDraft,
} from "@/mail/compose-api";
import type { AttachmentInput } from "@/mail/compose-attachments";
import {
  type ComposeInput,
  composeInput,
  EMPTY_COMPOSE,
  makeComposeSaver,
} from "@/mail/compose-saver";
import {
  type ComposeValues,
  composeFields,
  NO_TYPED,
  planSend,
  RECIPIENT_ROWS,
  type RecipientRow,
} from "@/mail/compose-send";
import { patchSearch, useMailNavigate } from "@/mail/mail-navigation";
import {
  composeQuery,
  composeSendersQuery,
  inboxQuery,
  refreshMail,
} from "@/mail/mail-queries";
import { parseMailRoute } from "@/mail/mail-route";
import type { MailSearchInput } from "@/mail/mail-search";
import { sendTracker } from "@/mail/send-tracker";
import { TAB_ORDER } from "@/mail/tabs";
import { composeSend } from "@/mail/track-sends";
import { useComposeAttachments } from "@/mail/use-compose-attachments";
import { useLeaveGuard } from "@/mail/use-leave-guard";
import { useDraftEditor, useMailUiDispatch } from "@/mail/use-mail-ui";
import { type SendCheckSource, useGatedSend } from "@/mail/use-send-gate";

type CopyRow = Exclude<RecipientRow, "to">;

const NO_ATTACHMENTS: readonly AttachmentInput[] = [];

const SEND_ERRORS: ErrorMeta = {
  inlineErrors: [
    "AttachmentsTooLarge",
    "BadRequest",
    "Conflict",
    "InvalidAttachment",
    "InvalidRecipients",
    "InvalidSender",
    "InvalidSendTime",
    "NoMailbox",
    "NotFound",
    "Unknown",
  ],
};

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
  const router = useRouter();
  const navigateTo = useNavigate();
  const navigate = useMailNavigate();
  const dispatch = useMailUiDispatch();
  const editor = useDraftEditor();
  const inputs = useRef<Partial<Record<RecipientRow, HTMLInputElement>>>({});
  const body = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(false);
  const [shown, setShown] = useState<Record<CopyRow, boolean>>({
    cc: (source?.cc.length ?? 0) > 0,
    bcc: (source?.bcc.length ?? 0) > 0,
  });
  useQueries({ queries: TAB_ORDER.map((tab) => inboxQuery({ tab })) });
  const senders = useQuery(composeSendersQuery(source?.accountId));

  const [saver] = useState(() =>
    makeComposeSaver({
      initial: draft,
      store: {
        create: (fields) =>
          createComposeDraft({ ...fields, accountId: prefill?.accountId }),
        save: saveComposeDraft,
        remove: removeComposeDraft,
      },
      onCreated: (created) => {
        queryClient.setQueryData(composeQuery(created.id).queryKey, created);
        const { compose } = parseMailRoute(
          router.state.location.search as MailSearchInput
        );
        if (mounted.current && compose === "new") {
          dispatch({ type: "composeCreated", id: created.id });
          navigateTo({
            to: ".",
            search: patchSearch({ compose: created.id }),
            replace: true,
          });
        }
        refreshMail(queryClient);
      },
      onError: (error) =>
        gated.setNotice(composeProblem(error) ?? "Couldn't save this draft."),
    })
  );

  useLeaveGuard(saver);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      saver.leave().then(() => refreshMail(queryClient));
    };
  }, [saver, queryClient]);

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
    failureNotice: (error) =>
      composeProblem(error) ?? "Couldn't send. Try again.",
    initial: () => composeCheck(defaultValues),
    meta: SEND_ERRORS,
    onSent: () => {
      saver.close();
      refreshMail(queryClient);
      navigate({ compose: undefined }).then(() =>
        dispatch({ type: "composeClosed" })
      );
    },
    prepare: async (fields: ComposeInput) => {
      const id = await saver.flush(fields);
      if (id === null) {
        throw new Error("The draft was not saved");
      }
      const timeZone = browserTimeZone();
      return {
        source: {
          key: JSON.stringify(fields),
          request: () =>
            Promise.resolve({ _tag: "compose", composeId: id, timeZone }),
        },
        deliver: async (options) => {
          const accepted = await sendComposeDraft(id, {
            ...options,
            timeZone,
          }).catch((error: unknown) => {
            if (!isNotFound(error)) {
              throw error;
            }
            return null;
          });
          if (accepted !== null) {
            sendTracker.track(composeSend(id, fields.to, accepted, new Date()));
          }
        },
      };
    },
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
