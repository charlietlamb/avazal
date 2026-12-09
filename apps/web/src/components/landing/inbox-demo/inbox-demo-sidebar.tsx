import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { LeafIcon } from "@phosphor-icons/react";
import { YOU } from "@/components/landing/inbox-demo/inbox-demo-data";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  chevronDownGlyph,
  searchGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { settingsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { BOARDS } from "@/ledger/components/shell/dashboard-pages";
import { NAV_ROW } from "@/ledger/components/shell/nav-row";

function DemoNavRow({
  glyph,
  label,
  active = false,
  count,
}: {
  readonly glyph: Glyph;
  readonly label: string;
  readonly active?: boolean;
  readonly count?: number;
}) {
  return (
    <SidebarItem>
      <SidebarItem.Button active={active} className={NAV_ROW} render={<div />}>
        <SidebarItem.Icon>
          <Icon glyph={glyph} />
        </SidebarItem.Icon>
        <SidebarItem.Label>{label}</SidebarItem.Label>
        {count ? (
          <SidebarItem.Slot
            className="text-ink-subtle tabular-nums"
            variant="count"
          >
            {count}
          </SidebarItem.Slot>
        ) : null}
      </SidebarItem.Button>
    </SidebarItem>
  );
}

export function InboxDemoSidebar({ waiting }: { readonly waiting: number }) {
  return (
    <div className="hidden w-52 shrink-0 flex-col py-1 pr-3 pl-2 font-display text-xs/4 xl:flex">
      <div className="flex h-10 shrink-0 items-center gap-1 px-0.5">
        <div className="flex h-8 min-w-0 items-center gap-2.25 px-1.5">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-linear-to-b from-emerald-400 to-emerald-600 text-white shadow-[inset_0_1px_0_rgb(255_255_255/35%),inset_0_0_0_1px_rgb(0_0_0/8%),0_1px_2px_rgb(5_150_105/30%)]">
            <LeafIcon className="size-3" weight="fill" />
          </span>
          <span className="truncate font-semibold text-ink text-sm/5 tracking-[-0.01em]">
            Fernhouse
          </span>
          <Icon className="text-icon" glyph={chevronDownGlyph} size={12} />
        </div>
        <span className="grow" />
        <span className="flex size-7 items-center justify-center text-icon">
          <Icon glyph={searchGlyph} />
        </span>
      </div>
      <SidebarMenu className="mt-2.5">
        {BOARDS.map((board) => (
          <DemoNavRow
            active={board.to === "/inbox"}
            count={board.to === "/inbox" ? waiting : undefined}
            glyph={board.glyph}
            key={board.to}
            label={board.label}
          />
        ))}
      </SidebarMenu>
      <SidebarMenu className="mt-auto">
        <DemoNavRow glyph={settingsGlyph} label="Settings" />
      </SidebarMenu>
      <div className="mt-0.5 flex h-10 shrink-0 items-center gap-2.5 px-2">
        <PersonAvatar person={YOU} />
        <span className="truncate font-medium text-ink-body text-label/4.5">
          {YOU.name}
        </span>
      </div>
    </div>
  );
}
