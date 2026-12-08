const TEAM_ID = /^T[A-Z0-9]+$/;
const CHANNEL_ID = /^[CGD][A-Z0-9]+$/;
const MESSAGE_TS = /^\d{10,12}\.\d{6}$/;

export const slackSourceUrl = (
  value: string | undefined,
  channelId?: string
) => {
  if (value === undefined || !URL.canParse(value)) {
    return;
  }
  const parsed = new URL(value);
  if (
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.origin !== "https://slack.com" ||
    parsed.pathname !== "/app_redirect"
  ) {
    return;
  }
  const team = parsed.searchParams.get("team") ?? "";
  const channel = parsed.searchParams.get("channel") ?? "";
  const timestamp = parsed.searchParams.get("message_ts") ?? "";
  if (
    !(
      TEAM_ID.test(team) &&
      CHANNEL_ID.test(channel) &&
      (channelId === undefined || channel === channelId) &&
      MESSAGE_TS.test(timestamp)
    )
  ) {
    return;
  }
  const params = new URLSearchParams({ team, channel, message_ts: timestamp });
  return `https://slack.com/app_redirect?${params}`;
};
