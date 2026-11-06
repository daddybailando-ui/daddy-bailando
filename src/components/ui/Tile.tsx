import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";

/** Explore tile (FR-HOME-07): icon, title, one line and an arrow. The whole tile is the link. */
export function ExploreTile({
  href,
  icon,
  title,
  text,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className="card-interactive group flex h-full flex-col gap-3 p-6 active:bg-raised"
    >
      <span className="flex size-12 items-center justify-center rounded-input bg-accent-tint text-accent-hover" aria-hidden="true">
        {icon}
      </span>
      <span className="type-h3">{title}</span>
      <span className="text-soft">{text}</span>
      <ArrowRight
        className="mt-auto size-6 text-soft transition-transform duration-150 group-hover:translate-x-1 group-hover:text-ink motion-reduce:transition-none"
        strokeWidth={1.5}
        aria-hidden="true"
      />
    </Link>
  );
}
