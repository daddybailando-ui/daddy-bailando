import Image from "next/image";
import logo from "@/assets/logo.png";
import { cn } from "@/lib/cn";

/** The round Daddy Bailando logo with its soft glow, for pages that need a brand moment (404, errors, About). */
export function BrandBadge({ alt, size = 96, className }: { alt: string; size?: 72 | 96; className?: string }) {
  return (
    <Image
      src={logo}
      alt={alt}
      width={size}
      height={size}
      sizes={`${size}px`}
      className={cn("disc-glow shrink-0 rounded-pill border border-line", size === 72 ? "size-[72px]" : "size-24", className)}
    />
  );
}
