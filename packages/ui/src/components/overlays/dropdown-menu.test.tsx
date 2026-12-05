import { afterAll, expect, test } from "bun:test";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { installDom } from "@avazal/ui/lib/test-dom";
import type { HTMLButtonElement as DomButton } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const { restore, window } = installDom();

const previousObserver = Object.getOwnPropertyDescriptor(
  globalThis,
  "MutationObserver"
);
Object.defineProperty(globalThis, "MutationObserver", {
  configurable: true,
  value: window.MutationObserver,
});

afterAll(async () => {
  if (previousObserver) {
    Object.defineProperty(globalThis, "MutationObserver", previousObserver);
  } else {
    Reflect.deleteProperty(globalThis, "MutationObserver");
  }
  await restore();
});

const {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} = await import("@avazal/ui/components/overlays/dropdown-menu");

function ShortcutDropdown({
  disabled,
  onClick,
}: {
  readonly disabled: boolean;
  readonly onClick: () => void;
}) {
  const ref = useShortcutClick<HTMLButtonElement>("f", {});
  return (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={disabled} onClick={onClick} ref={ref}>
        Filter
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Due date</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const activate = {
  shortcut: (origin: DomButton) =>
    origin.dispatchEvent(
      new window.KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key: "f",
      })
    ),
  "synthetic click": (_origin: DomButton, trigger: DomButton) =>
    trigger.click(),
  "pointer press": (_origin: DomButton, trigger: DomButton) =>
    trigger.dispatchEvent(
      new window.PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        pointerType: "mouse",
      })
    ),
};

for (const [name, press] of Object.entries(activate)) {
  for (const disabled of [false, true]) {
    test(`a cold dropdown ${name} activates once with disabled=${disabled}`, async () => {
      const host = window.document.createElement("div");
      window.document.body.append(host);
      const origin = window.document.createElement("button");
      window.document.body.append(origin);
      const root = createRoot(host as never);
      let clicks = 0;
      try {
        await act(() =>
          root.render(
            <ShortcutDropdown
              disabled={disabled}
              onClick={() => {
                clicks += 1;
              }}
            />
          )
        );
        expect(window.document.querySelector('[role="menu"]')).toBeNull();
        const trigger = host.querySelector("button");
        if (trigger === null) {
          throw new Error("Missing dormant dropdown trigger");
        }
        expect(trigger.getAttribute("aria-expanded")).toBeNull();
        origin.focus();
        await act(() => press(origin, trigger));
        await act(() => new Promise((resolve) => setTimeout(resolve, 40)));
        expect(window.document.querySelector('[role="menu"]') !== null).toBe(
          !disabled
        );
        expect(clicks).toBe(disabled ? 0 : 1);
        if (disabled) {
          expect(window.document.activeElement).toBe(origin);
        }
      } finally {
        await act(() => root.unmount());
        host.remove();
        origin.remove();
      }
    });
  }
}

test("compact filter menus preserve checkbox and radio selection", async () => {
  const host = window.document.createElement("div");
  window.document.body.append(host);
  const root = createRoot(host as never);
  const choices: unknown[] = [];

  try {
    await act(() =>
      root.render(
        <DropdownMenu defaultOpen>
          <DropdownMenuTrigger>Filters</DropdownMenuTrigger>
          <DropdownMenuContent look="compact">
            <DropdownMenuCheckboxItem
              closeOnClick={false}
              leadingIndicator={
                <span aria-hidden="true" data-leading-mark="" />
              }
            >
              Include archived
            </DropdownMenuCheckboxItem>
            <DropdownMenuRadioGroup
              defaultValue="day"
              onValueChange={(choice) => choices.push(choice)}
            >
              <DropdownMenuRadioItem
                className={({ checked }) =>
                  checked ? "font-medium" : undefined
                }
                density="compact"
                value="day"
              >
                Today
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem density="compact" value="week">
                This week
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    );
    const menu = window.document.querySelector('[role="menu"]');
    const checkbox = menu?.querySelector<DomButton>(
      '[role="menuitemcheckbox"]'
    );
    const radios = menu?.querySelectorAll<DomButton>('[role="menuitemradio"]');
    const today = radios?.item(0);
    const week = radios?.item(1);
    if (!(checkbox && today && week)) {
      throw new Error("Missing menu choices");
    }
    expect(checkbox.firstElementChild?.hasAttribute("data-leading-mark")).toBe(
      true
    );
    expect(checkbox.querySelector("svg")).toBeNull();
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
    expect(today.getAttribute("aria-checked")).toBe("true");
    expect(today.classList.contains("font-medium")).toBe(true);
    expect(today.classList.contains("h-7")).toBe(true);

    await act(() => checkbox.click());
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    expect(window.document.querySelector('[role="menu"]')).toBe(menu);

    await act(() => week.click());
    expect(choices).toEqual(["week"]);
  } finally {
    await act(() => root.unmount());
    host.remove();
  }
});
