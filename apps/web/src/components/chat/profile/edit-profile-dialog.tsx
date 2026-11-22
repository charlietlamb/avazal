import type { Member } from "@avazal/schema/chat/chat";
import type { TimeZoneSetting } from "@avazal/schema/desktop/slack/slack-personal-requests";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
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
import { TimeZonePicker } from "@/components/chat/profile/time-zone/time-zone-picker";
import {
  sameSetting,
  useTimeZone,
} from "@/components/chat/profile/time-zone/use-time-zone";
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
  const timeZone = useTimeZone(member.timeZone);
  const { current } = timeZone;
  const service = useServiceLabel() ?? "Slack";
  const [editingPhoto, setEditingPhoto] = useState(false);
  const initial = draftOf(member);
  const zoneChange = (zone: TimeZoneSetting | null) =>
    zone === null || current === null || sameSetting(zone, current)
      ? null
      : zone;
  const form = useAppForm({
    defaultValues: { ...initial, zone: null as TimeZoneSetting | null },
    onSubmit: async ({ value }) => {
      const changes = profileChanges(initial, value);
      const zone = zoneChange(value.zone);
      const changed = Object.keys(changes).length > 0;
      if ((!changed && zone === null) || value.name.trim() === "") {
        return;
      }
      await Promise.all([
        changed ? profile.mutateAsync(changes) : null,
        zone === null ? null : timeZone.save.mutateAsync(zone),
      ]);
      onClose();
    },
  });
  const values = useStore(form.store, (state) => state.values);
  const pending = profile.isPending || timeZone.save.isPending;
  const submit = () => {
    if (!pending) {
      form.handleSubmit().catch(() => undefined);
    }
  };
  const failure = profile.error ?? timeZone.save.error;
  return (
    <ChatDialog
      onClose={onClose}
      pending={pending}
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
                    onChange={(event) => field.handleChange(event.target.value)}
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
        {current === null ? null : (
          <div className="flex flex-col gap-1.5">
            <label className={FIELD_LABEL} htmlFor="profile-zone">
              Time zone
            </label>
            {timeZone.editable ? (
              <form.Field name="zone">
                {(field) => (
                  <TimeZonePicker
                    id="profile-zone"
                    onChange={field.handleChange}
                    value={field.state.value ?? current}
                  />
                )}
              </form.Field>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-muted text-label" id="profile-zone">
                  {zoneCity(current.timeZone)}
                </span>
                <LinkOutLabel
                  className="text-ink-muted text-xs"
                  prefix="Change in"
                  to="workspace"
                />
              </div>
            )}
          </div>
        )}
        {failure === null ? null : (
          <DialogFrame.Failure
            reason={failureReason(failure, service)}
            title={
              profile.isError
                ? "Couldn't save your profile"
                : "Couldn't change your time zone"
            }
          />
        )}
        <DialogFooter
          disabled={
            values.name.trim() === "" ||
            (Object.keys(profileChanges(initial, values)).length === 0 &&
              zoneChange(values.zone) === null)
          }
          label="Save changes"
          onCancel={onClose}
          onConfirm={submit}
          pending={pending}
          pendingLabel="Saving…"
        />
      </form>
      <DialogPresence value={editingPhoto}>
        {() => (
          <PhotoDialog member={member} onClose={() => setEditingPhoto(false)} />
        )}
      </DialogPresence>
    </ChatDialog>
  );
}
