import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { pressedLink } from "@/lib/input/press-navigation";

const ORIGIN = "https://app.avazal.test";

const setup = (html: string, at = "/w/chat?conversation=chcv_a") => {
  const window = new Window({ url: `${ORIGIN}${at}` });
  window.document.body.innerHTML = html;
  const press = (
    selector: string,
    init: { button?: number; metaKey?: boolean } = {}
  ) => {
    const target = window.document.querySelector(selector);
    const event = new window.MouseEvent("mousedown", {
      bubbles: true,
      button: init.button ?? 0,
      metaKey: init.metaKey ?? false,
    });
    Object.defineProperty(event, "target", { value: target });
    return (
      pressedLink(
        event as unknown as MouseEvent,
        window.location as unknown as Location
      )?.href ?? null
    );
  };
  return press;
};

describe("pressedLink", () => {
  test("navigates opted-in links on a plain primary press", () => {
    const press = setup(
      '<a data-press-navigate href="/w/chat?conversation=chcv_b"><span id="label">design</span></a>'
    );
    expect(press("#label")).toBe("/w/chat?conversation=chcv_b");
  });

  test("ignores links that did not opt in, modified presses and other buttons", () => {
    const press = setup(
      '<a id="plain" href="/w/chat?conversation=chcv_b">a</a><a id="opted" data-press-navigate href="/w/chat?conversation=chcv_b">b</a>'
    );
    expect(press("#plain")).toBeNull();
    expect(press("#opted", { metaKey: true })).toBeNull();
    expect(press("#opted", { button: 1 })).toBeNull();
  });

  test("ignores the current page, new windows, downloads and other origins", () => {
    const press = setup(
      [
        '<a id="here" data-press-navigate href="/w/chat?conversation=chcv_a">a</a>',
        '<a id="blank" data-press-navigate target="_blank" href="/w/files">b</a>',
        '<a id="download" data-press-navigate download href="/w/files">c</a>',
        '<a id="away" data-press-navigate href="https://slack.com/x">d</a>',
      ].join("")
    );
    expect(press("#here")).toBeNull();
    expect(press("#blank")).toBeNull();
    expect(press("#download")).toBeNull();
    expect(press("#away")).toBeNull();
  });
});
