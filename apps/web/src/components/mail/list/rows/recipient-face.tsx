import { PencilSimpleLineIcon } from "@phosphor-icons/react";
import { ToName } from "@/components/mail/list/rows/to-name";
import { RowFace } from "@/components/mail/row-face/row-face";
import { ContactAvatar } from "@/contacts/contact-avatar";
import type { Address } from "@/mail/compose/recipients/addresses";
import { recipientLabel } from "@/mail/list/recipient-label";

const GROUP_TILE =
  "flex size-5 shrink-0 items-center justify-center rounded-item bg-chip font-semibold text-3xs text-ink-muted leading-3";

function RecipientTile({
  recipients,
}: {
  readonly recipients: readonly Address[];
}) {
  const [first] = recipients;
  if (first === undefined) {
    return (
      <span
        aria-hidden
        className="flex size-5 shrink-0 items-center justify-center rounded-item ring-1 ring-tab-edge ring-inset"
      >
        <PencilSimpleLineIcon className="size-2.5 text-icon" weight="bold" />
      </span>
    );
  }
  return recipients.length > 2 ? (
    <span aria-hidden className={GROUP_TILE}>
      {recipients.length}
    </span>
  ) : (
    <ContactAvatar
      className="rounded-item font-semibold"
      email={first.email}
      name={first.name}
      size={20}
    />
  );
}

export function RecipientFace({
  recipients,
}: {
  readonly recipients: readonly Address[];
}) {
  const label = recipientLabel(recipients.map(({ name }) => name));
  return (
    <>
      <RecipientTile recipients={recipients} />
      {label === null ? (
        <RowFace.Name className="font-medium text-ink-faint">
          No recipient
        </RowFace.Name>
      ) : (
        <ToName className="text-ink-muted">{label}</ToName>
      )}
    </>
  );
}
