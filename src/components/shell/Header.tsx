"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Menu, Search, ShoppingCart, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { DESKTOP_NAV_LINKS, isActivePath } from "@/lib/nav";
import type { SocialKey } from "@/lib/social";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCheckout } from "@/components/checkout/CheckoutProvider";
import { AccountMenu } from "./AccountMenu";
import { LanguageMenu } from "./LanguageMenu";
import { Logo } from "./Logo";
import { MOBILE_MENU_ID, MobileMenu } from "./MobileMenu";
import { useShell } from "./ShellContext";

function subscribeNothing(): () => void {
  return () => undefined;
}

/** Fixed header (FR-NAV-01 to 08). */
export function Header({
  social,
  contactEmail,
}: {
  social: Partial<Record<SocialKey, string>>;
  contactEmail: string | null;
}) {
  const t = useTranslations();
  const auth = useAuth();
  const checkout = useCheckout();
  const pathname = usePathname();
  const { menuOpen, setMenuOpen, searchOpen, setSearchOpen, sheetOpen } = useShell();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const isMac = useSyncExternalStore(
    subscribeNothing,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
  const lastY = useRef(0);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const anyOverlayOpen = menuOpen || searchOpen || sheetOpen;
  const overlayRef = useRef(anyOverlayOpen);

  useEffect(() => {
    overlayRef.current = anyOverlayOpen;
  }, [anyOverlayOpen]);

  // FR-NAV-06: hides when scrolling down, returns when scrolling up, never while an overlay is open.
  useEffect(() => {
    let frame = 0;
    function update() {
      frame = 0;
      const y = window.scrollY;
      setScrolled(y > 4);
      if (!overlayRef.current) {
        const delta = y - lastY.current;
        if (y < 80) setHidden(false);
        else if (delta > 6) setHidden(true);
        else if (delta < -6) setHidden(false);
      }
      lastY.current = y;
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // Close the menu after navigation.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname, setMenuOpen]);

  function openMenu() {
    trackEvent("menu_opened");
    setMenuOpen(true);
  }

  return (
    <>
      <header
        className={cn(
          "glass fixed inset-x-0 top-0 z-50 border-b",
          "transition-transform duration-[250ms] ease-[var(--ease-in-out)]",
          scrolled ? "border-line" : "border-transparent",
          hidden && !anyOverlayOpen && "-translate-y-full",
        )}
        style={{
          height: "calc(var(--header-h) + var(--safe-top))",
          paddingTop: "var(--safe-top)",
          paddingLeft: "env(safe-area-inset-left, 0px)",
          paddingRight: "env(safe-area-inset-right, 0px)",
        }}
      >
        <div className="container-page flex h-full items-center justify-between gap-4">
          <Link
            href="/"
            aria-label={t("nav.logoLabel")}
            className="flex min-h-12 items-center rounded-input"
          >
            <Logo />
          </Link>

          <nav aria-label={t("common.mainNavigation")} className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {DESKTOP_NAV_LINKS.map((link) => {
                const active = isActivePath(pathname, link.href);
                return (
                  <li key={link.key}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex min-h-12 items-center px-3 font-heading text-[0.9375rem] font-medium",
                        "transition-colors duration-150 hover:text-ink",
                        "after:absolute after:inset-x-3 after:bottom-2 after:h-0.5 after:origin-left after:scale-x-0 after:bg-accent",
                        "after:transition-transform after:duration-150",
                        active ? "text-ink after:scale-x-100" : "text-soft",
                      )}
                    >
                      {t(`nav.${link.key}`)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex items-center gap-1">
            <Tooltip label={t("common.search")} side="bottom">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label={t("common.search")}
                aria-haspopup="dialog"
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-input text-soft transition-colors duration-150",
                  "hover:bg-raised hover:text-ink active:bg-surface",
                  "size-12 justify-center lg:size-auto lg:min-h-10 lg:border lg:border-line lg:bg-surface lg:px-4 lg:hover:border-accent",
                )}
              >
                <Search className="size-6" strokeWidth={1.5} aria-hidden="true" />
                <kbd
                  aria-hidden="true"
                  className="hidden rounded-input border border-line px-1.5 py-0.5 font-body text-xs text-faint lg:[@media(hover:hover)]:inline"
                >
                  {isMac ? t("nav.searchShortcutMac") : t("nav.searchShortcutWindows")}
                </kbd>
              </button>
            </Tooltip>

            <div className="hidden lg:block">
              <LanguageMenu />
            </div>

            <Tooltip label={t("nav.cart")} side="bottom">
              <button
                type="button"
                onClick={checkout.openCart}
                disabled={checkout.cartCount === 0}
                aria-label={t("nav.cartCount", { count: checkout.cartCount })}
                className="relative flex size-12 items-center justify-center rounded-pill text-soft transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-surface disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ShoppingCart className="size-6" strokeWidth={1.5} aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute right-0.5 top-0.5 flex min-w-5 items-center justify-center rounded-pill bg-accent px-1 text-[0.6875rem] font-semibold leading-5 text-on-accent"
                >
                  {checkout.cartCount}
                </span>
              </button>
            </Tooltip>

            {auth.ready && auth.signedIn ? (
              <AccountMenu name={auth.name} email={auth.email} avatarUrl={auth.avatarUrl} />
            ) : (
              <Tooltip label={t("nav.account")} side="bottom">
                <Link
                  href="/account"
                  aria-label={t("nav.account")}
                  className="hidden size-12 items-center justify-center rounded-pill text-soft transition-colors duration-150 hover:bg-raised hover:text-ink active:bg-surface lg:flex"
                >
                  <User className="size-6" strokeWidth={1.5} aria-hidden="true" />
                </Link>
              </Tooltip>
            )}

            <div className="hidden lg:block">
              <Button href="/subscribe">{t("nav.subscribe")}</Button>
            </div>

            <Tooltip label={t("common.openMenu")} side="bottom">
              <button
                ref={menuButtonRef}
                type="button"
                onClick={openMenu}
                aria-label={t("common.openMenu")}
                aria-expanded={menuOpen}
                aria-controls={MOBILE_MENU_ID}
                className="flex size-12 items-center justify-center rounded-pill text-ink transition-colors duration-150 hover:bg-raised active:bg-surface lg:hidden"
              >
                <Menu className="size-6" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </div>
      </header>

      <MobileMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        social={social}
        contactEmail={contactEmail}
        returnFocusRef={menuButtonRef}
      />
    </>
  );
}
