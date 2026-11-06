"use client";

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Checkbox as RadixCheckbox, Switch as RadixSwitch } from "radix-ui";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

const controlBase =
  "w-full rounded-input border bg-raised px-3.5 text-base text-ink placeholder:text-faint " +
  "transition-colors duration-150 ease-out hover:border-soft focus-visible:border-focus " +
  "disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:border-error";

/** Form field with label, hint and error text (DS-08 "Form field with error text"). */
export function FormField({
  label,
  hint,
  error,
  required,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  htmlFor: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-base font-medium text-ink">
        {label}
        {required ? <span aria-hidden="true" className="text-accent"> *</span> : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${htmlFor}-hint`} className="type-small text-soft">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="type-small text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(controlBase, "min-h-12 border-line", className)}
      {...props}
    />
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean };

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, invalid, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(controlBase, "min-h-32 border-line py-3", className)}
      {...props}
    />
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean };

/** Native select: best behaviour on phones, 16 px text so iOS does not zoom. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, invalid, children, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(controlBase, "min-h-12 appearance-none border-line pr-10", className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='%23A9A7B3' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 12px center",
      }}
      {...props}
    >
      {children}
    </select>
  );
});

export function Checkbox({
  label,
  checked,
  onCheckedChange,
  disabled,
  invalid,
  name,
  required,
  id,
  className,
}: {
  label: ReactNode;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  invalid?: boolean;
  name?: string;
  required?: boolean;
  id?: string;
  className?: string;
}) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className={cn("flex min-h-12 items-start gap-3 py-2", className)}>
      <RadixCheckbox.Root
        id={inputId}
        name={name}
        required={required}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange?.(value === true)}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-input border border-line bg-raised",
          "transition-colors duration-150 hover:border-soft",
          "data-[state=checked]:border-accent data-[state=checked]:bg-accent",
          "disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:border-error",
        )}
      >
        <RadixCheckbox.Indicator>
          <Check className="size-4 text-on-accent" strokeWidth={2.5} aria-hidden="true" />
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      <label htmlFor={inputId} className="cursor-pointer text-base leading-snug text-ink">
        {label}
      </label>
    </div>
  );
}

export function Switch({
  label,
  checked,
  onCheckedChange,
  disabled,
  id,
}: {
  label: string;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
}) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <div className="flex min-h-12 items-center gap-3">
      <RadixSwitch.Root
        id={inputId}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-pill border border-line bg-raised transition-colors duration-150",
          "data-[state=checked]:border-accent data-[state=checked]:bg-accent",
          "disabled:cursor-not-allowed disabled:opacity-45",
        )}
      >
        <RadixSwitch.Thumb
          className={cn(
            "block size-5 translate-x-0.5 rounded-pill bg-ink transition-transform duration-150 ease-out",
            "data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-on-accent",
          )}
        />
      </RadixSwitch.Root>
      <label htmlFor={inputId} className="cursor-pointer text-base text-ink">
        {label}
      </label>
    </div>
  );
}
