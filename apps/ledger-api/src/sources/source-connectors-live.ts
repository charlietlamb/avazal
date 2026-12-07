import { SourceConnectors } from "@avazal/ledger/api/sources/source-connectors";
import { Effect, Layer } from "effect";
import { makeGithubConnector } from "./github-connector";
import { makeGmailConnector } from "./gmail-connector";
import { makeLinearConnector } from "./linear-connector";
import { makeSlackConnector } from "./slack-connector";

export const SourceConnectorsLive = Layer.effect(
  SourceConnectors,
  Effect.all({
    github: makeGithubConnector,
    linear: makeLinearConnector,
    slack: makeSlackConnector,
    gmail: makeGmailConnector,
  })
);
