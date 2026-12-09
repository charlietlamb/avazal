import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { startGoogleSignIn } from "@/errors/show-error-toast";
import { arrowRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

const SIZE = {
  sm: { button: "sm", label: "px-3 text-label", arrow: "px-2", icon: 14 },
  xl: { button: "xl", label: "px-5", arrow: "px-3.5", icon: 16 },
} as const;

export function RequestAccessButton({
  size,
}: {
  readonly size: keyof typeof SIZE;
}) {
  const style = SIZE[size];
  return (
    <button
      className={cn(
        buttonVariants({ variant: "default", size: style.button }),
        "group gap-0 px-0 transition-[background-color,scale] active:scale-97"
      )}
      onClick={startGoogleSignIn}
      type="button"
    >
      <span className={style.label}>Request access</span>
      <span
        className={cn(
          "flex h-full items-center border-background/20 border-l",
          style.arrow
        )}
      >
        <Icon
          className="transition-transform duration-control ease-out group-hover:translate-x-0.5"
          glyph={arrowRightGlyph}
          size={style.icon}
        />
      </span>
    </button>
  );
}
