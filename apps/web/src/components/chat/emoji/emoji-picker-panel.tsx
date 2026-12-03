import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { TabsPrimitive } from "@avazal/ui/components/tabs/tabs-primitive";
import { cn } from "@avazal/ui/lib/utils";
import {
  AirplaneIcon,
  FlagIcon,
  FootballIcon,
  HamburgerIcon,
  type Icon,
  LeafIcon,
  LightbulbIcon,
  MagnifyingGlassIcon,
  PeaceIcon,
  SlackLogoIcon,
  SmileyIcon,
} from "@phosphor-icons/react";
import { EMOJI_CATEGORIES } from "@/chat/emoji/emoji-search";
import { EmojiGlyph } from "@/components/chat/emoji/emoji-glyph";
import { EmojiPickerFooter } from "@/components/chat/emoji/emoji-picker-footer";
import { useEmojiPicker } from "@/components/chat/emoji/use-emoji-picker";

const ICONS: Readonly<Record<string, Icon>> = {
  people: SmileyIcon,
  nature: LeafIcon,
  food: HamburgerIcon,
  travel: AirplaneIcon,
  activity: FootballIcon,
  objects: LightbulbIcon,
  symbols: PeaceIcon,
  flags: FlagIcon,
};

const TABS = [
  { name: "search", label: "Search", Icon: MagnifyingGlassIcon },
  ...EMOJI_CATEGORIES.map((item) => ({
    ...item,
    Icon: ICONS[item.name] ?? SmileyIcon,
  })),
  { name: "custom", label: "Custom", Icon: SlackLogoIcon },
];

const TINTS = [
  "hover:bg-label-green/35 data-selected:bg-label-green/35",
  "hover:bg-label-blue/35 data-selected:bg-label-blue/35",
  "hover:bg-label-yellow/35 data-selected:bg-label-yellow/35",
  "hover:bg-label-pink/35 data-selected:bg-label-pink/35",
  "hover:bg-label-orange/35 data-selected:bg-label-orange/35",
  "hover:bg-label-violet/35 data-selected:bg-label-violet/35",
] as const;

const HEADING = "mx-1.5 h-6.5 truncate px-3.5 font-bold text-label leading-6.5";

export function EmojiPickerPanel({
  onPick,
}: {
  readonly onPick: (name: string) => void;
}) {
  const {
    addEmoji,
    category,
    tab,
    heading,
    headingOffset,
    headingShift,
    query,
    searching,
    search,
    jump,
    tone,
    store,
    grid,
    rows,
    items,
    size,
    names,
    active,
    preview,
    setSelected,
    claimFocus,
    pick,
    move,
    enter,
  } = useEmojiPicker(onPick);
  const empty = searching && names.length === 0;
  return (
    <TabsPrimitive.Root
      className="flex w-90.25 max-w-full flex-col text-title"
      onValueChange={(value) => jump(String(value))}
      value={tab}
    >
      <TabsPrimitive.List
        aria-label="Emoji categories"
        className="flex h-10.5 shrink-0 border-border-subtle border-b px-2.5 pt-1"
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !empty) {
            event.preventDefault();
            enter(tab);
          }
        }}
      >
        {TABS.map(({ name, label, Icon }) => (
          <TabsPrimitive.Tab
            aria-label={label}
            className="relative flex min-w-0 flex-1 items-start justify-center rounded-t-lg pt-1 text-ink-subtle outline-none after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-ink after:opacity-0 hover:text-ink focus-visible:bg-alpha-8 data-active:text-ink data-active:after:opacity-100"
            key={name}
            title={label}
            value={name}
          >
            <Icon size={20} />
          </TabsPrimitive.Tab>
        ))}
      </TabsPrimitive.List>
      {category === "search" ? (
        <div className="h-14.25 shrink-0 px-4.5 pt-3.5 pb-1.75">
          <input
            aria-label="Search emoji"
            autoFocus
            className="h-9 w-full rounded-md border-control border-ink-subtle bg-transparent px-3 outline-none focus:border-ink-secondary"
            onChange={(event) => search(event.target.value)}
            onKeyDown={(event) => {
              if (event.key.startsWith("Arrow")) {
                move(event, active, false);
              } else if (event.key === "Enter") {
                event.preventDefault();
                const name = active === null ? undefined : names[active];
                if (name) {
                  pick(name);
                }
              }
            }}
            placeholder="Search all emoji"
            value={query}
          />
        </div>
      ) : null}
      <div className="relative overflow-hidden">
        {heading && !empty ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-7 bg-menu/80 pt-px pr-2.5 backdrop-blur-md"
            style={{ transform: `translateY(${headingShift}px)` }}
          >
            <div className={HEADING}>{heading}</div>
          </div>
        ) : null}
        <fieldset
          aria-label="Emoji results"
          className={cn(
            "overflow-y-auto overscroll-contain",
            category === "search" ? "h-77.25" : "h-91.5"
          )}
          ref={grid}
        >
          {empty ? (
            <div className="pt-px">
              <EmptyState variant="inline">
                <EmptyState.Title>No results</EmptyState.Title>
              </EmptyState>
              {addEmoji ? (
                <button
                  className="mx-1.5 px-3.5 text-brand-text text-title hover:underline"
                  onClick={addEmoji}
                  type="button"
                >
                  Add custom emoji
                </button>
              ) : null}
            </div>
          ) : (
            <div className="relative" style={{ height: size }}>
              {items.map((item) => {
                const row = rows[item.index];
                if (row === undefined) {
                  return null;
                }
                return (
                  <div
                    className="absolute inset-x-0 top-0"
                    key={item.key}
                    style={{
                      height: item.size,
                      transform: `translateY(${item.start}px)`,
                    }}
                  >
                    {row.kind === "heading" ? (
                      <h3
                        className={cn(
                          HEADING,
                          "mt-px",
                          row.offset === headingOffset && "invisible"
                        )}
                      >
                        {row.label}
                      </h3>
                    ) : (
                      <div className="flex px-3.75">
                        {row.names.map((name, offset) => {
                          const index = row.start + offset;
                          return (
                            <button
                              aria-label={`:${name}:`}
                              className={cn(
                                "flex h-8 w-9 shrink-0 items-center justify-center rounded-sm text-subject leading-none outline-none [&_img]:size-5.5",
                                TINTS[index % TINTS.length]
                              )}
                              data-index={index}
                              data-selected={index === active}
                              key={name}
                              onClick={() => pick(name)}
                              onFocus={() => setSelected(index)}
                              onKeyDown={(event) => move(event, index)}
                              onMouseEnter={() => setSelected(index)}
                              ref={claimFocus}
                              tabIndex={index === (active ?? 0) ? 0 : -1}
                              type="button"
                            >
                              <EmojiGlyph name={name} skinTone={tone} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </fieldset>
      </div>
      <EmojiPickerFooter
        onAdd={empty ? null : addEmoji}
        onTone={(next) => store(next === undefined ? "" : String(next))}
        preview={preview}
        tone={tone}
      />
    </TabsPrimitive.Root>
  );
}
