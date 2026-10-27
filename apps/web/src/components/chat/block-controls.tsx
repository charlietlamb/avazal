import { Calendar } from "@avazal/ui/components/calendar";
import { Checkbox } from "@avazal/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { Input } from "@avazal/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/popover";
import { Radio, RadioGroup } from "@avazal/ui/components/radio-group";
import { Textarea } from "@avazal/ui/components/textarea";
import { SOFT_FILL } from "@avazal/ui/lib/button-variants";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CalendarBlankIcon, ClockIcon } from "@phosphor-icons/react";
import { format, isValid, parseISO } from "date-fns";
import { useState } from "react";
import type { AppControl, AppOption } from "@/chat/app-content/app-content";
import { useActionScope } from "@/components/chat/block-actions";
import { BlockButton } from "@/components/chat/block-button";
import { BlockSelect, CONTROL_FACE } from "@/components/chat/block-select";
import { DotsIcon } from "@/components/chat/chat-icons";
import { ThumbImage } from "@/components/chat/thumb-image";

type Control<K extends AppControl["kind"]> = Extract<AppControl, { kind: K }>;

const CHOICE_LABEL = "text-ink-body text-sm leading-5";

const withValue = (action: Control<"overflow">["action"], value: string) =>
  action === null ? null : { ...action, value };

