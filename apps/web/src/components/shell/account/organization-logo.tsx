import { initials } from "@avazal/ui/lib/text/initials";
import { cn } from "@avazal/ui/lib/utils";
import { Option, Schema } from "effect";

const SIZES = {
  sm: { className: "size-5 rounded-sm text-3xs leading-3", px: 20 },
  rail: { className: "size-7 rounded-md text-label leading-4", px: 28 },
  header: { className: "size-9 rounded-md text-title leading-5", px: 36 },
  lg: { className: "size-10 rounded-sm text-sm leading-5", px: 40 },
} as const;

const LogoStyle = Schema.Struct({
  darkLogo: Schema.optional(Schema.NullOr(Schema.String)),
  monochrome: Schema.optional(Schema.NullOr(Schema.Literal("dark", "light"))),
});
const decodeStyle = Schema.decodeUnknownOption(
  Schema.Union(LogoStyle, Schema.parseJson(LogoStyle))
);

const INVERT = {
  dark: "dark:invert",
  light: "invert dark:invert-0",
} as const;

const TILE =
  "relative flex shrink-0 items-center justify-center overflow-hidden after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-tab-edge after:ring-inset";

export function OrganizationLogo({
  logo,
  metadata,
  name,
  size = "sm",
}: {
  readonly logo?: string | null | undefined;
  readonly metadata?: unknown;
  readonly name: string;
  readonly size?: keyof typeof SIZES;
}) {
  const { className: sizeClass, px } = SIZES[size];
  if (!logo) {
    return (
      <span
        className={cn(
          TILE,
          "bg-avatar-gray font-semibold text-avatar-gray-foreground",
          sizeClass
        )}
      >
        {initials(name, name, 1)}
      </span>
    );
  }
  const style = Option.getOrUndefined(decodeStyle(metadata));
  const darkLogo = style?.darkLogo ?? null;
  const invert = style?.monochrome ? INVERT[style.monochrome] : null;
  return (
    <span className={cn(TILE, sizeClass)}>
      <img
        alt=""
        className={cn(
          "size-full object-contain",
          darkLogo ? "dark:hidden" : invert
        )}
        height={px}
        src={logo}
        width={px}
      />
      {darkLogo ? (
        <img
          alt=""
          className="hidden size-full object-contain dark:block"
          height={px}
          src={darkLogo}
          width={px}
        />
      ) : null}
    </span>
  );
}
