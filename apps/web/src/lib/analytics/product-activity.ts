import {
  PRODUCT_ACTIVITY_PATH,
  PRODUCT_ORIGIN,
  type ProductSurface,
} from "@avazal/schema/analytics/product-activity";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { demoSite } from "@/lib/site/demo-site";

const sent = new Set<ProductSurface>();

export function useProductActivity(
  surface: ProductSurface,
  appVisible: boolean,
  live: {
    readonly data: unknown;
    readonly error?: unknown;
    readonly isPending: boolean;
  }
) {
  const enabled =
    appVisible && !live.isPending && !live.error && Boolean(live.data);
  useEffect(() => {
    if (
      !enabled ||
      desktop !== null ||
      demoSite ||
      window.location.origin !== PRODUCT_ORIGIN ||
      sent.has(surface) ||
      navigator.doNotTrack === "1" ||
      ("globalPrivacyControl" in navigator &&
        navigator.globalPrivacyControl === true)
    ) {
      return;
    }
    sent.add(surface);
    fetch(PRODUCT_ACTIVITY_PATH, {
      method: "POST",
      credentials: "same-origin",
      referrerPolicy: "no-referrer",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(surface),
    }).catch(() => undefined);
  }, [enabled, surface]);
}
