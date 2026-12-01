import type { Ref } from "react";

export function ComposeSubject({
  inputRef,
  onChange,
  value,
}: {
  readonly inputRef: Ref<HTMLInputElement>;
  readonly onChange: (value: string) => void;
  readonly value: string;
}) {
  return (
    <input
      aria-label="Subject"
      className="w-full shrink-0 bg-transparent px-3.5 pt-4.5 font-semibold text-ink text-lg leading-6 tracking-heading caret-caret outline-none placeholder:text-ink-subtle"
      onChange={(event) => onChange(event.target.value)}
      placeholder="Subject"
      ref={inputRef}
      value={value}
    />
  );
}
