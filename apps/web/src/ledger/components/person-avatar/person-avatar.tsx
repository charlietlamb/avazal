import {
  AVATAR_TONE,
  avatarToneFor,
} from "@avazal/ui/lib/styles/avatar-styles";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import type { PersonRef } from "@/ledger/api/contract/person";

const SIZE = {
  15: "size-3.75 rounded-[5px] text-[8px]/2.5",
  16: "size-4 rounded-xs text-[9px]/3",
  18: "size-4.5 rounded-[5px] text-[9px]/3",
  20: "size-5 rounded-sm text-[10px]/3",
  24: "size-6 rounded-sm text-[11px]/3.5",
  28: "size-7 rounded-md text-xs/4",
  32: "size-8 rounded-md text-sm/5",
  40: "size-10 rounded-lg text-[17px]/5",
} as const;

export function PersonAvatar({
  person,
  size = 20,
  className,
}: {
  readonly person: Omit<PersonRef, "id"> & { readonly id: string };
  readonly size?: keyof typeof SIZE;
  readonly className?: string;
}) {
  const [failed, setFailed] = useState<string>();
  if (person.image && failed !== person.image) {
    return (
      /* biome-ignore lint/a11y/noNoninteractiveElementInteractions: a failed avatar falls back to the initial through onError */
      <img
        alt=""
        className={cn("shrink-0 object-cover", SIZE[size], className)}
        height={size}
        onError={() => setFailed(person.image)}
        src={person.image}
        width={size}
      />
    );
  }
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center font-semibold",
        SIZE[size],
        AVATAR_TONE[avatarToneFor(person.id)],
        className
      )}
    >
      {[...person.name][0]}
    </span>
  );
}
