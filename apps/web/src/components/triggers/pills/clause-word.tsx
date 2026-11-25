export function ClauseWord({ children }: { readonly children: string | null }) {
  return children === null ? null : (
    <span className="shrink-0 text-ink-faint text-label leading-4.5">
      {children}
    </span>
  );
}
