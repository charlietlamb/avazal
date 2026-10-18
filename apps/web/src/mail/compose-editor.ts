import type { Draft } from "@avazal/schema/mail";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useState } from "react";
import { useInboxThreads } from "@/mail/command-menu-threads";
import { knownContacts } from "@/mail/compose-recipients";
import { mailClient } from "@/mail/mail-queries";
import type { ComposeFields } from "@/mail/mail-state";
import { useDraftEditor } from "@/mail/use-draft-editor";
import { useMailMutation } from "@/mail/use-mail-mutation";

const SAVE_DEBOUNCE_MS = 400;

type CopyRow = "cc" | "bcc";

export function useComposeEditor(draft: Draft) {
  const { mutate } = useMailMutation();
  const groups = useInboxThreads(true);
  const [shown, setShown] = useState<Record<CopyRow, boolean>>({
    cc: draft.cc.length > 0,
    bcc: draft.bcc.length > 0,
  });

  const save = (fields: ComposeFields) =>
    mutate((client) => client.saveCompose(draft.id, fields));

  const fields = useAppForm({
    defaultValues: {
      to: draft.to,
      cc: draft.cc,
      bcc: draft.bcc,
      subject: draft.subject ?? "",
    },
    listeners: {
      onChangeDebounceMs: SAVE_DEBOUNCE_MS,
      onChange: ({ formApi }) =>
        save({ ...formApi.state.values, body: body.form.state.values.body }),
    },
  });

  const body = useDraftEditor({
    initialBody: draft.body,
    onSave: (text) => save({ ...fields.state.values, body: text }),
  });

  return {
    fields,
    body,
    known: knownContacts(
      groups.flatMap((group) => group.threads),
      mailClient.self
    ),
    shown,
    toggle: (row: CopyRow) =>
      setShown((current) => ({ ...current, [row]: !current[row] })),
  };
}
