"use client";

import type { ReactNode } from "react";
import { Tabs as RadixTabs } from "radix-ui";
import { cn } from "@/lib/cn";

export type TabItem = { value: string; label: string; content: ReactNode };

export function Tabs({
  items,
  defaultValue,
  label,
  className,
}: {
  items: ReadonlyArray<TabItem>;
  defaultValue?: string;
  label: string;
  className?: string;
}) {
  const first = items[0]?.value;
  return (
    <RadixTabs.Root defaultValue={defaultValue ?? first} className={className}>
      <RadixTabs.List
        aria-label={label}
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {items.map((item) => (
          <RadixTabs.Trigger
            key={item.value}
            value={item.value}
            className={cn(
              "relative min-h-12 shrink-0 px-4 font-heading text-base font-medium text-soft",
              "transition-colors duration-150 hover:text-ink",
              "data-[state=active]:text-ink",
              "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:scale-x-0 after:bg-accent",
              "after:transition-transform after:duration-150 data-[state=active]:after:scale-x-100",
            )}
          >
            {item.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {items.map((item) => (
        <RadixTabs.Content key={item.value} value={item.value} className="pt-6">
          {item.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
