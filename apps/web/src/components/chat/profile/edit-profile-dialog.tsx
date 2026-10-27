import type { Member } from "@avazal/schema/chat";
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
import { type ReactNode, useId } from "react";
import {
  DIALOG_BUTTON,
  DIALOG_SURFACE,
  DIALOG_TITLE,
} from "@/components/chat/delete-message-dialog";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { MemberPhoto } from "@/components/chat/profile/member-photo";
import {
  draftOf,
  profileChanges,
} from "@/components/chat/profile/profile-changes";
import { FIELD } from "@/components/chat/status/status-dialog";
import { zoneCity } from "@/components/chat/status/status-time";
import { useStatusActions } from "@/components/chat/status/use-status-actions";
import { CloseIcon } from "@/components/mail/nav-icons";

const INPUT =
  "h-8 w-full bg-transparent px-2.5 text-ink text-label outline-none placeholder:text-ink-subtle";

function Field({
  children,
  className,
  label,
  note,
}: {
  readonly children: (id: string) => ReactNode;
  readonly className?: string;
  readonly label: string;
  readonly note?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label className="font-medium text-ink-secondary text-xs" htmlFor={id}>
        {label}
      </label>
      <span className={cn(FIELD, "flex")}>{children(id)}</span>
      {note === undefined ? null : (
        <span className="text-ink-faint text-xs">{note}</span>
      )}
    </div>
  );
}

function ProfileForm({
  member,
  onClose,
}: {
  readonly member: Member;
  readonly onClose: () => void;
}) {
  const { profile } = useStatusActions();
  const initial = draftOf(member);
  const form = useAppForm({
    defaultValues: initial,
    onSubmit: async ({ value }) => {
      const changes = profileChanges(initial, value);
      if (Object.keys(changes).length > 0) {
        await profile.mutateAsync(changes);
      }
      onClose();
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
      <div className="flex gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <form.Field
            name="name"
            validators={{
              onChange: ({ value }) =>
                value.trim() === "" ? "Add your full name" : undefined,
            }}
          >
            {(field) => (
              <Field
                label="Full name"
                note={field.state.meta.errors[0] ?? undefined}
              >
                {(id) => (
                  <input
                    autoFocus
                    className={INPUT}
                    id={id}
                    onChange={(event) => field.handleChange(event.target.value)}
                    value={field.state.value}
                  />
                )}
              </Field>
            )}
          </form.Field>
          <form.Field name="displayName">
            {(field) => (
              <Field
                label="Display name"
                note="The name people see in messages and mentions."
              >
                {(id) => (
                  <input
                    className={INPUT}
                    id={id}
                    onChange={(event) => field.handleChange(event.target.value)}
                    value={field.state.value}
                  />
                )}
              </Field>
            )}
          </form.Field>
          <form.Field name="title">
            {(field) => (
              <Field label="Title">
                {(id) => (
                  <input
                    className={INPUT}
                    id={id}
                    onChange={(event) => field.handleChange(event.target.value)}
                    value={field.state.value}
                  />
                )}
              </Field>
            )}
          </form.Field>
          <form.Field name="pronouns">
            {(field) => (
              <Field className="w-30" label="Pronouns">
                {(id) => (
                  <input
                    className={INPUT}
                    id={id}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder="they/them"
                    value={field.state.value}
                  />
                )}
              </Field>
            )}
          </form.Field>
          {member.timeZone === null ? null : (
            <div className="flex items-center gap-3 border-border border-t pt-2.5">
              <span className="flex flex-1 flex-col">
                <span className="font-medium text-ink-secondary text-xs">
                  Time zone
                </span>
                <span className="text-ink-muted text-label">
                  {zoneCity(member.timeZone)}
                </span>
              </span>
              <LinkOutLabel
                className="font-medium text-ink-muted text-xs leading-5"
                prefix="Change in"
                to="workspace"
              />
            </div>
          )}
        </div>
        <div className="flex w-44 shrink-0 flex-col gap-2.5">
          <span className="font-medium text-ink-secondary text-xs">
            Profile photo
          </span>
          <MemberPhoto className="size-44 rounded-lg" member={member} />
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button
          className={DIALOG_BUTTON}
          onClick={onClose}
          size="mail"
          type="button"
          variant="line"
        >
          Cancel
        </Button>
        <form.Subscribe
          selector={(state) => [state.isSubmitting, state.canSubmit] as const}
        >
          {([submitting, canSubmit]) => (
            <Button
              className={DIALOG_BUTTON}
              disabled={submitting || !canSubmit}
              size="mail"
              type="submit"
              variant="brand"
            >
              Save changes
              <KbdChord aria-hidden keys="mod+enter" variant="brand-label" />
            </Button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}

export function EditProfileDialog({
  member,
  onClose,
}: {
  readonly member: Member;
  readonly onClose: () => void;
}) {
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
      open
    >
      <DialogContent
        className={cn(DIALOG_SURFACE, "gap-4.5 p-5 sm:max-w-160")}
        showCloseButton={false}
      >
        <div className="flex items-center">
          <DialogTitle className={cn(DIALOG_TITLE, "flex-1")}>
            Edit your profile
          </DialogTitle>
          <button
            aria-label="Close"
            className="flex size-5 items-center justify-center rounded-tile text-ink-faint hover:bg-alpha-4 [&_svg]:size-3"
            onClick={onClose}
            type="button"
          >
            <CloseIcon />
          </button>
        </div>
        <ProfileForm member={member} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}
