export function ChainQuote({ text }: { readonly text: string }) {
  return (
    <blockquote className="mt-2 py-0.5 pl-3 shadow-[inset_2px_0_0_var(--color-line-strong)]">
      <p className="text-ink-body text-sm/5.25">{text}</p>
    </blockquote>
  );
}
