import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { openObjectOnClick } from "@/objects/use-open-object-link";

const link = (href: string) => {
  const document = new Window().document;
  const anchor = document.createElement("a");
  anchor.setAttribute("href", href);
  const label = document.createElement("span");
  anchor.append(label);
  return label as unknown as Element;
};

const click = (
  target: Element,
  keys: Partial<Record<"metaKey" | "shiftKey", boolean>> = {}
) => {
  let prevented = false;
  return {
    event: {
      altKey: false,
      button: 0,
      ctrlKey: false,
      metaKey: keys.metaKey ?? false,
      shiftKey: keys.shiftKey ?? false,
      target,
      preventDefault: () => {
        prevented = true;
      },
    },
    prevented: () => prevented,
  };
};

describe("openObjectOnClick", () => {
  const opened: string[] = [];
  const handle = openObjectOnClick((url) => {
    opened.push(url);
    return url.includes("calendar");
  });

  test("a plain click on an object link opens it in the app", () => {
    const { event, prevented } = click(
      link("https://www.google.com/calendar/event?eid=abc")
    );
    expect(handle(event)).toBe(true);
    expect(prevented()).toBe(true);
  });

  test("other links and modified clicks keep the browser's behaviour", () => {
    const other = click(link("https://example.com/"));
    expect(handle(other.event)).toBe(false);
    expect(other.prevented()).toBe(false);
    const withCommand = click(
      link("https://www.google.com/calendar/event?eid=abc"),
      { metaKey: true }
    );
    expect(handle(withCommand.event)).toBe(false);
    expect(withCommand.prevented()).toBe(false);
  });
});
