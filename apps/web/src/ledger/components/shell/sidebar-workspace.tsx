import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  chevronDownGlyph,
  findGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function SidebarWorkspace() {
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <div className="flex h-10 shrink-0 items-center gap-2.25 px-2">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-ink">
        <span className="size-2 shrink-0 rounded-xs shadow-[inset_0_0_0_2px_var(--color-background)]" />
      </span>
      <span className="font-semibold text-ink text-sm/5 tracking-[-0.01em]">
        {session.workspace.name}
      </span>
      <Icon className="text-icon" glyph={chevronDownGlyph} size={12} />
      <span className="grow basis-0" />
      <Link
        aria-label="Search events"
        className="flex size-7 shrink-0 items-center justify-center rounded-[7px] text-icon outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
        to="/"
      >
        <Icon glyph={findGlyph} />
      </Link>
    </div>
  );
}
