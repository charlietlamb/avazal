import { unlinkGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import type { InboxFace } from "@/ledger/queries/compose-inbox";

const TILE =
  "flex size-4 shrink-0 items-center justify-center rounded-[5px] bg-chip";

export function InboxAvatar({ face }: { readonly face: InboxFace }) {
  switch (face.kind) {
    case "person":
      return (
        <PersonAvatar
          className="rounded-[5px]"
          person={face.person}
          size={16}
        />
      );
    case "source":
      return (
        <span aria-hidden className={TILE}>
          <SourceIcon kind={face.source} size={9} />
        </span>
      );
    default:
      return (
        <span aria-hidden className={TILE}>
          <Icon className="text-ink-secondary" glyph={unlinkGlyph} size={11} />
        </span>
      );
  }
}
