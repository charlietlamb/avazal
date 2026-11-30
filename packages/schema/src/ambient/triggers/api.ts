export const TRIGGERS_PATH = "/v1/triggers";
export const PAST_MATCHES_PATH = `${TRIGGERS_PATH}/matches`;
export const PAST_MATCH_LEVELS_PATH = `${PAST_MATCHES_PATH}/levels`;
export const TRIGGER_RUNS_PATH = `${TRIGGERS_PATH}/runs`;
export const TRIGGER_DESCRIBE_PATH = `${TRIGGERS_PATH}/describe`;
export const TRIGGER_SKIPS_PATH = `${TRIGGERS_PATH}/skips`;
export const TRIGGER_RUN_NOW_PATH = `${TRIGGERS_PATH}/:triggerId/run`;
export const TRIGGER_RETRY_PATH = `${TRIGGER_RUNS_PATH}/:runId/retry`;
