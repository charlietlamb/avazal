import type { ActorPerson } from "@/ledger/api/contract/person";
import type { SourceKind } from "@/ledger/api/contract/source";
import { ActorAvatar } from "@/ledger/components/person-avatar/actor-avatar";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { SOURCE_KIND_LABEL } from "@/ledger/features/sources/source-kind-label";

const BADGE_CUTOUT = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='18' height='18'><path fill-rule='evenodd' d='M0 0H18V18H0Z M13 8.5H17A4.5 4.5 0 0 1 21.5 13V17A4.5 4.5 0 0 1 17 21.5H13A4.5 4.5 0 0 1 8.5 17V13A4.5 4.5 0 0 1 13 8.5Z'/></svg>"
)}")`;

export function EventActorAvatar({
  kind,
  person,
}: {
  readonly kind: SourceKind;
  readonly person: ActorPerson | undefined;
}) {
  if (!person) {
    return <ActorAvatar kind={kind} />;
  }

  const label = `Source: ${SOURCE_KIND_LABEL[kind]}`;
  return (
    <span className="relative block size-4.5 shrink-0" title={label}>
      <span
        className="block size-full rounded-[5px] after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-line"
        style={{ maskImage: BADGE_CUTOUT }}
      >
        <PersonAvatar className="rounded-[inherit]" person={person} size={18} />
      </span>
      <span className="pointer-events-none absolute -right-0.5 -bottom-0.5 grid size-2.5 place-items-center rounded-[3px] bg-panel text-ink shadow-line">
        <SourceIcon kind={kind} size={7} />
        <span className="sr-only">{label}</span>
      </span>
    </span>
  );
}
