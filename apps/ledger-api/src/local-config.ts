import { Viewer } from "@avazal/ledger/store";
import { Config, Layer } from "effect";

export const LOCAL_HOST = "127.0.0.1";

export const localPort = Config.integer("LEDGER_PORT").pipe(
  Config.withDefault(3107),
  Config.validate({
    message: "Expected a TCP port from 1 to 65535",
    validation: (port) => port > 0 && port <= 65_535,
  })
);

export const LocalViewerLive = Layer.effect(
  Viewer,
  Config.nonEmptyString("LEDGER_ORG_ID").pipe(
    Config.map((orgId) => ({ orgId }))
  )
);
