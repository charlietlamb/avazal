export function MessageNewDivider() {
  return (
    <div className="flex items-center gap-2.5 pt-1">
      <span className="font-medium text-brand-text text-xs leading-4">New</span>
      <span className="h-px flex-1 bg-new-rule" />
    </div>
  );
}
