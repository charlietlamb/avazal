export const API_ORIGIN = "https://api.avazal.com";
export const WORK_API_ORIGIN = "https://api.work.avazal.com";
export const SITE_ORIGIN = "https://www.avazal.com";
export const ICON_URL = `${SITE_ORIGIN}/icon.png`;
export const DASHBOARD_API_PATH = "/v1";
export const WORKSPACE_PATH = "/workspace";
export const API_PATH = `${WORKSPACE_PATH}/v1` as const;
export const MCP_PATH = `${WORKSPACE_PATH}/mcp`;
export const OPENAPI_PATH = `${API_PATH}/openapi.json` as const;
export const API_REFERENCE_PATH = `${API_PATH}/docs` as const;
export const RUN_STATUS_PATH = `${API_PATH}/runs.status` as const;

export const API_KEY_PREFIX = "avz_";
export const API_KEY_EXAMPLE = `${API_KEY_PREFIX}…`;
export const API_KEY_ENV = "AVAZAL_API_KEY";
export const API_URL_ENV = "AVAZAL_URL";

export const operationPath = <A extends string>(operation: A) =>
  `${API_PATH}/${operation}` as const;

export const APPROVAL_OPERATIONS = {
  create: "createApproval",
  status: "approvalStatus",
  withdraw: "withdrawApproval",
} as const;

export const approvalPath = (action: keyof typeof APPROVAL_OPERATIONS) =>
  operationPath(`runs.${APPROVAL_OPERATIONS[action]}`);

const approvalPaths = new Set<string>([
  approvalPath("create"),
  approvalPath("status"),
  approvalPath("withdraw"),
]);

export const isApprovalPath = (path: string) => approvalPaths.has(path);

export const operationOf = (path: string) => path.replace(`${API_PATH}/`, "");
