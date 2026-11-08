import type { RecentPlace } from "@/command-menu/recent/recent-places";
import { LockIcon } from "@/components/chat/chat-icons";
import {
  MenuChannelGlyph,
  MenuGroupGlyph,
  MenuMailGlyph,
} from "@/components/shell/command-menu/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu/command-menu-icon";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { isChatTab } from "@/tabs/store/tab-schema";

export function RecentPlaceIcon({ place }: { readonly place: RecentPlace }) {
  if (!isChatTab(place)) {
    return <CommandMenuIcon icon={MenuMailGlyph} />;
  }
  switch (place.glyph) {
    case "person":
      return (
        <ContactAvatar
          className="rounded-tile"
          email={place.id}
          image={place.image}
          name={place.title}
          size={16}
        />
      );
    case "group":
      return <CommandMenuIcon icon={MenuGroupGlyph} />;
    case "private":
      return <CommandMenuIcon icon={LockIcon} />;
    default:
      return <CommandMenuIcon icon={MenuChannelGlyph} />;
  }
}
