import type { ButtonHTMLAttributes, ReactNode } from "react";
import PlainLink from "next/link";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "icon";
export type ButtonSize = "md" | "lg";

type CommonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  className?: string;
  children: ReactNode;
};

type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    href?: undefined;
  };

type LinkProps = CommonProps & {
  href: string;
  external?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  "aria-label"?: string;
};

export function buttonClasses(
  variant: ButtonVariant,
  size: ButtonSize,
  className?: string,
): string {
  return cn(
    "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-heading font-medium",
    variant === "icon" ? "rounded-pill" : "rounded-input",
    "transition-colors duration-150 ease-out",
    "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45",
    "aria-busy:cursor-progress",
    size === "lg" ? "min-h-12 text-base" : "min-h-10 text-[0.9375rem]",
    variant === "icon"
      ? size === "lg"
        ? "size-12 p-0"
        : "size-10 p-0"
      : size === "lg"
        ? "px-6"
        : "px-5",
    variant === "primary" &&
      "bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-press",
    variant === "secondary" &&
      "border border-line bg-raised text-ink hover:border-accent hover:text-accent-hover active:bg-surface",
    (variant === "ghost" || variant === "icon") &&
      "bg-transparent text-ink hover:bg-raised active:bg-surface",
    className,
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-4 rounded-full border-2 border-current border-t-transparent",
        "animate-[spin_700ms_linear_infinite]",
        className,
      )}
    />
  );
}

export function Button(props: ButtonProps | LinkProps) {
  const { variant = "primary", size = "md", loading = false, className, children } = props;
  const classes = buttonClasses(variant, size, className);

  if (typeof props.href === "string") {
    const { href, external, disabled, onClick } = props;
    const label = props["aria-label"];
    if (external) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={classes}
          aria-label={label}
          aria-disabled={disabled || undefined}
          onClick={onClick}
        >
          {children}
        </a>
      );
    }
    if (href.startsWith("/download/")) {
      // A download link uses up a download when it is opened, so it must never be prefetched.
      return (
        <a
          href={href}
          className={classes}
          aria-label={label}
          aria-disabled={disabled || undefined}
          onClick={onClick}
        >
          {children}
        </a>
      );
    }
    if (href.startsWith("/admin") || href.startsWith("/api/")) {
      // Admin and API routes are not localised and have no intl provider.
      return (
        <PlainLink
          href={href}
          className={classes}
          aria-label={label}
          aria-disabled={disabled || undefined}
          onClick={onClick}
        >
          {children}
        </PlainLink>
      );
    }
    return (
      <Link
        href={href}
        className={classes}
        aria-label={label}
        aria-disabled={disabled || undefined}
        onClick={onClick}
      >
        {children}
      </Link>
    );
  }

  const {
    variant: _variant,
    size: _size,
    loading: _loading,
    className: _className,
    children: _children,
    href: _href,
    disabled,
    type = "button",
    ...rest
  } = props;
  void _variant;
  void _size;
  void _loading;
  void _className;
  void _children;
  void _href;

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}
