export function LightboxImage({
  alt,
  height,
  src,
  width,
}: {
  readonly alt: string;
  readonly height: number | undefined;
  readonly src: string;
  readonly width: number | undefined;
}) {
  return (
    <img
      alt={alt}
      className="h-auto max-h-full w-auto max-w-full rounded-md object-contain"
      height={height}
      src={src}
      width={width}
    />
  );
}
