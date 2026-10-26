import type { RecentPlace } from "@/command-menu/recent-places";
import { LockIcon } from "@/components/chat/chat-icons";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import {
  MenuChannelGlyph,
  MenuGroupGlyph,
  MenuMailGlyph,
} from "@/components/shell/command-menu-glyphs";
import { CommandMenuIcon } from "@/components/shell/command-menu-icon";
import { isChatTab } from "@/tabs/tab-model";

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
          size="xs"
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
