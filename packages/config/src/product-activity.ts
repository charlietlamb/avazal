import { Context, Effect, Option, Schema } from "effect";

export const PRODUCT_ORIGIN = "https://www.avazal.com";

const ProductAction = Schema.Literal("inbox_updated", "workspace_sent");
type ProductAction = typeof ProductAction.Type;

export class ProductActivity extends Context.Tag(
  "@avazal/config/ProductActivity"
)<
  ProductActivity,
  { readonly track: (action: ProductAction) => Effect.Effect<void> }
>() {}

export const trackProductActivity = (
  action: ProductAction,
  {
    headers,
    method,
  }: {
    readonly headers: Readonly<Record<string, string | undefined>>;
    readonly method: string;
  }
) =>
  Effect.gen(function* () {
    const activity = yield* Effect.serviceOption(ProductActivity);
    if (Option.isNone(activity)) {
      return;
    }
    if (
      method === "POST" &&
      headers.origin === PRODUCT_ORIGIN &&
      headers["sec-fetch-site"] === "same-origin" &&
      headers.authorization === undefined &&
      headers["sec-gpc"] !== "1" &&
      headers.dnt !== "1"
    ) {
      yield* activity.value.track(action);
    }
  });
