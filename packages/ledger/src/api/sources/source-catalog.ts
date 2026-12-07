import { WEBHOOK_NAME } from "../../sources/generic/webhook-name";
import type { SourceConnectorsShape } from "./source-connectors";
import type { SourceCatalog } from "./sources-schema";

type Entry = (typeof SourceCatalog.Type)["items"][number];

const oauth = (available: boolean) => (available ? (["oauth"] as const) : []);

export const catalogOf = ({
  github,
  linear,
  slack,
  gmail,
}: SourceConnectorsShape): readonly Entry[] => [
  {
    id: "cat_webhook",
    kind: "webhook",
    name: WEBHOOK_NAME,
    connects: ["webhook"],
  },
  {
    id: "cat_github",
    kind: "github",
    name: "GitHub",
    connects: [...oauth(github.available), "webhook"],
    target: "repo",
  },
  {
    id: "cat_slack",
    kind: "slack",
    name: "Slack",
    connects: oauth(slack.available),
    target: "channel",
  },
  {
    id: "cat_linear",
    kind: "linear",
    name: "Linear",
    connects: oauth(linear.available),
    target: "team",
  },
  {
    id: "cat_gmail",
    kind: "gmail",
    name: "Gmail",
    connects: oauth(gmail.available),
    target: "label",
  },
];
