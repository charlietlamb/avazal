import type { ClassificationSource } from "@avazal/schema/mail/ai";

export const isDecided = (source: ClassificationSource | undefined) =>
  source === "jev" || source === "rule";
