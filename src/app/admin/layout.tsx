import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/shell/Logo";
import { getAdminState, can, type Permission } from "@/lib/admin/auth";
import { dmSans, outfit } from "@/lib/fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: "Admin | Daddy Bailando",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0E0E12" };

const LINKS: ReadonlyArray<{ href: string; label: string; permission: Permission }> = [
  { href: "/admin", label: "Overview", permission: "songs" },
  { href: "/admin/songs", label: "Songs", permission: "songs" },
  { href: "/admin/import", label: "Bulk import", permission: "imports" },
  { href: "/admin/collections", label: "Collections", permission: "collections" },
  { href: "/admin/orders", label: "Orders", permission: "orders" },
  { href: "/admin/requests", label: "Licence and stations", permission: "requests" },
  { href: "/admin/messages", label: "Messages and sign-ups", permission: "messages" },
  { href: "/admin/pages", label: "Page texts", permission: "pages" },
  { href: "/admin/settings", label: "Settings and partners", permission: "settings" },
  { href: "/admin/press-kit", label: "Press kit", permission: "pages" },
  { href: "/admin/plans", label: "Plans", permission: "plans" },
  { href: "/admin/activity", label: "Activity log", permission: "audit" },
];

/** Admin is private and in English. It is not linked from the public site. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const state = await getAdminState();
  const session = state.status === "ok" ? state.session : null;

  return (
    <html lang="en" className={`${outfit.variable} ${dmSans.variable}`}>
      <body>
        <div className={session ? "min-h-dvh lg:grid lg:grid-cols-[240px_1fr]" : "min-h-dvh"}>
          {session ? (
            <aside className="border-b border-line bg-surface bg-[radial-gradient(80%_40%_at_0%_0%,var(--glow),transparent_70%)] p-4 lg:min-h-dvh lg:border-b-0 lg:border-r">
              <Link href="/admin" aria-label="Admin overview" className="mb-3 inline-flex rounded-input">
                <Logo />
              </Link>
              <p className="type-small mb-4 break-all text-soft">
                {session.email} ({session.role})
              </p>
              <nav aria-label="Admin">
                <ul className="flex flex-wrap gap-1 lg:flex-col">
                  {LINKS.filter((link) => can(session.role, link.permission)).map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="flex min-h-10 items-center rounded-input border-l-2 border-transparent px-3 text-base text-soft transition-colors duration-150 hover:border-accent hover:bg-raised hover:text-ink active:bg-surface"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <form action="/admin/signout" method="post">
                      <button
                        type="submit"
                        className="flex min-h-10 w-full items-center rounded-input px-3 text-left text-base text-soft hover:bg-raised hover:text-ink"
                      >
                        Sign out
                      </button>
                    </form>
                  </li>
                </ul>
              </nav>
            </aside>
          ) : null}
          <main className="min-w-0 p-4 md:p-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
