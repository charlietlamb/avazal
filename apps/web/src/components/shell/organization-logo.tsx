import { initials } from "@avazal/ui/lib/text/initials";
import { cn } from "@avazal/ui/lib/utils";
import { Option, Schema } from "effect";

const SIZES = {
  sm: { className: "size-5 text-3xs leading-3", px: 20 },
  lg: { className: "size-10 text-sm leading-5", px: 40 },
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
          "flex shrink-0 items-center justify-center rounded-sm bg-avatar-gray font-semibold text-avatar-gray-foreground",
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
    <span className={cn("shrink-0", sizeClass)}>
      <img
        alt=""
        className={cn(
          "size-full rounded-sm object-contain",
          darkLogo ? "dark:hidden" : invert
        )}
        height={px}
        src={logo}
        width={px}
      />
      {darkLogo ? (
        <img
          alt=""
          className="hidden size-full rounded-sm object-contain dark:block"
          height={px}
          src={darkLogo}
          width={px}
        />
      ) : null}
    </span>
  );
}
