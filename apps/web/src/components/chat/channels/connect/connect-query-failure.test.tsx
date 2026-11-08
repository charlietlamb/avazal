import { expect, test } from "bun:test";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import { renderToStaticMarkup } from "react-dom/server";
import { ConnectQueryFailure } from "@/components/chat/channels/connect/connect-query-failure";
import { ApiError } from "@/lib/network/api";

const render = (error: unknown) =>
  renderToStaticMarkup(
    <ConnectQueryFailure
      error={error}
      installing={false}
      onInstall={() => undefined}
      onRefresh={() => undefined}
      refreshing={false}
    />
  );
test("generic read failures offer refresh without requesting new grants", () => {
  for (const error of [
    new TypeError("Failed to fetch"),
    new ApiError("/test", 503),
    new ApiError("/test", 403),
    new ApiError(
      "/test",
      422,
      new ChatRejected({
        reason: "Only workspace admins can review invitations",
      })
    ),
  ]) {
    const html = render(error);
    expect(html).toContain("Refresh");
    expect(html).not.toContain("Install Slack Connect");
    expect(html).not.toContain("Reconnect Slack");
    expect(html).not.toContain("Authorize Avazal");
  }
});
test("typed missing installation and revoked credentials offer their distinct recovery", () => {
  for (const [recovery, label] of [
    ["installSlackConnect", "Install Slack Connect"],
    ["reconnectSlackConnect", "Reconnect Slack Connect"],
    ["reconnectSlack", "Reconnect Slack"],
  ] as const) {
    const html = render(
      new ApiError(
        "/test",
        422,
        new ChatRejected({ reason: "Access unavailable", recovery })
      )
    );
    expect(html).toContain(label);
    expect(html).toContain("Refresh");
  }
});
