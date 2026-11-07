import { describe, expect, test } from "bun:test";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { Window } from "happy-dom";
import {
  type DocumentFileHref,
  documentMarkup,
} from "@/documents/document/document-html";
import {
  openSlackTokenOnClick,
  type SlackTokenTarget,
} from "@/documents/slack/slack-token-click";
import { NO_LABELS } from "@/documents/slack/slack-tokens";
import { openObjectOnClick } from "@/objects/use-open-object-link";

const NOW = new Date("2026-10-20T12:00:00Z");
const NO_FILES: DocumentFileHref = () => null;
const PERMALINK =
  "https://example.slack.com/archives/C024BE91L/p1792922400123456";

const render = (markdown: string) => {
  const host = new Window().document.createElement("div");
  host.innerHTML = documentMarkup(markdown, {
    fileHref: NO_FILES,
    labels: NO_LABELS,
    now: NOW,
  });
  return host as unknown as HTMLElement;
};

const click = (
  target: Element | null,
  keys: Partial<Record<"metaKey" | "shiftKey" | "ctrlKey", boolean>> = {}
) => {
  let prevented = false;
  return {
    event: {
      altKey: false,
      button: 0,
      ctrlKey: keys.ctrlKey ?? false,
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

const opener = () => {
  const opened: SlackTokenTarget[] = [];
  return {
    opened,
    handle: openSlackTokenOnClick((target) => {
      opened.push(target);
      return true;
    }),
  };
};

describe("clickable canvas tokens", () => {
  test("marks member and channel chips as links to their profile and channel", () => {
    const host = render("<@U0123ABC> in <#C024BE91L|general> and ![](@U0999)");
    expect(
      [...host.querySelectorAll("[data-member-link]")].map((node) =>
        node.getAttribute("data-member-link")
      )
    ).toEqual(["U0123ABC", "U0999"]);
    const channel = host.querySelector("[data-channel-link]");
    expect(channel?.getAttribute("data-channel-link")).toBe("C024BE91L");
    expect(channel?.getAttribute("role")).toBe("link");
    expect(channel?.getAttribute("tabindex")).toBe("0");
  });

  test("leaves broadcasts, groups and dates as plain chips", () => {
    const host = render(
      "<!here> <!subteam^S1|@design> <!date^1792922400^{date_short}|26 Oct>"
    );
    expect(host.querySelectorAll("[data-slack-token]")).toHaveLength(3);
    expect(host.querySelectorAll("[role=link]")).toHaveLength(0);
  });

  test("a plain click on a member chip opens the profile", () => {
    const { opened, handle } = opener();
    const host = render("Owner <@U0123ABC>");
    const { event, prevented } = click(
      host.querySelector("[data-member-link]")
    );
    expect(handle(event)).toBe(true);
    expect(prevented()).toBe(true);
    expect(opened).toEqual([{ kind: "member", id: "U0123ABC" }]);
  });

  test("a plain click on a channel chip opens the channel", () => {
    const { opened, handle } = opener();
    const host = render("::: {.callout}\nSee <#C024BE91L>\n:::");
    expect(handle(click(host.querySelector("[data-channel-link]")).event)).toBe(
      true
    );
    expect(opened).toEqual([{ kind: "channel", id: "C024BE91L" }]);
  });

  test("modified clicks and non-link chips keep editor behaviour", () => {
    const { opened, handle } = opener();
    const host = render("<@U0123ABC> <!here>");
    const member = host.querySelector("[data-member-link]");
    expect(handle(click(member, { metaKey: true }).event)).toBe(false);
    expect(handle(click(member, { shiftKey: true }).event)).toBe(false);
    expect(handle(click(member, { ctrlKey: true }).event)).toBe(false);
    expect(
      handle(click(host.querySelector("[data-slack-token='<!here>']")).event)
    ).toBe(false);
    expect(handle(click(host.querySelector("span:not([role])")).event)).toBe(
      false
    );
    expect(opened).toEqual([]);
  });

  test("an unresolvable chip falls through to the next handler", () => {
    const handle = openSlackTokenOnClick(() => false);
    const { event, prevented } = click(
      render("<#C0UNKNOWN>").querySelector("[data-channel-link]")
    );
    expect(handle(event)).toBe(false);
    expect(prevented()).toBe(false);
  });
});

describe("Slack message links in canvases", () => {
  test("render as links the app routes into chat", () => {
    const host = render(`[Ayush: "@John can u check this"](${PERMALINK})`);
    const link = host.querySelector("a");
    expect(link?.getAttribute("href")).toBe(PERMALINK);
    expect(parseRef(PERMALINK, null)).toEqual({
      _tag: "ChatRef",
      conversation: "C024BE91L",
      message: "1792922400.123456",
      thread: null,
    });
    const opened: string[] = [];
    const handle = openObjectOnClick((url) => {
      opened.push(url);
      return parseRef(url, null) !== null;
    });
    const label = link?.firstChild?.parentElement ?? null;
    expect(handle(click(label).event)).toBe(true);
    expect(opened).toEqual([PERMALINK]);
  });

  test("external links stay external", () => {
    const opened: string[] = [];
    const handle = openObjectOnClick((url) => {
      opened.push(url);
      return parseRef(url, null) !== null;
    });
    const link = render("[Avazal](https://avazal.com)").querySelector("a");
    expect(handle(click(link).event)).toBe(false);
    expect(opened).toEqual(["https://avazal.com/"]);
  });
});
