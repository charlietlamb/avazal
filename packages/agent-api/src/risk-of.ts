import type { ApiOperation } from "./api-operation";
import type { Risk } from "./risk";

export const riskOf = (
  operation: Pick<ApiOperation<unknown>, "risk" | "inAppWhen">,
  input: Readonly<Record<string, unknown>>
): Risk =>
  operation.inAppWhen !== null && input[operation.inAppWhen] === true
    ? "inApp"
    : operation.risk;
