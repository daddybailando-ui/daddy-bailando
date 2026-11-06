"use client";

/** Opens the cookie consent dialog (built in M9 as ConsentBanner listening for this event). */
export function CookieSettingsButton({ label, className }: { label: string; className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event("open-cookie-settings"))}
    >
      {label}
    </button>
  );
}
