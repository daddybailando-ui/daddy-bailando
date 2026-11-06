/**
 * Plausible custom events (PRD section 15). Plausible needs no cookies. Calls are safe
 * before the script has loaded and on the server.
 */
export type AnalyticsEvent =
  | "play_started"
  | "play_30s"
  | "song_finished"
  | "queue_add"
  | "search_used"
  | "filter_used"
  | "song_viewed"
  | "buy_pressed"
  | "checkout_started"
  | "purchase_completed"
  | "licence_request_sent"
  | "station_registration_sent"
  | "notify_me_sent"
  | "share_used"
  | "short_link_opened"
  | "qr_scan"
  | "platform_link_clicked"
  | "language_changed"
  | "menu_opened";

type PlausibleFn = (name: string, options?: { props?: Record<string, string | number | boolean> }) => void;

export function trackEvent(
  name: AnalyticsEvent,
  props?: Record<string, string | number | boolean>,
): void {
  if (typeof window === "undefined") return;
  const plausible = (window as unknown as { plausible?: PlausibleFn }).plausible;
  plausible?.(name, props ? { props } : undefined);
}
