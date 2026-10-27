import type { BookmarkRequest } from "@avazal/schema/chat-surfaces";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { cn } from "@avazal/ui/lib/utils";
import { bookmarkRequest } from "@/chat/bookmark-cache";
import {
  type BookmarkDialog as DialogState,
  setSurfacesUi,
} from "@/chat/surfaces-ui";
import {
  DIALOG_DESCRIPTION,
  FIELD,
  FIELD_HINT,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/chat/channels/field-styles";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DIALOG_BUTTON,
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";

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
  useShortcut("enter", { meta: true, onTrigger: submit });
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
            <div className="flex items-center justify-between gap-2 pt-1">
              <p className={FIELD_HINT}>
                {values.url.trim() === "" || valid
                  ? "Everyone in the channel sees it."
                  : "Use a web link that starts with https://"}
              </p>
              <span className="flex gap-2">
                <Button
                  className={DIALOG_BUTTON}
                  onClick={close}
                  size="mail"
                  type="button"
                  variant="line"
                >
                  Cancel
                </Button>
                <Button
                  className={DIALOG_BUTTON}
                  disabled={!valid}
                  size="mail"
                  type="submit"
                  variant="brand"
                >
                  {initial === null ? "Add" : "Save"}
                  <KbdChord
                    aria-hidden
                    keys="mod+enter"
                    variant="brand-label"
                  />
                </Button>
              </span>
            </div>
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
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
      open
    >
      <DialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-100")}
        showCloseButton={false}
      >
        <div className="flex flex-col gap-1">
          <DialogTitle className={DIALOG_TITLE}>
            {dialog.kind === "add" ? "Add a bookmark" : "Edit bookmark"}
          </DialogTitle>
          <DialogDescription className={DIALOG_DESCRIPTION}>
            {label === null
              ? "Pinned in the bar under the channel name."
              : `Pinned in the bar under the channel name, in ${label} too.`}
          </DialogDescription>
        </div>
        <BookmarkForm dialog={dialog} onSave={onSave} />
      </DialogContent>
    </Dialog>
  );
}
