import type { BookmarkRequest } from "@avazal/schema/chat-surfaces";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { cn } from "@avazal/ui/lib/utils";
import { bookmarkRequest } from "@/chat/bookmark-cache";
import {
  type BookmarkDialog as DialogState,
  setSurfacesUi,
} from "@/chat/surfaces-ui";
import {
  FIELD,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/chat/channels/field-styles";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";

const close = () => setSurfacesUi({ bookmarkDialog: null });

function Field({
  autoFocus = false,
  id,
  label,
  onChange,
  placeholder,
  value,
}: {
  readonly autoFocus?: boolean;
  readonly id: string;
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly placeholder: string;
  readonly value: string;
}) {
  return (
    <label className="flex flex-col gap-1.5" htmlFor={id}>
      <span className={FIELD_LABEL}>{label}</span>
      <span className={cn(FIELD, "flex h-8 items-center px-2.5")}>
        <input
          autoComplete="off"
          autoFocus={autoFocus}
          className={FIELD_INPUT}
          id={id}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          value={value}
        />
      </span>
    </label>
  );
}

function BookmarkForm({
  dialog,
  onSave,
}: {
  readonly dialog: DialogState;
  readonly onSave: (request: BookmarkRequest) => void;
}) {
  const initial = dialog.kind === "edit" ? dialog.bookmark : null;
  const form = useAppForm({
    defaultValues: { title: initial?.title ?? "", url: initial?.url ?? "" },
    onSubmit: ({ value }) => {
      const request = bookmarkRequest(value.title, value.url);
      if (request !== null) {
        onSave(request);
        close();
      }
    },
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <form.Field name="url">
        {(field) => (
          <Field
            autoFocus={initial === null}
            id="bookmark-url"
            label="Link"
            onChange={field.handleChange}
            placeholder="https://"
            value={field.state.value}
          />
        )}
      </form.Field>
      <form.Field name="title">
        {(field) => (
          <Field
            autoFocus={initial !== null}
            id="bookmark-title"
            label="Name"
            onChange={field.handleChange}
            placeholder="Shown in the bar"
            value={field.state.value}
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const valid = bookmarkRequest(values.title, values.url) !== null;
          return (
            <DialogFooter
              disabled={!valid}
              label={initial === null ? "Add" : "Save"}
              onCancel={close}
              onConfirm={submit}
            >
              {values.url.trim() === "" || valid
                ? "Everyone in the channel sees it."
                : "Use a web link that starts with https://"}
            </DialogFooter>
          );
        }}
      </form.Subscribe>
    </form>
  );
}

export function BookmarkDialog({
  dialog,
  onSave,
}: {
  readonly dialog: DialogState;
  readonly onSave: (request: BookmarkRequest) => void;
}) {
  const { capabilities } = useChatDirectory();
  const label = capabilities?.linkOut?.label ?? null;
  return (
    <ChatDialog
      description={
        label === null
          ? "Pinned in the bar under the channel name."
          : `Pinned in the bar under the channel name, in ${label} too.`
      }
      onClose={close}
      open
      title={dialog.kind === "add" ? "Add a bookmark" : "Edit bookmark"}
      width="form"
    >
      <BookmarkForm dialog={dialog} onSave={onSave} />
    </ChatDialog>
  );
}
