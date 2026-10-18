import { HealthResponseSchema } from "@avazal/schema/api";
import { json } from "../../http/json";

export const handleHealth = () => json(HealthResponseSchema, { ok: true });
