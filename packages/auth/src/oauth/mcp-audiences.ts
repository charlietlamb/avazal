import { mcpResource } from "@avazal/schema/public/oauth";
import { apiOriginsOf } from "@avazal/schema/public/origins";
import type { AuthConfigShape } from "../config";

type AudienceConfig = Pick<AuthConfigShape, "origins" | "url">;

const loopbackWebOrigins = ({ url }: AudienceConfig) =>
  new URL(url).protocol === "http:" ? [url] : [];

export const mcpAudiences = (config: AudienceConfig) =>
  [
    ...new Set([
      ...apiOriginsOf(config.origins),
      ...loopbackWebOrigins(config),
    ]),
  ].map(mcpResource);

export const mcpResourceFor = (config: AudienceConfig, origin: string) =>
  mcpAudiences(config).find((resource) => resource === mcpResource(origin)) ??
  mcpResource(config.origins.api);
