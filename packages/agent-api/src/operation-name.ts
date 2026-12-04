export const operationName = (base: string, path: string) =>
  path.replace(`${base}/`, "").replace(".", "_");
