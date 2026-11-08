export const CLOSE_URL = "https://avazal.invalid/close-sign-in";

export const CLOSE_BUTTON = `(() => {
  if (document.getElementById("avazal-close-sign-in")) {
    return;
  }
  const button = document.createElement("button");
  button.id = "avazal-close-sign-in";
  button.type = "button";
  button.textContent = "Cancel";
  button.setAttribute("style", "position:fixed;top:14px;right:14px;z-index:2147483647;padding:6px 12px;border-radius:6px;border:1px solid rgba(0,0,0,0.15);background:#fff;color:#1d1c1d;font:500 13px/18px -apple-system,system-ui,sans-serif;cursor:pointer");
  button.addEventListener("click", () => {
    location.href = ${JSON.stringify(CLOSE_URL)};
  });
  document.documentElement.append(button);
})()`;

export const preparePage = (email: string | null) => `(() => {
  document.getElementById("onetrust-reject-all-handler")?.click();
  const email = ${JSON.stringify(email)};
  const input = document.querySelector('[data-qa="email_field"]');
  if (email === null || !(input instanceof HTMLInputElement)) {
    return false;
  }
  if (input.value === "") {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, email);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.focus();
  }
  return input.value === email;
})()`;
