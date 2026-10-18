import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useImperativeHandle, useRef } from "react";
import { useMailUi } from "@/mail/use-mail-ui";

const SAVE_DEBOUNCE_MS = 400;

export function useDraftEditor({
  initialBody,
  onSave,
}: {
  readonly initialBody: string;
  readonly onSave: (body: string) => void;
}) {
  const { editor } = useMailUi();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const form = useAppForm({
    defaultValues: { body: initialBody },
    listeners: {
      onChangeDebounceMs: SAVE_DEBOUNCE_MS,
      onChange: ({ formApi }) => onSave(formApi.state.values.body),
    },
  });

  useImperativeHandle(
    editor,
    () => ({
      flush: () => onSave(form.state.values.body),
      focus: () => textarea.current?.focus(),
      getBody: () => form.state.values.body,
      setBody: (body: string) => {
        form.setFieldValue("body", body);
        onSave(body);
      },
    }),
    [form, onSave]
  );

  return { form, textarea };
}
