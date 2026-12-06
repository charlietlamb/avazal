import { Layer } from "effect";
import { LinkModelLive } from "../../../src/links/model/link-model-live";
import { LinkStoreLive } from "../../../src/links/store/link-store-live";
import { WorkDeriverLive } from "../../../src/work/store/work-deriver-live";
import { linkerWith } from "../../support/test-linker";
import { slackServices } from "../../support/test-slack";
import { withStore } from "../../support/test-store";
import { scenarioJudge } from "./scenario-judge";

export const scenarioLayer = withStore(
  Layer.mergeAll(
    linkerWith(scenarioJudge),
    LinkStoreLive,
    WorkDeriverLive.pipe(Layer.provide(LinkModelLive))
  ).pipe(Layer.provideMerge(slackServices))
);
