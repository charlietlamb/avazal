import { Kbd, KbdChord } from "@avazal/ui/components/kbd";
import {
  BESIDE_MENU_OFFSET,
  MENU_CARET,
  MENU_ITEM,
  MENU_LABEL,
  MENU_SEPARATOR,
  MENU_SURFACE,
  POPUP_MOTION,
} from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { CaretRightIcon, CheckIcon } from "@phosphor-icons/react";
import {
  type ComponentProps,
  createContext,
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

const MENU_ITEM_CLASS = cn("group/dropdown-menu-item", MENU_ITEM);

type MenuPopupProps = MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "anchor" | "side" | "sideOffset"
  > &
  Pick<MenuPrimitive.Portal.Props, "container" | "keepMounted">;

function MenuPopup({
  align,
  anchor,
  alignOffset,
  container,
  keepMounted,
  side,
  sideOffset = 4,
  className,
  ...props
}: MenuPopupProps) {
  return (
    <MenuPrimitive.Portal container={container} keepMounted={keepMounted}>
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="isolate z-50 outline-none"
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          className={cn(
            "no-scrollbar max-h-(--available-height) max-w-(--available-width) overflow-y-auto",
            MENU_SURFACE,
            POPUP_MOTION,
            className
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

type Wake = "focus" | "open" | "pointer" | "press";

const WakeMenuContext = createContext<((wake: Wake) => void) | null>(null);
const WokenByContext = createContext<Wake | null>(null);

export function DropdownMenu(props: MenuPrimitive.Root.Props) {
  const [wake, setWake] = useState<Wake | null>(
    props.open || props.defaultOpen ? "open" : null
  );
  const wakeUp = useCallback((next: Wake) => {
    flushSync(() => {
      setWake((woken) => (woken === "press" ? woken : next));
    });
  }, []);
  if (props.open && !wake) {
    setWake("open");
  }
  if (!wake) {
    return (
      <WakeMenuContext.Provider value={wakeUp}>
        {typeof props.children === "function"
          ? props.children({ payload: undefined })
          : props.children}
      </WakeMenuContext.Provider>
    );
  }
  return (
    <WakeMenuContext.Provider value={null}>
      <WokenByContext.Provider value={wake}>
        <MenuPrimitive.Root {...props} />
      </WokenByContext.Provider>
    </WakeMenuContext.Provider>
  );
}

export function DropdownMenuTrigger(props: MenuPrimitive.Trigger.Props) {
  const wake = useContext(WakeMenuContext);
  return wake ? (
    <DormantTrigger wake={wake} {...props} />
  ) : (
    <LiveTrigger {...props} />
  );
}

function LiveTrigger({ ref, ...props }: MenuPrimitive.Trigger.Props) {
  const wokenBy = useContext(WokenByContext);
  const node = useRef<HTMLElement | null>(null);
  const attach = useCallback(
    (element: HTMLElement | null) => {
      node.current = element;
      return assignRef(ref, element);
    },
    [ref]
  );
  useEffect(() => {
    if (wokenBy === "focus" || wokenBy === "press") {
      node.current?.focus();
    }
    if (wokenBy !== "press") {
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (node.current?.getAttribute("aria-expanded") !== "true") {
        node.current?.click();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [wokenBy]);
  return <MenuPrimitive.Trigger ref={attach} {...props} />;
}

function DormantTrigger({
  className,
  closeDelay: _closeDelay,
  delay: _delay,
  disabled = false,
  handle: _handle,
  nativeButton = true,
  openOnHover,
  payload: _payload,
  ref,
  render,
  style,
  wake,
  ...props
}: MenuPrimitive.Trigger.Props & { readonly wake: (wake: Wake) => void }) {
  const state = { disabled, open: false };
  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      {
        "aria-haspopup": "menu",
        className:
          typeof className === "function" ? className(state) : className,
        disabled: nativeButton ? disabled : undefined,
        onClickCapture: (event) => {
          if (!(disabled || event.defaultPrevented) && event.detail === 0) {
            event.preventDefault();
            event.stopPropagation();
            wake("press");
          }
        },
        onFocus: () => wake("focus"),
        onPointerDown: (event) =>
          wake(event.button === 0 ? "press" : "pointer"),
        onPointerEnter: openOnHover ? () => wake("pointer") : undefined,
        style: typeof style === "function" ? style(state) : style,
        type: nativeButton ? "button" : undefined,
      },
      props
    ),
    ref,
    render,
    state,
  });
}

function assignRef<T>(ref: Ref<T> | undefined, node: T | null) {
  if (typeof ref === "function") {
    return ref(node);
  }
  if (ref) {
    ref.current = node;
  }
}

export type DropdownMenuActions = MenuPrimitive.Root.Actions;

export const DropdownMenuSub = MenuPrimitive.SubmenuRoot;

export const DropdownMenuGroup = MenuPrimitive.Group;

export function DropdownMenuLabel({
  className,
  ...props
}: MenuPrimitive.GroupLabel.Props) {
  return (
    <MenuPrimitive.GroupLabel
      className={cn(MENU_LABEL, className)}
      {...props}
    />
  );
}

export function DropdownMenuSubTrigger({
  caret = true,
  children,
  className,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & { readonly caret?: boolean }) {
  return (
    <MenuPrimitive.SubmenuTrigger
      className={cn(MENU_ITEM_CLASS, className)}
      {...props}
    >
      {children}
      {caret ? (
        <CaretRightIcon aria-hidden="true" className={MENU_CARET} />
      ) : null}
    </MenuPrimitive.SubmenuTrigger>
  );
}

export function DropdownMenuSubContent({
  className,
  ...props
}: MenuPopupProps) {
  return (
    <MenuPopup
      align="start"
      alignOffset={-4}
      className={cn("min-w-48", className)}
      side="right"
      sideOffset={BESIDE_MENU_OFFSET}
      {...props}
    />
  );
}

export function DropdownMenuContent({ className, ...props }: MenuPopupProps) {
  const dormant = useContext(WakeMenuContext);
  if (dormant) {
    return null;
  }
  return (
    <MenuPopup
      align="start"
      className={cn("min-w-(--anchor-width)", className)}
      side="bottom"
      {...props}
    />
  );
}

export function DropdownMenuItem({
  className,
  ...props
}: MenuPrimitive.Item.Props) {
  return (
    <MenuPrimitive.Item className={cn(MENU_ITEM_CLASS, className)} {...props} />
  );
}

export function DropdownMenuCheckboxItem({
  children,
  className,
  ...props
}: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem
      className={cn(MENU_ITEM_CLASS, className)}
      {...props}
    >
      {children}
      <MenuPrimitive.CheckboxItemIndicator
        className="ml-auto text-ink data-unchecked:invisible [&_svg]:size-3"
        keepMounted
      >
        <CheckIcon aria-hidden="true" weight="bold" />
      </MenuPrimitive.CheckboxItemIndicator>
    </MenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      className={cn(MENU_SEPARATOR, className)}
      {...props}
    />
  );
}

export function DropdownMenuShortcut({
  className,
  keys,
  ...props
}: ComponentProps<typeof Kbd> & { readonly keys?: string }) {
  const shortcutClassName = cn(
    "ml-auto bg-chip text-ink-subtle shadow-none",
    className
  );
  return keys === undefined ? (
    <Kbd className={shortcutClassName} {...props} />
  ) : (
    <KbdChord className={shortcutClassName} keys={keys} {...props} />
  );
}
