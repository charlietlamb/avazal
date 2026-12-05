import { ACCESS_AREAS, type Access } from "@/ledger/api/contract/access";

const capitalise = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export const describeAccess = (access: Access): string => {
  const writes = ACCESS_AREAS.filter((area) => access[area] === "write");
  if (writes.length > 0) {
    return `${capitalise(writes.join(", "))} write`;
  }
  const reads = ACCESS_AREAS.some((area) => access[area] === "read");
  return reads ? "Read only" : "No access";
};
