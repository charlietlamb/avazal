import { RailFrame } from "@avazal/ui/components/rail-frame/rail-frame";
import { ListChecksIcon } from "@phosphor-icons/react";
import {
  RailBellIcon,
  RailFileIcon,
  RailHomeIcon,
  RailMailIcon,
  RailMoonIcon,
} from "@/components/chat/rail/rail-icons";
import { YOU } from "@/components/landing/demo/demo-people";
import { DemoWorkspaceMark } from "@/components/landing/demo/demo-workspace-mark";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

export function WorkspaceDemoRail({
  active,
}: {
  readonly active: "chat" | "todos" | "inbox";
}) {
  const tiles = {
    chat: <RailHomeIcon filled={active === "chat"} />,
    activity: <RailBellIcon filled={false} />,
    inbox: <RailMailIcon />,
    todos: <ListChecksIcon />,
    documents: <RailFileIcon />,
  };

  return (
    <div className="hidden md:flex">
      <RailFrame>
        <RailFrame.Head>
          <DemoWorkspaceMark />
        </RailFrame.Head>
        <RailFrame.Tiles>
          {Object.entries(tiles).map(([id, icon]) => (
            <RailFrame.Tile active={id === active} key={id} render={<div />}>
              {icon}
            </RailFrame.Tile>
          ))}
        </RailFrame.Tiles>
        <RailFrame.Foot>
          <RailFrame.Button aria-label="Toggle theme">
            <RailMoonIcon />
          </RailFrame.Button>
          <PersonAvatar person={YOU} />
        </RailFrame.Foot>
      </RailFrame>
    </div>
  );
}
