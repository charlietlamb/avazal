import { ImageDither } from "@avazal/ui/components/ui/dither/image-dither";

export function NewTabBackdrop({ src }: { readonly src: string }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      data-design="new-tab-backdrop"
    >
      <ImageDither className="absolute inset-0" src={src} />
      <div className="absolute inset-0 bg-linear-to-b from-panel/0 via-55% via-panel/75 to-90% to-panel" />
    </div>
  );
}
