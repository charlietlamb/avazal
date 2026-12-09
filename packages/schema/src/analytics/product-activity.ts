import { Schema } from "effect";

export const PRODUCT_ORIGIN = "https://www.avazal.com";
export const PRODUCT_ACTIVITY_BODY_LIMIT = 32;
export const PRODUCT_ACTIVITY_PATH = "/api/product-activity";
export const ProductSurface = Schema.Literal("ledger", "workspace");
export type ProductSurface = typeof ProductSurface.Type;
