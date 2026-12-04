import {
  chainsGlyph,
  logGlyph,
  peopleGlyph,
  settingsGlyph,
  sourcesGlyph,
  triggersGlyph,
  viewGlyph,
} from "@/components/icon/glyphs/nav-glyphs";
import { Sidebar } from "@/components/sidebar/sidebar";
import { SidebarWorkspace } from "@/components/sidebar/sidebar-workspace";

const EXACT_SEARCH = { includeSearch: true, explicitUndefined: true } as const;

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarWorkspace />
      <Sidebar.Group className="mt-2.5">
        <Sidebar.Link glyph={logGlyph} to="/log">
          Log
        </Sidebar.Link>
        <Sidebar.Link glyph={chainsGlyph} to="/chains">
          Chains
        </Sidebar.Link>
        <Sidebar.Link glyph={peopleGlyph} to="/people">
          People
        </Sidebar.Link>
        <Sidebar.Link glyph={triggersGlyph} to="/triggers">
          Triggers
        </Sidebar.Link>
        <Sidebar.Link glyph={sourcesGlyph} to="/sources">
          Sources
        </Sidebar.Link>
      </Sidebar.Group>
      <Sidebar.Heading className="mt-5">Views</Sidebar.Heading>
      <Sidebar.Group>
        <Sidebar.Link
          activeOptions={EXACT_SEARCH}
          className="font-normal"
          glyph={viewGlyph}
          search={{ people: ["me"] }}
          to="/log"
        >
          Involving me
        </Sidebar.Link>
        <Sidebar.Link
          activeOptions={EXACT_SEARCH}
          className="font-normal"
          glyph={viewGlyph}
          search={{ sources: ["vercel"] }}
          to="/log"
        >
          Deploys
        </Sidebar.Link>
        <Sidebar.Link
          activeOptions={EXACT_SEARCH}
          className="font-normal"
          glyph={viewGlyph}
          search={{ q: "Acme" }}
          to="/log"
        >
          Acme
        </Sidebar.Link>
      </Sidebar.Group>
      <Sidebar.Spacer />
      <Sidebar.Link glyph={settingsGlyph} to="/settings">
        Settings
      </Sidebar.Link>
      <Sidebar.User />
    </Sidebar>
  );
}
