import type { Member } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { cn } from "@avazal/ui/lib/utils";
import { useStore } from "@tanstack/react-form";
import { useState } from "react";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { FIELD, FIELD_LABEL } from "@/components/chat/field-styles";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { MemberPhoto } from "@/components/chat/profile/photo/member-photo";
import { PhotoDialog } from "@/components/chat/profile/photo/photo-dialog";
import {
  draftOf,
  profileChanges,
} from "@/components/chat/profile/profile-changes";
import { useServiceLabel } from "@/components/chat/shell/chat-context";
import { zoneCity } from "@/components/chat/status/status-time";
import { useProfileMutation } from "@/components/chat/status/use-status-actions";

const FIELDS = [
  { key: "name", label: "Full name" },
  {
    key: "displayName",
    label: "Display name",
    note: "The name people see in messages and mentions.",
  },
  { key: "title", label: "Title" },
  { key: "pronouns", label: "Pronouns" },
] as const;

export function EditProfileDialog({
  member,
  onClose,
}: {
  readonly member: Member;
  readonly onClose: () => void;
}) {
  const profile = useProfileMutation();
  const service = useServiceLabel() ?? "Slack";
  const [editingPhoto, setEditingPhoto] = useState(false);
  const initial = draftOf(member);
  const form = useAppForm({
    defaultValues: initial,
    onSubmit: async ({ value }) => {
      const changes = profileChanges(initial, value);
      if (
        Object.keys(changes).length === 0 ||
        value.name.trim() === "" ||
        profile.isPending
      ) {
        return;
      }
      await profile.mutateAsync(changes);
      onClose();
    },
  });
  const values = useStore(form.store, (state) => state.values);
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <>
      {editingPhoto ? (
        <PhotoDialog member={member} onClose={() => setEditingPhoto(false)} />
      ) : null}
      <ChatDialog
        onClose={onClose}
        open={!editingPhoto}
        pending={profile.isPending}
        title="Edit your profile"
        width="picker"
      >
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="flex items-center gap-3">
            <MemberPhoto
              className="size-16 rounded-lg text-lead"
              member={member}
              width={64}
            />
            <Button
              onClick={() => setEditingPhoto(true)}
              size="mail"
              type="button"
              variant="line"
            >
              Change photo
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {FIELDS.map(({ key, label }) => (
              <form.Field
                key={key}
                name={key}
                validators={{
                  onChange: ({ value }) =>
                    key === "name" && value.trim() === ""
                      ? "Add your full name"
                      : undefined,
                }}
              >
                {(field) => (
                  <div
                    className={cn(
                      "flex flex-col gap-1.5",
                      (key === "name" || key === "displayName") && "col-span-2"
                    )}
                  >
                    <label className={FIELD_LABEL} htmlFor={`profile-${key}`}>
                      {label}
                    </label>
                    <input
                      aria-invalid={field.state.meta.errors.length > 0}
                      autoFocus={key === "name"}
                      className={cn(
                        FIELD,
                        "h-8 px-2.5 text-ink text-label outline-none"
                      )}
                      id={`profile-${key}`}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      placeholder={key === "pronouns" ? "they/them" : undefined}
                      value={field.state.value}
                    />
                    {key === "displayName" ? (
                      <span className="text-ink-faint text-xs">
                        The name people see in messages and mentions.
                      </span>
                    ) : null}
                    {field.state.meta.errors.map((error) => (
                      <span
                        className="text-destructive text-xs"
                        key={String(error)}
                      >
                        {error}
                      </span>
                    ))}
                  </div>
                )}
              </form.Field>
            ))}
          </div>
          {member.timeZone === null ? null : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className={FIELD_LABEL}>Time zone</span>
                <span className="text-ink-muted text-label">
                  {zoneCity(member.timeZone)}
                </span>
              </div>
              <LinkOutLabel
                className="text-ink-muted text-xs"
                prefix="Change in"
                to="workspace"
              />
            </div>
          )}
          {profile.isError ? (
            <DialogFrame.Failure
              reason={failureReason(profile.error, service)}
              title="Couldn't save your profile"
            />
          ) : null}
          <DialogFooter
            disabled={
              values.name.trim() === "" ||
              Object.keys(profileChanges(initial, values)).length === 0
            }
            label="Save changes"
            onCancel={onClose}
            onConfirm={submit}
            pending={profile.isPending}
            pendingLabel="Saving…"
          />
        </form>
      </ChatDialog>
    </>
  );
}
