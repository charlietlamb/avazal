import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { Suspense } from "react";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { tuneGlyph } from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { InboxTuneForm } from "@/ledger/features/inbox/inbox-tune-form";

export function InboxTune() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <IconButton
            aria-label="Tune Inbox"
            className="text-icon hover:text-ink"
            glyph={tuneGlyph}
            size={14}
          />
        }
      />
      <PopoverContent
        className="w-70 [scrollbar-gutter:auto]"
        initialFocus={false}
        side="bottom"
        sideOffset={14}
      >
        <Suspense fallback={<div className="h-31.5" />}>
          <InboxTuneForm />
        </Suspense>
      </PopoverContent>
    </Popover>
  );
}
