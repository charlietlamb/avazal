import type { Grantee } from "@avazal/schema/access/object-ref";
import type { ReactNode } from "react";
import { displayName } from "@/access/share-recipients";
import { ShareRecipientTile } from "@/components/access/share/share-recipient-tile";

export function ShareAccessRow({
  children,
  detail,
  image = null,
  name,
  note,
  to,
}: {
  readonly children: ReactNode;
  readonly detail: string;
  readonly image?: string | null;
  readonly name: string;
  readonly note?: string;
  readonly to: Grantee;
}) {
  return (
    <li className="flex h-9 shrink-0 items-center gap-2.5">
      <ShareRecipientTile image={image} name={name} size={24} to={to} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-ink text-label leading-4.5">
          {displayName(to, name)}
          {note === undefined ? null : (
            <span className="font-normal text-ink-faint"> {note}</span>
          )}
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {detail}
        </span>
      </span>
      {children}
    </li>
  );
}
