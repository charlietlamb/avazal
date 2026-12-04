import { cn } from "@avazal/ui/lib/utils";
import { Menu } from "@base-ui/react/menu";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/controls/button";
import { searchGlyph } from "@/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/components/icon/glyphs/log-glyphs";
import { Icon } from "@/components/icon/icon";

export interface MultiFilterOption {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: string;
}

const sameValues = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((value) => right.includes(value));

function Checkbox({ checked }: { readonly checked: boolean }) {
  return (
    <div
      className={cn(
        "flex size-3.5 shrink-0 items-center justify-center rounded-xs",
        checked
          ? "bg-ink text-background"
          : "shadow-[inset_0_0_0_1px_var(--color-edge)]"
      )}
    >
      {checked ? <Icon glyph={checkGlyph} size={10} /> : null}
    </div>
  );
}

export function MultiFilterChip({
  label,
  emptyLabel,
  searchLabel,
  options,
  values,
  onCommit,
}: {
  readonly emptyLabel: string;
  readonly label: string;
  readonly onCommit: (values: string[]) => void;
  readonly options: readonly MultiFilterOption[];
  readonly searchLabel: string;
  readonly values: readonly string[];
}) {
  const [pending, setPending] = useState<string[]>();
  const [query, setQuery] = useState("");
  const shown = pending ?? values;
  const summary =
    options
      .filter((option) => shown.includes(option.value))
      .map((option) => option.label)
      .join(", ") || emptyLabel;
  const visible = options.filter((option) =>
    option.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const onOpenChange = (open: boolean) => {
    if (open) {
      setPending([...values]);
      setQuery("");
      return;
    }
    if (pending && !sameValues(pending, values)) {
      onCommit(pending);
    }
    setPending(undefined);
  };

  const toggle = (value: string) =>
    setPending((current = []) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value]
    );

  return (
    <Menu.Root onOpenChange={onOpenChange}>
      <Menu.Trigger
        render={
          <Button variant="chip">
            {label}
            <span className="font-medium text-ink">{summary}</span>
          </Button>
        }
      />
      <Menu.Portal>
        <Menu.Positioner align="start" alignOffset={-2} sideOffset={4}>
          <Menu.Popup className="flex w-60 flex-col rounded-lg bg-menu p-1 shadow-[inset_0_0_0_0.5px_var(--color-edge),0_16px_40px_#00000073] outline-none">
            <label className="flex h-8.5 shrink-0 items-center gap-2 px-2">
              <Icon className="text-icon" glyph={searchGlyph} size={13} />
              <input
                className="min-w-0 grow bg-transparent text-ink text-label/4.5 outline-none placeholder:text-ink-faint"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => event.stopPropagation()}
                placeholder={searchLabel}
                value={query}
              />
            </label>
            {visible.map((option) => {
              const checked = shown.includes(option.value);
              return (
                <Menu.CheckboxItem
                  checked={checked}
                  className={cn(
                    "flex h-8 shrink-0 cursor-default items-center gap-2.5 rounded-sm px-2 text-label/4.5 outline-none data-highlighted:bg-menu-selected",
                    checked ? "text-ink" : "text-ink-body"
                  )}
                  closeOnClick={false}
                  key={option.value}
                  onCheckedChange={() => toggle(option.value)}
                >
                  <Checkbox checked={checked} />
                  {option.icon}
                  <span className="whitespace-pre">{option.label}</span>
                </Menu.CheckboxItem>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
