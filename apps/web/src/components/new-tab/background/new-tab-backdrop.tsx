import { GlowDither } from "@avazal/ui/components/ui/dither/glow-dither";
import { ImageDither } from "@avazal/ui/components/ui/dither/image-dither";

export function NewTabBackdrop({ src }: { readonly src: string | null }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      data-design="new-tab-backdrop"
    >
      {src === null ? (
        <GlowDither className="absolute inset-0" />
      ) : (
        <ImageDither className="absolute inset-0" src={src} />
      )}
      <div className="absolute inset-0 bg-linear-to-b from-30% from-panel/0 via-65% via-panel/70 to-90% to-panel" />
    </div>
  );
}
