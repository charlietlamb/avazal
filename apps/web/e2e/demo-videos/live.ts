import { demoUrls } from "./demo-stack";

export type LiveEvent =
  | { readonly kind: "next" }
  | { readonly kind: "preset"; readonly preset: string };

const API = `${demoUrls.server}/api/dev/demo`;

const post = async (path: string, body: unknown) => {
  const response = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      `live event failed: ${response.status} ${path} ${await response.text()}`
    );
  }
};

export const fireLive = (event: LiveEvent) =>
  event.kind === "next"
    ? post("next", {})
    : post("fire", { preset: event.preset });