function Overflow({
  control,
  id,
}: {
  readonly control: Control<"overflow">;
  readonly id: string;
}) {
  const scope = useActionScope();
  const pick = (option: AppOption) => {
    if (option.url !== null) {
      window.open(option.url, "_blank", "noopener,noreferrer");
      return;
    }
    scope.run(id, withValue(control.action, option.value), control.confirm);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="More actions"
        className={cn(
          SOFT_FILL,
          `flex size-7 shrink-0 items-center justify-center rounded-control text-icon outline-none ${FOCUS_RING} data-popup-open:bg-alpha-8 data-popup-open:text-ink [&_svg]:size-3.5`
        )}
        disabled={scope.pending !== null}
      >
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-50">
        {control.options.map((option) => (
          <DropdownMenuItem
            className="justify-between"
            key={option.value}
            onClick={() => pick(option)}
          >
            {option.label}
            {option.url === null ? null : (
              <span className="text-ink-subtle text-xs">↗</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const pickerLabel = (control: Control<"picker">, value: string | null) => {
  if (value === null) {
    return null;
  }
  const date = parseISO(value);
  if (control.picker === "time" || !isValid(date)) {
    return value;
  }
  return format(
    date,
    control.picker === "datetime" ? "EEE d MMM, HH:mm" : "EEE d MMM"
  );
};

const PICKER_ICON = {
  date: CalendarBlankIcon,
  time: ClockIcon,
  datetime: CalendarBlankIcon,
} as const;

function Picker({
  control,
  id,
}: {
  readonly control: Control<"picker">;
  readonly id: string;
}) {
  const scope = useActionScope();
  const [value, setValue] = useState(control.initial);
  const Icon = PICKER_ICON[control.picker];
  const label = pickerLabel(control, value);
  const face = (
    <>
      <Icon className="size-3.25 shrink-0 text-icon" />
      {label === null ? (
        <span className="text-ink-subtle">
          {control.placeholder ?? "Pick a time"}
        </span>
      ) : (
        label
      )}
    </>
  );
  const commit = (next: string) => {
    setValue(next);
    scope.run(id, withValue(control.action, next), null);
  };
  if (scope.mode !== "inline") {
    return (
      <button
        className={CONTROL_FACE}
        disabled={scope.mode === "none"}
        onClick={() => scope.run(id, control.action, null)}
        type="button"
      >
        {face}
      </button>
    );
  }
  const date = value === null ? undefined : parseISO(value);
  return (
    <Popover>
      <PopoverTrigger
        className={CONTROL_FACE}
        disabled={scope.pending !== null}
      >
        {face}
      </PopoverTrigger>
      <PopoverContent align="start" className="p-2">
        {control.picker === "time" ? (
          <Input
            aria-label="Time"
            defaultValue={value ?? ""}
            onChange={(event) => commit(event.target.value)}
            size="sm"
            type="time"
          />
        ) : (
          <Calendar
            mode="single"
            onSelect={(day) => {
              if (day !== undefined) {
                commit(format(day, "yyyy-MM-dd"));
              }
            }}
            selected={date !== undefined && isValid(date) ? date : undefined}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

function Choices({
  control,
  id,
}: {
  readonly control: Control<"choices">;
  readonly id: string;
}) {
  const scope = useActionScope();
  const [selected, setSelected] = useState(control.selected);
  const inline = scope.mode === "inline";
  const choose = (value: string, on: boolean) => {
    if (!inline) {
      scope.run(id, control.action, null);
      return;
    }
    setSelected((current) => [
      ...current.filter((entry) => entry !== value),
      ...(on ? [value] : []),
    ]);
    scope.run(id, withValue(control.action, value), null);
  };
  if (control.style === "radios") {
    return (
      <RadioGroup
        className="flex flex-wrap items-center gap-4"
        disabled={scope.mode === "none" || scope.pending !== null}
        onValueChange={(value) => choose(String(value), true)}
        value={selected[0] ?? null}
      >
        {control.options.map((option) => (
          <span className="flex items-center gap-1.5" key={option.value}>
            <Radio id={`${id}:${option.value}`} value={option.value} />
            <label className={CHOICE_LABEL} htmlFor={`${id}:${option.value}`}>
              {option.label}
            </label>
          </span>
        ))}
      </RadioGroup>
    );
  }
  return (
    <div className="flex flex-col gap-1.5 pt-0.5">
      {control.options.map((option) => (
        <span className="flex items-center gap-2" key={option.value}>
          <Checkbox
            checked={selected.includes(option.value)}
            className="size-4 bg-transparent shadow-none ring-[1.5px] ring-line-strong ring-inset data-checked:bg-brand data-checked:ring-0 [&_svg]:text-primary-foreground"
            disabled={scope.mode === "none" || scope.pending !== null}
            id={`${id}:${option.value}`}
            onCheckedChange={(on) => choose(option.value, on)}
          />
          <label className={CHOICE_LABEL} htmlFor={`${id}:${option.value}`}>
            {option.label}
          </label>
        </span>
      ))}
    </div>
  );
}

const INPUT_TYPE = {
  text: "text",
  number: "number",
  email: "email",
  url: "url",
} as const;

function TextInput({
  control,
  label,
}: {
  readonly control: Control<"input">;
  readonly label: string;
}) {
  const scope = useActionScope();
  const shared = {
    "aria-label": label,
    defaultValue: control.initial ?? undefined,
    placeholder: control.placeholder ?? undefined,
    readOnly: scope.mode !== "inline",
  };
  return control.multiline ? (
    <Textarea
      {...shared}
      className="h-16 min-h-16 py-1.5 text-xs leading-4.5"
    />
  ) : (
    <Input
      {...shared}
      className={cn(control.input === "number" && "tabular-nums")}
      size="sm"
      type={INPUT_TYPE[control.input]}
    />
  );
}

export function ControlView({
  control,
  id,
  label = "",
}: {
  readonly control: AppControl;
  readonly id: string;
  readonly label?: string;
}) {
  switch (control.kind) {
    case "button":
      return <BlockButton button={control.button} id={id} />;
    case "overflow":
      return <Overflow control={control} id={id} />;
    case "select":
      return <BlockSelect id={id} select={control.select} />;
    case "picker":
      return <Picker control={control} id={id} />;
    case "choices":
      return <Choices control={control} id={id} />;
    case "input":
      return <TextInput control={control} label={label} />;
    case "image":
      return (
        <ThumbImage
          alt={control.alt}
          className="size-18 rounded-md"
          size={72}
          src={control.url}
        />
      );
    default:
      return (
        <span className="flex h-6.5 items-center rounded-sm px-2.5 text-ink-muted text-xs ring-1 ring-border ring-inset">
          {control.label}
        </span>
      );
  }
}
