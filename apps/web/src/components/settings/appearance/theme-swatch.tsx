import { themeById } from "@avazal/ui/lib/theme/themes";

const SYSTEM_HALVES = ["light", "dark"].map(
  (id) => themeById(id)?.swatch.ground
);

export function ThemeSwatch({ theme }: { readonly theme: string }) {
  const swatch = themeById(theme)?.swatch;
  const [start, end] = swatch ? [swatch.ground, swatch.accent] : SYSTEM_HALVES;
  return (
    <span
      aria-hidden
      className="flex size-3.5 shrink-0 self-center overflow-hidden rounded-xs shadow-hairline"
    >
      <span className="flex-1" style={{ background: start }} />
      <span className="flex-1" style={{ background: end }} />
    </span>
  );
}
