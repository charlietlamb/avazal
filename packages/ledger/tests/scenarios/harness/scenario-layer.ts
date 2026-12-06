import { Layer } from "effect";
import { LinkModelLive } from "../../../src/links/model/link-model-live";
import { LinkStoreLive } from "../../../src/links/store/link-store-live";
import { WorkDeriverLive } from "../../../src/work/store/work-deriver-live";
import { linkerWith } from "../../support/test-linker";
import { slackServices } from "../../support/test-slack";
import { withStore } from "../../support/test-store";
import { askServices } from "./ask-services";
import { scenarioJudge } from "./scenario-judge";

const layerJudging = (judge: boolean) =>
  withStore(
    Layer.mergeAll(
      linkerWith(scenarioJudge),
      LinkStoreLive,
      WorkDeriverLive.pipe(Layer.provide(LinkModelLive)),
      askServices(judge)
    ).pipe(Layer.provideMerge(slackServices))
  );

export const scenarioLayer = layerJudging(true);

export const judgeOffLayer = layerJudging(false);

export type ScenarioServices = Layer.Layer.Success<typeof scenarioLayer>;
