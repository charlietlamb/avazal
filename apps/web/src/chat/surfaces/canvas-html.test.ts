import { describe, expect, test } from "bun:test";
import { canvasFragment } from "@/chat/surfaces/canvas-html";
import { useDom } from "@/mail/fixtures/dom";

useDom();

const render = (html: string, title = "Pilot plan") => {
  const host = document.createElement("div");
  host.append(canvasFragment(html, title) ?? "");
  return host.innerHTML;
};

describe("canvasFragment", () => {
  test("strips scripts, event handlers, styles and images", () => {
    expect(
      render(
        '<p onclick="alert(1)" style="color:red">Hi<script>alert(2)</script></p><img src="https://x/y.png" onerror="alert(3)"><iframe src="https://x"></iframe>'
      )
    ).toBe("<p>Hi</p>");
  });

  test("drops javascript links and opens the rest outside", () => {
    expect(
      render(
        '<p><a href="javascript:alert(1)">bad</a> <a href="https://avazal.com">good</a></p>'
      )
    ).toBe(
      '<p><a>bad</a> <a href="https://avazal.com" target="_blank" rel="noreferrer noopener">good</a></p>'
    );
  });

  test("removes a leading heading that repeats the title", () => {
    expect(render("<h1>Pilot plan</h1><h2>Milestones</h2>")).toBe(
      "<h2>Milestones</h2>"
    );
    expect(render("<h1>Another</h1>")).toBe("<h1>Another</h1>");
  });

  test("marks checklist items done or open", () => {
    expect(
      render(
        '<ul class="checklist"><li class="checked">Agree rate card</li><li>Ship layout</li></ul>'
      )
    ).toBe(
      '<ul class="checklist"><li class="checked" data-check="done"><span data-checkbox="" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-7"></path></svg></span>Agree rate card</li><li data-check="open"><span data-checkbox="" aria-hidden="true"></span>Ship layout</li></ul>'
    );
  });

  test("turns checkbox inputs into checklist marks and drops other inputs", () => {
    expect(
      render(
        '<ul><li><input type="checkbox" checked>Done</li></ul><input type="text" value="x">'
      )
    ).toBe(
      '<ul><li data-check="done"><span data-checkbox="" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-7"></path></svg></span>Done</li></ul>'
    );
  });
});
