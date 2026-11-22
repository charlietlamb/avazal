export function NewTabVeil({ strength }: { readonly strength: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -inset-x-24 -top-44 -bottom-20 bg-radial-[closest-side] from-35% from-panel to-transparent transition-opacity duration-backdrop motion-reduce:transition-none"
      data-design="new-tab-veil"
      style={{ opacity: strength }}
    />
  );
}
