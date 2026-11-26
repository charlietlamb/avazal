export function NewTabFocus() {
  return (
    <div
      aria-hidden
      className="mask-radial-[closest-side] mask-radial-from-50% mask-radial-to-100% pointer-events-none absolute -inset-x-40 -top-56 -bottom-28 bg-media-scrim/90 backdrop-blur-xl"
      data-design="new-tab-focus"
    />
  );
}
