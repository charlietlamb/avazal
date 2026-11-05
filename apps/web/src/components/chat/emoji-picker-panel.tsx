import { TabsPrimitive } from "@avazal/ui/components/tabs-primitive";
import { FLOATING_BAR, FLOATING_BAR_BUTTON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import {
  AirplaneIcon,
  FlagIcon,
  FootballIcon,
  HamburgerIcon,
  LeafIcon,
  LightbulbIcon,
  MagnifyingGlassIcon,
  PeaceIcon,
  SlackLogoIcon,
  SmileyIcon,
} from "@phosphor-icons/react";
import { Fragment, useState } from "react";
import { EMOJI_CATEGORIES } from "@/chat/emoji-search";
import { EmojiGlyph } from "@/components/chat/emoji-glyph";
import {
  EMOJI_TONES,
  useEmojiPicker,
} from "@/components/chat/use-emoji-picker";

const ICONS = [
  SmileyIcon,
  LeafIcon,
  HamburgerIcon,
  AirplaneIcon,
  FootballIcon,
  LightbulbIcon,
  PeaceIcon,
  FlagIcon,
];
const TONE_LABELS = [
  "No skin tone",
  "Light",
  "Medium-light",
  "Medium",
  "Medium-dark",
  "Dark",
];

export function EmojiPickerPanel({
  onPick,
}: {
  readonly onPick: (name: string) => void;
}) {
  const {
    capabilities,
    open,
    category,
    setCategory,
    query,
    setQuery,
    setHighlighted,
    tone,
    store,
    grid,
    sections,
    shown,
    pick,
    move,
  } = useEmojiPicker(onPick);
  const [choosingTone, setChoosingTone] = useState(false);
  return (
    <TabsPrimitive.Root
      className="flex w-[361px] max-w-full flex-col text-[15px]"
      onValueChange={(value) => {
        setCategory(String(value));
        setQuery("");
        setHighlighted(null);
      }}
      value={category}
    >
      <TabsPrimitive.List
        aria-label="Emoji categories"
        className="flex h-[42px] shrink-0 border-border-subtle border-b bg-alpha-2 px-2.5 pt-1"
      >
        {[
          { name: "search", label: "Search", Icon: MagnifyingGlassIcon },
          ...EMOJI_CATEGORIES.map((item, index) => ({
            ...item,
            Icon: ICONS[index] ?? SmileyIcon,
          })),
          { name: "custom", label: "Custom", Icon: SlackLogoIcon },
        ].map(({ name, label, Icon }) => (
          <TabsPrimitive.Tab
            aria-label={label}
            className="flex min-w-0 flex-1 items-start justify-center border-transparent border-b-2 pt-1 text-ink-subtle outline-none hover:text-ink focus-visible:bg-alpha-8 data-active:border-ink data-active:text-ink"
            key={name}
            title={label}
            value={name}
          >
            <Icon size={20} />
          </TabsPrimitive.Tab>
        ))}
      </TabsPrimitive.List>
      {category === "search" ? (
        <div className="flex h-15 shrink-0 items-center px-4">
          <input
            aria-label="Search emoji"
            autoFocus
            className="h-9 w-full rounded-md border border-ink-subtle bg-transparent px-3 outline-none focus:border-ink-secondary"
            onChange={(event) => {
              setQuery(event.target.value);
              setHighlighted(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                grid.current
                  ?.querySelector<HTMLButtonElement>("button")
                  ?.focus();
              } else if (event.key === "Enter") {
                event.preventDefault();
                if (query.trim() !== "" && shown) {
                  pick(shown);
                }
              }
            }}
            placeholder="Search all emoji"
            value={query}
          />
        </div>
      ) : null}
      <fieldset
        aria-label="Emoji results"
        className={cn(
          "overflow-y-auto overscroll-contain px-[15px] pb-2",
          category === "search" ? "h-[306px]" : "h-[366px]"
        )}
        key={`${category}:${query}`}
        ref={grid}
      >
        {sections.map((section, sectionIndex) => (
          <Fragment key={section.label}>
            <h3 className="sticky top-0 bg-popover font-bold text-[13px] text-ink-secondary leading-[26px]">
              {section.label}
            </h3>
            {section.names.length === 0 ? (
              <p className="py-4 text-ink-subtle">No emoji found</p>
            ) : (
              <div className="grid grid-cols-9 gap-y-px">
                {section.names.map((name, index) => (
                  <button
                    aria-label={`:${name}:`}
                    className="flex h-8 w-9 items-center justify-center rounded-sm text-[22px] leading-none outline-none hover:bg-alpha-8 focus-visible:bg-alpha-8 [&_img]:size-[22px]"
                    key={name}
                    onClick={() => pick(name)}
                    onFocus={() => setHighlighted(name)}
                    onKeyDown={(event) =>
                      move(
                        event,
                        index +
                          sections
                            .slice(0, sectionIndex)
                            .reduce(
                              (count, item) => count + item.names.length,
                              0
                            )
                      )
                    }
                    tabIndex={name === shown ? 0 : -1}
                    type="button"
                  >
                    <EmojiGlyph name={name} skinTone={tone} />
                  </button>
                ))}
              </div>
            )}
          </Fragment>
        ))}
      </fieldset>
      <div className="relative flex h-15 shrink-0 items-center justify-between gap-2 border-border-subtle border-t px-4 text-[13px] text-ink-muted">
        {capabilities?.linkOut ? (
          <button
            className="rounded border border-border-subtle px-2 py-1 hover:bg-alpha-4"
            onClick={() => open("workspace")}
            type="button"
          >
            Add emoji ↗
          </button>
        ) : (
          <span className="truncate">{shown ? `:${shown}:` : "Emoji"}</span>
        )}
        <button
          aria-expanded={choosingTone}
          aria-label="Choose skin tone"
          className="flex items-center gap-1 rounded px-1 py-1 hover:bg-alpha-4"
          onClick={() => setChoosingTone(!choosingTone)}
          type="button"
        >
          <EmojiGlyph name="raised_hand" skinTone={tone} /> Skin tone
        </button>
        {choosingTone ? (
          <fieldset
            aria-label="Skin tone"
            className={cn(FLOATING_BAR, "absolute right-2 bottom-12 h-auto")}
          >
            {EMOJI_TONES.map((candidate, index) => (
              <button
                aria-label={TONE_LABELS[index]}
                aria-pressed={tone === candidate}
                className={cn(FLOATING_BAR_BUTTON, "size-8 text-xl")}
                key={TONE_LABELS[index]}
                onClick={() => {
                  store(candidate === undefined ? "" : String(candidate));
                  setChoosingTone(false);
                }}
                type="button"
              >
                <EmojiGlyph name="raised_hand" skinTone={candidate} />
              </button>
            ))}
          </fieldset>
        ) : null}
      </div>
    </TabsPrimitive.Root>
  );
}
