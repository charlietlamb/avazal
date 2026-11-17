import { OrganizationRemover } from "@avazal/auth/deletion/organization-remover";
import { Effect, Layer } from "effect";
import { OrganizationRemoval } from "../organizations/organization-removal";

export const OrganizationRemoverLive = Layer.effect(
  OrganizationRemover,
  Effect.map(OrganizationRemoval, (removal) => ({ remove: removal.remove }))
);
