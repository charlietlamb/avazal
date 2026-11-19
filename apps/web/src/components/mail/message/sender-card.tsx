import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { CopyButton } from "@avazal/ui/components/buttons/copy-button";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { useContactPhoto } from "@/contacts/use-contact-photo";
import { messageSender, type Owner, recipientGroups } from "@/mail/people";

const SECTION = "px-3.5 py-3";

export function SenderCard({
  message,
  owner,
}: {
  readonly message: ThreadMessage;
  readonly owner: Owner;
}) {
  const image = useContactPhoto(message.fromEmail);
  const name = messageSender(message);
  return (
    <div
      className="flex flex-col divide-y divide-border text-label"
      data-design="sender-card"
    >
      <div className={`${SECTION} flex items-center gap-2.5`}>
        <ContactAvatar
          email={message.fromEmail}
          image={image}
          name={name}
          owner={message.fromOwner}
          size={32}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="truncate font-medium text-ink leading-4" dir="auto">
            {name}
          </p>
          <p className="truncate text-ink-muted text-xs leading-4">
            {message.fromEmail}
          </p>
        </div>
        <CopyButton label="Copy email address" value={message.fromEmail} />
      </div>
      {recipientGroups(message, owner).map((group) => (
        <dl
          className={`${SECTION} grid grid-cols-[1.5rem_1fr] gap-x-2 gap-y-1 text-xs leading-4`}
          key={group.label}
        >
          <dt className="text-ink-faint">{group.label}</dt>
          <dd className="flex min-w-0 flex-col gap-1">
            {group.addresses.map((address) => (
              <span className="flex min-w-0 gap-1.5" key={address.email}>
                <span className="shrink-0 text-ink-body" dir="auto">
                  {address.you ? "You" : address.name}
                </span>
                <span className="min-w-0 truncate text-ink-faint">
                  {address.email}
                </span>
              </span>
            ))}
          </dd>
        </dl>
      ))}
    </div>
  );
}
