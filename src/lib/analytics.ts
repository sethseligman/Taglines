import { track } from "@vercel/analytics";

/** Every custom event Taglines sends to Vercel Web Analytics. */
export type AnalyticsEvent =
  | "daily_started"
  | "daily_finished"
  | "bob_promo_shown"
  | "bob_promo_clicked"
  | "bob_promo_dismissed";

export function trackEvent(
  name: AnalyticsEvent,
  data?: Record<string, string | number | boolean>
): void {
  track(name, data);
}
