import Image from "next/image";
import logo from "@/assets/logo.png";
import { cn } from "@/lib/cn";

/**
 * Brand mark: the round Daddy Bailando badge next to the wordmark. The badge is decorative
 * because the wordmark carries the name for screen readers.
 */
export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  return (
    <span className={cn("inline-flex min-h-7 items-center gap-3", className)}>
      <Image
        src={logo}
        alt=""
        width={size === "lg" ? 56 : 40}
        height={size === "lg" ? 56 : 40}
        sizes={size === "lg" ? "56px" : "40px"}
        priority={size === "md"}
        className={cn("shrink-0 rounded-pill", size === "lg" ? "size-14" : "size-10")}
      />
      <span className="font-heading text-xl font-semibold uppercase leading-none tracking-wide text-ink">
        Daddy Bailando
      </span>
    </span>
  );
}
