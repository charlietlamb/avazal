import type { Page } from "@playwright/test";

const OVERLAY_CSS = `
:host { all: initial; }
.cursor {
  position: fixed; left: 0; top: 0; width: 28px; height: 28px;
  opacity: 0; transition: opacity 240ms ease-out;
  will-change: transform; filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.28));
}
.cursor.shown { opacity: 1; }
.cursor svg { display: block; transform-origin: 4px 3px; transition: transform 120ms cubic-bezier(0.23, 1, 0.32, 1); }
.cursor.pressed svg { transform: scale(0.86); }
.ripple {
  position: fixed; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%;
  background: rgb(120 120 128 / 0.28); border: 1.5px solid rgb(120 120 128 / 0.5);
  animation: ripple 560ms cubic-bezier(0.23, 1, 0.32, 1) forwards;
}
@keyframes ripple { from { transform: scale(0.2); opacity: 1; } to { transform: scale(1.35); opacity: 0; } }
.caption {
  position: fixed; left: 50%; bottom: 112px; max-width: 980px;
  transform: translate(-50%, 10px); opacity: 0;
  transition: opacity 320ms cubic-bezier(0.23, 1, 0.32, 1), transform 320ms cubic-bezier(0.23, 1, 0.32, 1);
  padding: 14px 26px 15px; border-radius: 16px;
  background: rgb(20 20 22 / 0.88); color: rgb(250 250 250);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.22), inset 0 0 0 1px rgb(255 255 255 / 0.08);
  backdrop-filter: blur(12px);
  font: 500 25px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; letter-spacing: -0.01em;
  text-align: center; white-space: nowrap;
}
.caption.shown { opacity: 1; transform: translate(-50%, 0); }
.caption small { display: block; margin-top: 3px; font-size: 17px; font-weight: 400; color: rgb(250 250 250 / 0.66); }
`;

const ARROW = `<svg width="28" height="28" viewBox="0 0 28 28"><path d="M5 3.5v19.2l5.1-4.9 3.4 7.6 3.3-1.5-3.4-7.4h7.1z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

interface OverlayOptions {
  readonly arrow: string;
  readonly captions: boolean;
  readonly css: string;
}

const install = ({ captions, css, arrow }: OverlayOptions) => {
  const POSITION = "demo-cursor";
  const mount = () => {
    if (document.getElementById("demo-overlay") !== null) {
      return;
    }
    const host = document.createElement("div");
    host.id = "demo-overlay";
    host.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = css;
    const cursor = document.createElement("div");
    cursor.className = "cursor";
    cursor.innerHTML = arrow;
    const caption = document.createElement("div");
    caption.className = "caption";
    root.append(style, cursor, caption);
    document.documentElement.append(host);

    const place = (x: number, y: number) => {
      cursor.style.transform = `translate3d(${x - 4}px, ${y - 3}px, 0)`;
      cursor.classList.add("shown");
      sessionStorage.setItem(POSITION, JSON.stringify([x, y]));
    };
    const saved = sessionStorage.getItem(POSITION);
    if (saved !== null) {
      const [x, y] = JSON.parse(saved) as [number, number];
      place(x, y);
    }
    window.addEventListener(
      "mousemove",
      (event) => place(event.clientX, event.clientY),
      { capture: true, passive: true }
    );
    window.addEventListener(
      "mousedown",
      (event) => {
        cursor.classList.add("pressed");
        const ripple = document.createElement("div");
        ripple.className = "ripple";
        ripple.style.left = `${event.clientX}px`;
        ripple.style.top = `${event.clientY}px`;
        ripple.addEventListener("animationend", () => ripple.remove());
        root.append(ripple);
      },
      { capture: true, passive: true }
    );
    window.addEventListener(
      "mouseup",
      () => cursor.classList.remove("pressed"),
      { capture: true, passive: true }
    );
    Object.assign(window, {
      demoCaption: (title: string | null, detail?: string) => {
        if (!captions || title === null) {
          caption.classList.remove("shown");
          return;
        }
        caption.textContent = title;
        if (detail !== undefined) {
          const small = document.createElement("small");
          small.textContent = detail;
          caption.append(small);
        }
        caption.classList.add("shown");
      },
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
};

export const installOverlay = (page: Page, captions: boolean) =>
  page.addInitScript(install, { captions, css: OVERLAY_CSS, arrow: ARROW });

export const showCaption = (
  page: Page,
  title: string | null,
  detail?: string
) =>
  page.evaluate(
    ([text, sub]) =>
      (
        window as unknown as {
          demoCaption: (title: string | null, detail?: string) => void;
        }
      ).demoCaption(text, sub),
    [title, detail] as const
  );
