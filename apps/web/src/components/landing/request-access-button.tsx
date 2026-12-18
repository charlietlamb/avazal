import { Button } from "@avazal/ui/components/buttons/button";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import { arrowRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function RequestAccessButton() {
  return (
    <Button
      className="group gap-0 px-0 transition-[background-color,scale] active:scale-97"
      onClick={startGoogleSignIn}
      size="sm"
    >
      <span className="px-3 text-label">Request access</span>
      <span className="flex h-full items-center border-background/20 border-l px-2">
        <Icon
          className="transition-transform duration-control ease-out group-hover:translate-x-0.5"
          glyph={arrowRightGlyph}
          size={14}
        />
      </span>
    </Button>
  );
}
