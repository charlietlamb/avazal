import { slackChannel } from "eve/channels/slack";

export default slackChannel({ api: { apiBaseUrl: "http://127.0.0.1:4399/api/" } });
