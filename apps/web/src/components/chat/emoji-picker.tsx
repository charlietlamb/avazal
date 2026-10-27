import { Kbd } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Fragment, type KeyboardEvent, useState } from "react";
import { STANDARD_EMOJI } from "@/chat/emoji";
import { useFrequentEmoji } from "@/chat/frequent-emoji";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SearchIcon } from "@/components/chat/chat-icons";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";

export const PICKER_SURFACE = `${FLOATING_SURFACE} overflow-hidden rounded-lg p-0`;

interface EmojiSection {
  readonly label: string;
  readonly names: readonly string[];
}

const sectionsFor = (
  query: string,
  frequent: readonly string[],
  custom: readonly string[],
  customLabel: string
): readonly EmojiSection[] => {
  const needle = query.trim().toLowerCase().replaceAll(":", "");
  if (needle !== "") {
    return [
      {
        label: "Results",
        names: [...new Set([...custom, ...STANDARD_EMOJI])].filter((name) =>
          name.includes(needle)
        ),
      },
    ];
  }
  return [
    { label: "Frequently used", names: frequent },
    { label: customLabel, names: custom },
    { label: "Emoji", names: STANDARD_EMOJI },
  ].filter((section) => section.names.length > 0);
};

export function EmojiPicker({
  onPick,
}: {
  readonly onPick: (name: string) => void;
}) {
  const { capabilities, emoji, workspaceName } = useChatDirectory();
  const open = useOpenLink();
  const provider = capabilities?.linkOut?.label ?? null;
  const frequent = useFrequentEmoji();
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const custom = capabilities?.customEmoji ? [...emoji.keys()] : [];
  const sections = sectionsFor(
    query,
    frequent,
    custom,
    workspaceName === null ? "Custom" : `${workspaceName} custom`
  );
  const first = sections[0]?.names[0] ?? null;
  const shown = highlighted ?? first;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && shown !== null) {
      event.preventDefault();
      onPick(shown);
    }
  };
  return (
    <div className="flex w-88 flex-col">
      <label className="flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b px-3">
        <SearchIcon className="shrink-0 text-ink-subtle" />
        <input
          aria-label="Search emoji"
          autoFocus
          className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4.5 outline-none placeholder:text-ink-subtle"
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlighted(null);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search emoji"
          value={query}
        />
        <Kbd>esc</Kbd>
      </label>
      <div className="no-scrollbar flex h-60 flex-col gap-1 overflow-y-auto px-2 pt-2 pb-1">
        {sections.length === 0 ? (
          <p className="px-1.5 py-1 text-ink-subtle text-xs">No emoji found</p>
        ) : null}
        {sections.map((section, index) => (
          <Fragment key={section.label}>
            <h3
              className={cn(
                "px-1.5 font-medium text-2xs text-ink-subtle leading-3.5",
                index === 0 ? "py-1" : "pt-2 pb-1"
              )}
            >
              {section.label}
            </h3>
            <div className="flex flex-wrap">
              {section.names.map((name) => (
                <button
                  aria-label={`:${name}:`}
                  className={cn(
                    "flex h-8.5 w-9.25 shrink-0 items-center justify-center rounded-sm text-page leading-6 outline-none focus-visible:bg-alpha-8 [&_img]:size-5",
                    name === shown && "bg-alpha-8"
                  )}
                  key={name}
                  onClick={() => onPick(name)}
                  onFocus={() => setHighlighted(name)}
                  onMouseEnter={() => setHighlighted(name)}
                  type="button"
                >
                  <EmojiGlyph name={name} />
                </button>
              ))}
            </div>
          </Fragment>
        ))}
      </div>
      <div className="flex h-11 shrink-0 items-center gap-2 border-border-subtle border-t px-3">
        <span className="text-subject leading-6.5 [&_img]:size-5.5">
          {shown === null ? null : <EmojiGlyph name={shown} />}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink-secondary text-xs">
          {shown === null ? "" : `:${shown}:`}
        </span>
        {provider === null ? null : (
          <button
            className={`shrink-0 text-2xs text-ink-subtle leading-3.5 outline-none hover:text-ink-muted ${FOCUS_RING}`}
            onClick={() => open("workspace")}
            type="button"
          >
            Add emoji · Open in {provider} ↗
          </button>
        )}
      </div>
    </div>
  );
}
