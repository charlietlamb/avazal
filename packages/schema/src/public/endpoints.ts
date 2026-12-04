export const API_ORIGIN = "https://api.avazal.com";
export const WORK_API_ORIGIN = "https://api.work.avazal.com";
export const WORK_ORIGIN = "https://work.avazal.com";
export const SITE_ORIGIN = "https://www.avazal.com";
export const ICON_URL = `${SITE_ORIGIN}/icon.png`;
export const API_PATH = "/v1";
export const MCP_PATH = "/mcp";
export const OPENAPI_PATH = `${API_PATH}/openapi.json`;
export const API_REFERENCE_PATH = `${API_PATH}/docs`;
export const RUN_STATUS_PATH = `${API_PATH}/runs.status`;

export const API_KEY_PREFIX = "avz_";
export const API_KEY_EXAMPLE = `${API_KEY_PREFIX}…`;
export const API_KEY_ENV = "AVAZAL_API_KEY";
export const API_URL_ENV = "AVAZAL_URL";

export const operationPath = (operation: string) => `${API_PATH}/${operation}`;

export const operationOf = (path: string) => path.replace(`${API_PATH}/`, "");
