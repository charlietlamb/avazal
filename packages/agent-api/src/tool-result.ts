import { STATUS_CODES } from "node:http";

export const toolText = async (response: Response) => {
  const body = await response.text();
  if (body !== "" || response.ok) {
    return body === "" ? "null" : body;
  }
  return JSON.stringify({
    status: response.status,
    error: STATUS_CODES[response.status] ?? "Error",
  });
};

export const textResult = (isError: boolean, text: string) => ({
  isError,
  content: [{ type: "text" as const, text }],
});
