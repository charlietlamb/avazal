import { Button } from "@avazal/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { SettingsRow } from "@/components/settings/settings-row";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { overrideLabel, type SenderRuleRow } from "@/settings/sender-rules";

export function SenderRuleRowView({
  onRemove,
  onUndo,
  row,
  showMailbox,
}: {
  readonly onRemove: () => Promise<unknown>;
  readonly onUndo: () => Promise<unknown>;
  readonly row: SenderRuleRow;
  readonly showMailbox: boolean;
}) {
  const mutation = useMutation({
    mutationFn: () => (row.removed ? onUndo() : onRemove()),
    meta: INLINE_ERRORS,
  });
  const { rule } = row;
  const effect = row.removed ? "Removed" : overrideLabel(rule.override);
  const mailbox =
    showMailbox && rule.mailboxEmail ? ` · ${rule.mailboxEmail}` : "";
  return (
    <SettingsRow
      action={
        <Button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
          size="mail"
          variant={row.removed ? "quiet" : "line"}
        >
          {row.removed ? "Undo" : "Remove"}
        </Button>
      }
      description={
        <>
          {effect}
          {mailbox}
          {mutation.isError ? (
            <span className="block text-destructive" role="alert">
              Couldn't save. Try again.
            </span>
          ) : null}
        </>
      }
      leading={
        <ContactAvatar
          className={row.removed ? "opacity-50" : undefined}
          email={rule.senderEmail}
          name={rule.senderEmail}
          size="md"
        />
      }
      title={
        <span className={row.removed ? "text-ink-faint" : undefined}>
          {rule.senderEmail}
        </span>
      }
    />
  );
}
