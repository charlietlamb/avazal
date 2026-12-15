import { MenuIdentityHeader } from "@/components/shell/account/menu-identity-header";
import { ContactAvatar } from "@/contacts/contact-avatar";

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
    <MenuIdentityHeader detail={detail} name={name}>
      <ContactAvatar
        className="size-9 rounded-md font-semibold text-title leading-5"
        email={email}
        image={image}
        name={name}
        owner
        size={36}
      />
    </MenuIdentityHeader>
  );
}
