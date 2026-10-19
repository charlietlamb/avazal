import type { InboxPage } from "@avazal/schema/mail";
import type {
  ComposeDraft,
  ComposeFields,
  ThreadDetail,
} from "@avazal/schema/mail-ai";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import {
  type QueryClient,
  useMutation,
  useQueries,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  composeProblem,
  createComposeDraft,
  removeComposeDraft,
  saveComposeDraft,
  sendComposeDraft,
} from "@/mail/compose-api";
import { knownContacts } from "@/mail/compose-recipients";
import { EMPTY_COMPOSE, makeComposeSaver } from "@/mail/compose-saver";
import {
  type ComposeValues,
  composeFields,
  NO_TYPED,
  planSend,
  RECIPIENT_ROWS,
  type RecipientRow,
} from "@/mail/compose-send";
import { isNotFound } from "@/mail/mail-api";
import { patchSearch, useMailNavigate } from "@/mail/mail-navigation";
import {
  composeQuery,
  INBOX_KEY,
  inboxQuery,
  refreshMail,
  THREAD_KEY,
} from "@/mail/mail-queries";
import { parseMailRoute } from "@/mail/mail-route";
import type { MailSearchInput } from "@/mail/mail-search";
import { TAB_ORDER } from "@/mail/tabs";
import { useMailUi } from "@/mail/use-mail-ui";

type CopyRow = Exclude<RecipientRow, "to">;

const present = <A>(values: readonly (A | undefined)[]): A[] =>
  values.filter((value): value is A => value !== undefined);

const cachedContacts = (queryClient: QueryClient) =>
  knownContacts({
    pages: present(
      queryClient
        .getQueriesData<InboxPage>({ queryKey: INBOX_KEY })
        .map(([, page]) => page)
    ),
    details: present(
      queryClient
        .getQueriesData<ThreadDetail>({ queryKey: THREAD_KEY })
        .map(([, detail]) => detail)
    ),
  });

const hasRecipient = (values: ComposeValues) =>
  RECIPIENT_ROWS.some(
    (row) => values[row].length > 0 || values.typed[row].trim() !== ""
  );

const fieldsOf = (draft: ComposeDraft | null): ComposeFields =>
  draft
    ? {
        to: draft.to,
        cc: draft.cc,
        bcc: draft.bcc,
        subject: draft.subject,
        body: draft.body,
      }
    : EMPTY_COMPOSE;

export function useComposeForm(draft: ComposeDraft | null) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const navigateTo = useNavigate();
  const navigate = useMailNavigate();
  const { dispatch, editor } = useMailUi();
  const inputs = useRef<Partial<Record<RecipientRow, HTMLInputElement>>>({});
  const body = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [shown, setShown] = useState<Record<CopyRow, boolean>>({
    cc: (draft?.cc.length ?? 0) > 0,
    bcc: (draft?.bcc.length ?? 0) > 0,
  });
  useQueries({ queries: TAB_ORDER.map((tab) => inboxQuery({ tab })) });

  const [saver] = useState(() =>
    makeComposeSaver({
      initial: draft,
      store: {
        create: createComposeDraft,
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
        setNotice(composeProblem(error) ?? "Couldn't save this draft."),
    })
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      saver.leave().then(() => refreshMail(queryClient));
    };
  }, [saver, queryClient]);

  const form = useAppForm({
    defaultValues: { ...fieldsOf(draft), typed: NO_TYPED } as ComposeValues,
    listeners: {
      onChange: ({ formApi }) => {
        setNotice(null);
        saver.schedule(composeFields(formApi.state.values));
      },
    },
  });

  const send = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (fields: ComposeFields) => {
      const id = await saver.flush(fields);
      if (id === null) {
        throw new Error("The draft was not saved");
      }
      await sendComposeDraft(id).catch((error: unknown) => {
        if (!isNotFound(error)) {
          throw error;
        }
      });
    },
    onSuccess: () => {
      saver.close();
      refreshMail(queryClient);
      navigate({ compose: undefined });
    },
    onError: (error) =>
      setNotice(composeProblem(error) ?? "Couldn't send. Try again."),
  });

  const attemptSend = () => {
    if (send.isPending) {
      return;
    }
    const plan = planSend(form.state.values, cachedContacts(queryClient));
    if (plan.kind === "blocked") {
      setNotice(plan.message);
      inputs.current[plan.row]?.focus();
      return;
    }
    for (const row of RECIPIENT_ROWS) {
      form.setFieldValue(row, plan.fields[row]);
    }
    form.setFieldValue("typed", NO_TYPED);
    send.mutate(plan.fields);
  };

  const discard = () => {
    saver.discard().finally(() => refreshMail(queryClient));
    navigate({ compose: undefined });
  };

  useImperativeHandle(editor, () => ({
    canSend: () => !send.isPending && hasRecipient(form.state.values),
    focus: () => body.current?.focus(),
    send: attemptSend,
  }));

  return {
    attemptSend,
    body,
    contacts: () => cachedContacts(queryClient),
    discard,
    form,
    inputs,
    notice,
    sending: send.isPending,
    shown,
    toggle: (row: CopyRow) =>
      setShown((current) => ({ ...current, [row]: !current[row] })),
  };
}
