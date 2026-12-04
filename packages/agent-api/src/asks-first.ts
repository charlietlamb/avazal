import type { ApiOperation } from "./api-operation";

export const asksFirst = (
  operation: Pick<ApiOperation<unknown>, "askFirst" | "askFirstWhen">,
  input: Readonly<Record<string, unknown>>
) =>
  operation.askFirst ||
  (operation.askFirstWhen !== null &&
    input[operation.askFirstWhen] !== undefined);
