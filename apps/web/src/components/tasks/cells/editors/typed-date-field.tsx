import { MENU_FIELD, MENU_HINT, MENU_ITEM } from "@avazal/ui/lib/popup";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { type Ref, useId, useState } from "react";
import { dateSuggestions } from "@/tasks/cells/typed-date";

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

export function TypedDateField({
  inputRef,
  onPick,
  today,
}: {
  readonly inputRef: Ref<HTMLInputElement>;
  readonly onPick: (iso: string) => void;
  readonly today: string;
}) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const list = useId();
  const options = dateSuggestions(text, today);
  const current = options[Math.min(active, options.length - 1)];
  return (
    <div className="mb-1 flex flex-col" data-design="todo-typed-date">
      <label className={MENU_FIELD}>
        <CalendarBlankIcon className="size-3.5" />
        <input
          aria-activedescendant={current && `${list}-${current.iso}`}
          aria-controls={list}
          aria-expanded={options.length > 0}
          aria-label="Type a date"
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-subtle"
          onChange={(event) => {
            setText(event.currentTarget.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            const step = STEPS[event.key];
            if (step !== undefined && options.length > 0) {
              event.preventDefault();
              setActive(
                (Math.min(active, options.length - 1) + step + options.length) %
                  options.length
              );
            }
            if (event.key === "Enter" && current) {
              event.preventDefault();
              onPick(current.iso);
            }
          }}
          placeholder="Try “fri”, “tomorrow”, “dec 3”"
          ref={inputRef}
          role="combobox"
          value={text}
        />
      </label>
      {options.length === 0 ? null : (
        <div className="flex flex-col" id={list} role="listbox">
          {options.map((option) => (
            <div
              aria-selected={option === current}
              className={MENU_ITEM}
              data-selected={option === current ? "" : undefined}
              id={`${list}-${option.iso}`}
              key={option.iso}
              onClick={() => onPick(option.iso)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  onPick(option.iso);
                }
              }}
              onMouseMove={() => setActive(options.indexOf(option))}
              role="option"
              tabIndex={-1}
            >
              <span className="min-w-0 flex-1 truncate">{option.name}</span>
              <span className={MENU_HINT}>{option.detail}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
