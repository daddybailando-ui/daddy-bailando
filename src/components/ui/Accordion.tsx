"use client";

import type { ReactNode } from "react";
import { Accordion as RadixAccordion } from "radix-ui";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export type AccordionItem = { value: string; title: string; content: ReactNode };

export function Accordion({
  items,
  defaultValue,
  value,
  onValueChange,
  className,
}: {
  items: ReadonlyArray<AccordionItem>;
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}) {
  const controlled = value !== undefined ? { value, onValueChange } : { defaultValue };
  return (
    <RadixAccordion.Root
      type="single"
      collapsible
      className={cn("divide-y divide-line rounded-card border border-line bg-surface", className)}
      {...controlled}
    >
      {items.map((item) => (
        <RadixAccordion.Item key={item.value} value={item.value} id={item.value}>
          <RadixAccordion.Header className="m-0">
            <RadixAccordion.Trigger
              className={cn(
                "group flex min-h-14 w-full items-center justify-between gap-4 px-5 py-3 text-left",
                "font-heading text-lg font-medium text-ink transition-colors duration-150 hover:bg-raised",
              )}
            >
              {item.title}
              <ChevronDown
                className="size-5 shrink-0 text-soft transition-transform duration-150 group-data-[state=open]:rotate-180"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </RadixAccordion.Trigger>
          </RadixAccordion.Header>
          <RadixAccordion.Content className="px-5 pb-5 text-soft">
            <div className="measure">{item.content}</div>
          </RadixAccordion.Content>
        </RadixAccordion.Item>
      ))}
    </RadixAccordion.Root>
  );
}
