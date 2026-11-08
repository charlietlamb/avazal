import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { replaceMissingImages } from "@/mail/email/email-missing-images";

const render = (body: string, surface = "paper") => {
  const { document } = new JSDOM(
    `<html data-surface="${surface}"><body>${body}</body></html>`
  ).window;
  for (const image of document.images) {
    Object.defineProperty(image, "complete", { value: true });
  }
  replaceMissingImages(document);
  return document;
};

const placeholder = (body: string) =>
  render(body).querySelector<HTMLElement>("[data-missing-image]");

describe("replaceMissingImages", () => {
  test("drops a failed image with no declared size", () => {
    const document = render('<p>Hi<img src="x.png" alt="Slack logo"></p>');
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("[data-missing-image]")).toBeNull();
    expect(document.body.textContent).toBe("Hi");
  });

  test("keeps the alt text of an unsized image in plain mail", () => {
    const box = render(
      '<p><img src="cid:x" alt="Screenshot of the error"></p>',
      "app"
    ).querySelector<HTMLElement>("[data-missing-image]");
    expect(box?.dataset.missingImage).toBe("inline");
    expect(box?.textContent).toBe("Screenshot of the error");
  });

  test("keeps an empty box for a failed icon so columns stay aligned", () => {
    const box = placeholder(
      '<img src="x.png" alt="clock icon" width="32" height="32">'
    );
    expect(box?.dataset.missingImage).toBe("blank");
    expect(box?.textContent).toBe("");
    expect(box?.style.width).toBe("32px");
    expect(box?.style.height).toBe("32px");
  });

  test("fills a failed content image with one line of alt text", () => {
    const box = placeholder(
      '<img src="x.gif" alt="Animation of lock and key" style="width:560px;height:200px">'
    );
    expect(box?.dataset.missingImage).toBe("filled");
    expect(box?.textContent).toBe("Animation of lock and key");
    expect(box?.style.lineHeight).toBe("200px");
  });

  test("caps the height of a wide image whose height is unknown", () => {
    const box = placeholder('<img src="x.png" alt="Hero" width="600">');
    expect(box?.style.width).toBe("600px");
    expect(box?.style.height).toBe("120px");
  });

  test("uses the width for an icon with only a width", () => {
    const box = placeholder('<img src="x.png" width="24">');
    expect(box?.dataset.missingImage).toBe("blank");
    expect(box?.style.height).toBe("24px");
  });
});
