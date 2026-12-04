import { Link } from "@tanstack/react-router";
import { backGlyph } from "@/components/icon/glyphs/common-glyphs";
import {
  dataGlyph,
  directoryGlyph,
  generalGlyph,
  keyGlyph,
  notificationsGlyph,
  peopleGlyph,
  profileGlyph,
} from "@/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/components/icon/icon";
import { Sidebar } from "@/components/sidebar/sidebar";

export function SettingsSidebar() {
  return (
    <Sidebar>
      <Link
        className="flex h-10 shrink-0 items-center gap-2 px-2 font-semibold text-ink text-sm/5 tracking-[-0.01em] outline-none"
        to="/log"
      >
        <Icon className="text-icon" glyph={backGlyph} />
        Settings
      </Link>
      <Sidebar.Heading className="mt-2.5">Account</Sidebar.Heading>
      <Sidebar.Group>
        <Sidebar.Link glyph={profileGlyph} to="/settings/profile">
          Profile
        </Sidebar.Link>
        <Sidebar.Item glyph={notificationsGlyph}>Notifications</Sidebar.Item>
      </Sidebar.Group>
      <Sidebar.Heading className="mt-5">Workspace</Sidebar.Heading>
      <Sidebar.Group>
        <Sidebar.Link glyph={generalGlyph} to="/settings/general">
          General
        </Sidebar.Link>
        <Sidebar.Link glyph={peopleGlyph} to="/settings/members">
          Members
        </Sidebar.Link>
        <Sidebar.Link glyph={directoryGlyph} to="/settings/people">
          People
        </Sidebar.Link>
        <Sidebar.Link glyph={keyGlyph} to="/settings/api-keys">
          API keys
        </Sidebar.Link>
        <Sidebar.Link glyph={dataGlyph} to="/settings/data">
          Data
        </Sidebar.Link>
      </Sidebar.Group>
      <Sidebar.Spacer />
      <Sidebar.User />
    </Sidebar>
  );
}
