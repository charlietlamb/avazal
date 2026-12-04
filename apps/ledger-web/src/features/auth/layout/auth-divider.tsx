export function AuthDivider() {
  return (
    <div className="flex h-7 shrink-0 items-center gap-3">
      <div className="h-[0.5px] grow basis-0 bg-hairline" />
      <span className="font-medium text-ink-faint text-xs/4">or</span>
      <div className="h-[0.5px] grow basis-0 bg-hairline" />
    </div>
  );
}
