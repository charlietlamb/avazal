import { ContactAvatar } from "@/components/mail/contact-avatar";

export function AccountMenuHeader({
  detail,
  email,
  image,
  name,
}: {
  readonly detail: string | null;
  readonly email: string;
  readonly image: string | null;
  readonly name: string;
}) {
  return (
    <div className="flex items-center gap-2.5 px-2 pt-2 pb-2.5">
      <ContactAvatar
        className="size-9 rounded-md font-semibold text-title leading-5"
        email={email}
        image={image}
        name={name}
        owner
        size="message"
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-semibold text-ink text-sm">{name}</span>
        {detail === null ? null : (
          <span className="truncate text-ink-muted text-xs">{detail}</span>
        )}
      </span>
    </div>
  );
}
