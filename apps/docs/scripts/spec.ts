import { API_ORIGIN } from "@avazal/schema/public/endpoints";
import { PublicApi } from "@avazal/schema/public/public-api";
import { OpenApi } from "@effect/platform";

export interface ComponentSchema {
  readonly description?: string;
  readonly pattern?: string;
}

export interface Spec {
  readonly components: {
    readonly schemas: Readonly<Record<string, ComponentSchema>>;
  };
  readonly paths: Record<
    string,
    { readonly post?: { readonly tags?: readonly string[] } }
  >;
}

export const specOf = () => ({
  ...OpenApi.fromApi(PublicApi),
  servers: [{ url: API_ORIGIN, description: "Avazal" }],
});
