import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  peopleGlyph,
  settingsGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

import { WorkspaceMark } from "@/ledger/components/shell/workspace-mark";
import { capitalize } from "@/ledger/lib/capitalize";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function WorkspaceMenu() {
  const navigate = useNavigate();
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <DropdownMenuContent align="start" className="w-60 p-1" look="compact">
      <div className="flex items-center gap-2.5 px-2 py-2">
        <WorkspaceMark large />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-ink text-label/4.5">
            {session.workspace.name}
          </span>
          <span className="text-2xs/3.5 text-ink-faint">
            {capitalize(session.role)}
          </span>
        </div>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        density="compact"
        onClick={() => navigate({ to: "/settings/general" })}
      >
        <Icon className="text-icon" glyph={settingsGlyph} size={14} />
        Workspace settings
      </DropdownMenuItem>
      <DropdownMenuItem
        density="compact"
        onClick={() => navigate({ to: "/settings/members" })}
      >
        <Icon className="text-icon" glyph={peopleGlyph} size={14} />
        Invite people
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}
