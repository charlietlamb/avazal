import { ambiguousIdentity } from "./ambiguous-identity";
import { decoys } from "./decoys";
import { deliveryCorrections } from "./delivery-corrections";
import { longRunningWork } from "./long-running-work";
import { missedFeedback } from "./missed-feedback";
import { pagingCorrections } from "./paging-corrections";
import { paraphrase } from "./paraphrase";
import type { Scenario } from "./scenario";
import { sharedDeployment } from "./shared-deployment";

export const scenarios: readonly Scenario[] = [
  missedFeedback,
  longRunningWork,
  sharedDeployment,
  decoys,
  paraphrase,
  ambiguousIdentity,
  deliveryCorrections,
  pagingCorrections,
];
