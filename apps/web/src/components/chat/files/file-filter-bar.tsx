import type { FileFilter, FileSort } from "@avazal/schema/chat-surfaces";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { filterLabel, MORE_FILTERS, PRIMARY_FILTERS } from "@/chat/file-kinds";
import { type FilesLayout, setSurfacesUi } from "@/chat/surfaces-ui";
import {
  CaretDownIcon,
  GridViewIcon,
  ListViewIcon,
} from "@/components/chat/surfaces/surface-icons";
import { FLOATING_MENU, MENU_ITEM } from "@/components/mail/floating-menu";

const CHIP =
  "flex h-6 shrink-0 items-center gap-1 rounded-md px-2 font-medium text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:text-icon";
const CHIP_ACTIVE = "bg-tab-active text-ink ring-1 ring-tab-edge ring-inset";
const CHIP_IDLE = "text-ink-muted hover:text-ink-secondary";

const SORT_LABEL: Readonly<Record<FileSort, string>> = {
  recent: "Recent",
  name: "Name",
  size: "Size",
};

const SORTS: readonly FileSort[] = ["recent", "name", "size"];

function Menu({
  children,
  trigger,
}: {
  readonly children: ReactNode;
  readonly trigger: ReactNode;
}) {
  return (
    <DropdownMenu modal={false}>
      {trigger}
      <DropdownMenuContent align="end" className={cn(FLOATING_MENU, "w-40")}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LayoutToggle({ layout }: { readonly layout: FilesLayout }) {
  const segment = (value: FilesLayout, label: string, icon: ReactNode) => (
    <button
      aria-label={label}
      aria-pressed={layout === value}
      className={cn(
        "flex h-5 w-5.5 shrink-0 items-center justify-center rounded-sm text-icon outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
        layout === value && "bg-tab-active text-ink-secondary"
      )}
      onClick={() => setSurfacesUi({ layout: value })}
      type="button"
    >
      {icon}
    </button>
  );
  return (
    <div className="flex h-6 shrink-0 items-center rounded-md p-0.5 ring-1 ring-border ring-inset">
      {segment("list", "List view", <ListViewIcon />)}
      {segment("grid", "Grid view", <GridViewIcon />)}
    </div>
  );
}

export function FileFilterBar({
  filter,
  layout,
  sort,
}: {
  readonly filter: FileFilter;
  readonly layout: FilesLayout;
  readonly sort: FileSort;
}) {
  const moreActive = MORE_FILTERS.includes(filter);
  return (
    <div className="flex h-12 shrink-0 items-center gap-1.5 px-6">
      {PRIMARY_FILTERS.map((option) => (
        <button
          aria-pressed={option === filter}
          className={cn(CHIP, option === filter ? CHIP_ACTIVE : CHIP_IDLE)}
          key={option}
          onClick={() => setSurfacesUi({ filter: option, selectedFile: null })}
          type="button"
        >
          {filterLabel(option)}
        </button>
      ))}
      <Menu
        trigger={
          <DropdownMenuTrigger
            className={cn(CHIP, moreActive ? CHIP_ACTIVE : CHIP_IDLE)}
          >
            {moreActive ? filterLabel(filter) : "More"}
            <CaretDownIcon />
          </DropdownMenuTrigger>
        }
      >
        {MORE_FILTERS.map((option) => (
          <DropdownMenuItem
            className={MENU_ITEM}
            key={option}
            onClick={() =>
              setSurfacesUi({ filter: option, selectedFile: null })
            }
          >
            {filterLabel(option)}
          </DropdownMenuItem>
        ))}
      </Menu>
      <span className="flex-1" />
      <Menu
        trigger={
          <DropdownMenuTrigger
            className={cn(
              CHIP,
              "font-normal text-ink-faint hover:text-ink-muted"
            )}
          >
            {SORT_LABEL[sort]}
            <CaretDownIcon />
          </DropdownMenuTrigger>
        }
      >
        {SORTS.map((option) => (
          <DropdownMenuItem
            className={MENU_ITEM}
            key={option}
            onClick={() => setSurfacesUi({ sort: option })}
          >
            {SORT_LABEL[option]}
          </DropdownMenuItem>
        ))}
      </Menu>
      <LayoutToggle layout={layout} />
    </div>
  );
}
