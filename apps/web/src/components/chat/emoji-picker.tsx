import { cn } from "@avazal/ui/lib/utils";
import { type KeyboardEvent, useState } from "react";
import { STANDARD_EMOJI } from "@/chat/emoji";
import { useFrequentEmoji } from "@/chat/frequent-emoji";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { SearchIcon } from "@/components/chat/chat-icons";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";

export const PICKER_SURFACE =
  "rounded-md border-edge border-thin bg-raised p-0 shadow-floating";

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
    <div className="flex w-81 flex-col gap-2 p-2">
      <label className="flex h-7.5 items-center gap-2 rounded-md bg-alpha-4 px-2 ring-1 ring-border ring-inset">
        <SearchIcon className="shrink-0 text-ink-subtle" />
        <input
          aria-label="Search emoji"
          autoFocus
          className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlighted(null);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search emoji"
          value={query}
        />
      </label>
      <div className="no-scrollbar flex h-60 flex-col gap-2 overflow-y-auto">
        {sections.length === 0 ? (
          <p className="px-1 pt-1 text-ink-subtle text-xs">No emoji found</p>
        ) : null}
        {sections.map((section) => (
          <section className="flex flex-col gap-1" key={section.label}>
            <h3 className="px-1 pt-1 font-medium text-2xs text-ink-subtle leading-3.5">
              {section.label}
            </h3>
            <div className="flex flex-wrap">
              {section.names.map((name) => (
                <button
                  aria-label={`:${name}:`}
                  className={cn(
                    "flex h-8 w-9.5 shrink-0 items-center justify-center rounded-item text-lg leading-8 outline-none focus-visible:bg-chip [&_img]:size-5",
                    name === shown && "bg-chip"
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
          </section>
        ))}
      </div>
      <div className="h-hairline shrink-0 bg-border" />
      <div className="flex h-6 shrink-0 items-center gap-2 px-1">
        <span className="text-base leading-5 [&_img]:size-5">
          {shown === null ? null : <EmojiGlyph name={shown} />}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink-secondary text-xs">
          {shown === null ? "" : `:${shown}:`}
        </span>
        {provider === null ? null : (
          <button
            className="shrink-0 text-2xs text-ink-subtle leading-3.5 outline-none hover:text-ink-muted focus-visible:ring-2 focus-visible:ring-ring/30"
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
