import { demoUrls } from "./demo-stack";

export type LiveEvent =
  | { readonly kind: "next" }
  | { readonly kind: "preset"; readonly preset: string }
  | {
      readonly kind: "email";
      readonly from: string;
      readonly subject: string;
      readonly text: string;
    }
  | {
      readonly kind: "slack";
      readonly channel: string;
      readonly user: string;
      readonly text: string;
      readonly threadTs?: string;
    };

type Route = "fakes" | "trigger";

const ROUTE: Route = process.env.DEMO_LIVE === "trigger" ? "trigger" : "fakes";

const post = async (url: string, body: unknown) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      `live event failed: ${response.status} ${url} ${await response.text()}`
    );
  }
};

const viaTrigger = (event: LiveEvent) => {
  const api = `${demoUrls.server}/api/dev/demo`;
  switch (event.kind) {
    case "next":
      return post(`${api}/next`, {});
    case "preset":
      return post(`${api}/fire`, { preset: event.preset });
    default:
      return post(`${api}/fire`, { custom: event });
  }
};

const viaFakes = (event: LiveEvent) => {
  switch (event.kind) {
    case "email":
      return post(`${demoUrls.gmailControl}/deliver`, {
        from: event.from,
        subject: event.subject,
        text: event.text,
        labelIds: ["INBOX", "UNREAD"],
        internalDate: Date.now(),
      });
    case "slack":
      return post(`${demoUrls.slackControl}/post`, {
        channel: event.channel,
        user: event.user,
        text: event.text,
        threadTs: event.threadTs,
      });
    default:
      throw new Error(
        `"${event.kind}" needs the demo trigger API; run with DEMO_LIVE=trigger`
      );
  }
};

export const fireLive = (event: LiveEvent) =>
  ROUTE === "trigger" ? viaTrigger(event) : viaFakes(event);
