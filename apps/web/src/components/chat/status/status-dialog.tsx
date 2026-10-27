import type { MemberStatus } from "@avazal/schema/chat";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@avazal/ui/components/ui/dialog";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useShortcut } from "@avazal/ui/hooks/use-shortcut";
import { cn } from "@avazal/ui/lib/utils";
import { shortcodeText } from "@/chat/emoji";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DIALOG_BUTTON,
  DIALOG_FRAME,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";
import { FilterMenu } from "@/components/chat/home/filter-menu";
import { ClearAfterLabel } from "@/components/chat/status/clear-after-label";
import {
  CLEAR_AFTER,
  CLEAR_AFTER_LABEL,
  type ClearAfter,
  DEFAULT_STATUS_EMOJI,
  STATUS_PRESETS,
  STATUS_TEXT_MAX,
  statusExpiresAt,
} from "@/components/chat/status/status-presets";
import { useStatusActions } from "@/components/chat/status/use-status-actions";

export const FIELD =
  "rounded-control bg-alpha-4 ring-1 ring-ring-line ring-inset focus-within:ring-edge";

interface StatusDraft {
  readonly clearAfter: ClearAfter | null;
  readonly emoji: string;
  readonly text: string;
}

const draftOf = (status: MemberStatus | null): StatusDraft => ({
  emoji: status?.emoji ?? DEFAULT_STATUS_EMOJI,
  text: status?.text ?? "",
  clearAfter: status?.expiresAt ? null : "never",
});

function StatusForm({
  onClose,
  status,
}: {
  readonly onClose: () => void;
  readonly status: MemberStatus | null;
}) {
  const { now, workspaceName } = useChatDirectory();
  const actions = useStatusActions();
  const zone = browserTimeZone();
  const form = useAppForm({
    defaultValues: draftOf(status),
    onSubmit: async ({ value }) => {
      const text = value.text.trim();
      await actions.status.mutateAsync(
        text === ""
          ? null
          : {
              emoji: value.emoji,
              text,
              expiresAt:
                value.clearAfter === null
                  ? (status?.expiresAt ?? null)
                  : statusExpiresAt(value.clearAfter, now, zone),
            }
      );
      onClose();
    },
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  useShortcut("enter", { meta: true, onTrigger: submit });
  const hasStatus = status !== null && status.text !== "";
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <form.Subscribe selector={(state) => state.values.emoji}>
        {(emoji) => (
          <form.Field name="text">
            {(field) => (
              <label
                className={cn(FIELD, "flex h-8 items-center gap-2 px-1.5")}
              >
                <span className="flex size-5.5 shrink-0 items-center justify-center rounded-item bg-chip text-label leading-4">
                  {shortcodeText(emoji)}
                </span>
                <input
                  aria-label="Status"
                  autoFocus
                  className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
                  maxLength={STATUS_TEXT_MAX}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="What's your status?"
                  value={field.state.value}
                />
                <span className="text-2xs text-ink-subtle tabular-nums leading-3.5">
                  {STATUS_TEXT_MAX - field.state.value.length}
                </span>
              </label>
            )}
          </form.Field>
        )}
      </form.Subscribe>
      <div className="flex flex-col">
        <p className="pb-1.5 text-2xs text-ink-subtle leading-3.5">
          {workspaceName === null ? "Suggestions" : `For ${workspaceName}`}
        </p>
        {STATUS_PRESETS.map((preset) => (
          <button
            className="flex h-7.5 shrink-0 items-center gap-2.5 rounded-item px-1.5 text-left text-label leading-4 outline-none hover:bg-chip focus-visible:bg-chip"
            key={preset.text}
            onClick={() => {
              form.setFieldValue("emoji", preset.emoji);
              form.setFieldValue("text", preset.text);
              form.setFieldValue("clearAfter", preset.clearAfter);
            }}
            type="button"
          >
            <span className="w-4.5 shrink-0">
              {shortcodeText(preset.emoji)}
            </span>
            <span className="font-medium text-ink-secondary">
              {preset.text}
            </span>
            <span className="text-ink-subtle text-xs">
              · {CLEAR_AFTER_LABEL[preset.clearAfter]}
            </span>
          </button>
        ))}
      </div>
      <form.Field name="clearAfter">
        {(field) => (
          <div className="flex flex-col gap-1.5">
            <span className="font-medium text-ink-secondary text-xs">
              Clear after
            </span>
            <FilterMenu<ClearAfter | null>
              label="Clear after"
              onChange={field.handleChange}
              options={CLEAR_AFTER.map((value) => ({
                value,
                label: CLEAR_AFTER_LABEL[value],
              }))}
              trigger={cn(
                FIELD,
                "flex h-8 w-full items-center justify-between gap-1.5 px-2.5 text-ink text-label leading-4 outline-none"
              )}
              value={field.state.value}
            >
              <ClearAfterLabel
                clearAfter={field.state.value}
                current={status?.expiresAt ?? null}
              />
            </FilterMenu>
          </div>
        )}
      </form.Field>
      <div className="flex items-center justify-end gap-2 pt-1">
        {hasStatus ? (
          <Button
            className={DIALOG_BUTTON}
            onClick={() => {
              actions.status
                .mutateAsync(null)
                .then(onClose)
                .catch(() => undefined);
            }}
            size="mail"
            type="button"
            variant="line"
          >
            Clear status
          </Button>
        ) : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button
              className={DIALOG_BUTTON}
              disabled={submitting}
              size="mail"
              type="submit"
              variant="brand"
            >
              Save
              <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}

export function StatusDialog({
  onClose,
  open,
  status,
}: {
  readonly onClose: () => void;
  readonly open: boolean;
  readonly status: MemberStatus | null;
}) {
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open={open}
    >
      <DialogContent
        className={cn(DIALOG_FRAME, "sm:max-w-100")}
        showCloseButton={false}
      >
        <DialogTitle className={DIALOG_TITLE}>Set a status</DialogTitle>
        {open ? <StatusForm onClose={onClose} status={status} /> : null}
      </DialogContent>
    </Dialog>
  );
}
