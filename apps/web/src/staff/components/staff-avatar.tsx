import type { ComponentProps } from "react";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function StaffAvatar({
  id,
  name,
  image,
  size,
}: {
  readonly id: string;
  readonly name: string;
  readonly image: string | null;
  readonly size?: ComponentProps<typeof PersonAvatar>["size"];
}) {
  return (
    <PersonAvatar
      person={{ id, name, ...(image ? { image } : {}) }}
      size={size}
    />
  );
}
