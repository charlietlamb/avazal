import { initials } from "@avazal/ui/lib/initials";
import { cn } from "@avazal/ui/lib/utils";
import { Option, Schema } from "effect";

const SIZES = {
  sm: { className: "size-5 text-[10px] leading-3", px: 20 },
  lg: { className: "size-10 text-sm leading-5", px: 40 },
} as const;

const WorkspaceMetadata = Schema.Struct({
  darkLogo: Schema.optional(Schema.String),
});
const decodeMetadata = Schema.decodeUnknownOption(
  Schema.Union(WorkspaceMetadata, Schema.parseJson(WorkspaceMetadata))
);

export const darkLogoOf = (metadata: unknown) =>
  Option.getOrUndefined(decodeMetadata(metadata))?.darkLogo ?? null;

export function WorkspaceLogo({
  logo,
  darkLogo = null,
  name,
  size = "sm",
}: {
  readonly logo?: string | null | undefined;
  readonly darkLogo?: string | null;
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
  return (
    <span className={cn("shrink-0", sizeClass)}>
      <img
        alt=""
        className={cn(
          "size-full rounded-sm object-contain",
          darkLogo && "dark:hidden"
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
