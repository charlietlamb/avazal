import type { SourceKind } from "@/ledger/api/contract/source";
import { unlinkGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { ActorAvatar } from "@/ledger/components/person-avatar/actor-avatar";
import { EventActorAvatar } from "@/ledger/components/person-avatar/event-actor-avatar";
import type { InboxFace } from "@/ledger/queries/compose-inbox";

export function InboxAvatar({
  face,
  placeKind,
}: {
  readonly face: InboxFace;
  readonly placeKind: SourceKind;
}) {
  switch (face.kind) {
    case "person":
      return (
        <span className="mt-px">
          <EventActorAvatar kind={placeKind} person={face.person} />
        </span>
      );
    case "source":
      return (
        <span className="mt-px">
          <ActorAvatar kind={face.source} />
        </span>
      );
    default:
      return (
        <span
          aria-hidden
          className="mt-px flex size-4.5 shrink-0 items-center justify-center rounded-[5px] shadow-line"
        >
          <Icon className="text-ink-secondary" glyph={unlinkGlyph} size={11} />
        </span>
      );
  }
}
