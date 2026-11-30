"use client";

import { useState, type ReactNode } from "react";
import { Accordion } from "@/components/ui/Accordion";
import { Button } from "@/components/ui/Button";
import { PartnerCard, PlanCard } from "@/components/ui/Cards";
import { Badge, Chip } from "@/components/ui/Chip";
import { Cover } from "@/components/ui/Cover";
import { Checkbox, FormField, Input, Select, Switch, Textarea } from "@/components/ui/Field";
import { Breadcrumb, EqIcon, PriceTag, SuccessCheck } from "@/components/ui/Misc";
import { BottomSheet, Dialog, MenuPanel } from "@/components/ui/Overlay";
import { Segmented } from "@/components/ui/Segmented";
import { Skeleton, SongCardSkeleton } from "@/components/ui/Skeleton";
import { SongCard, SongRow, type SongActions, type SongLabels } from "@/components/ui/Song";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { SAMPLE_SONGS } from "@/lib/sample-data";

// Development-only page: labels are plain English on purpose.
const labels: SongLabels = {
  play: "Play",
  pause: "Pause",
  addToQueue: "Add to queue",
  playNext: "Play next",
  addToPlaylist: "Add to playlist",
  buy: "Buy",
  addToCart: "Add to cart",
  upcoming: "Coming soon",
  versions: (count) => `${count} versions`,
};

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-line pt-8">
      <h2 className="type-h2">{title}</h2>
      {children}
    </section>
  );
}

export function ComponentGallery({ locale }: { locale: string }) {
  const toast = useToast();
  const [segment, setSegment] = useState<"monthly" | "yearly">("monthly");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [checked, setChecked] = useState(false);
  const [on, setOn] = useState(true);
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [panel, setPanel] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>("sample-2");

  const first = SAMPLE_SONGS[0];
  const second = SAMPLE_SONGS[1];
  if (!first || !second) return null;

  function actionsFor(id: string): SongActions {
    return {
      active: playingId === id,
      playing: playingId === id,
      onPlay: () => setPlayingId((current) => (current === id ? null : id)),
      onQueue: () => toast.show("Added to queue", "success"),
      onPlayNext: () => toast.show("Play next"),
      onPlaylist: () => toast.show("Add to playlist"),
      onBuy: () => toast.show("Buy pressed"),
      onAddToCart: () => toast.show("Added to cart", "success"),
    };
  }

  return (
    <div className="container-page section flex flex-col gap-12">
      <header className="flex flex-col gap-3">
        <h1 className="type-h1">Component library</h1>
        <p className="type-lead measure text-soft">
          Every design-system component in every state (default, hover, focus, pressed, disabled,
          loading). Use the keyboard to check focus rings.
        </p>
      </header>

      <Block title="Typography">
        <p className="type-display">Display headline</p>
        <p className="type-h1">H1 page title</p>
        <p className="type-h2">H2 section title</p>
        <p className="type-h3">H3 card title</p>
        <p className="type-lead measure">Body large for intros and short summaries.</p>
        <p>Body text at sixteen pixels, never smaller on mobile.</p>
        <p className="type-small text-soft">Small text for meta lines.</p>
        <p className="type-numbers">1:49 · 2026 · €1.29</p>
      </Block>

      <Block title="Button">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="icon" aria-label="Icon button">
            +
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg">Large primary</Button>
          <Button disabled>Disabled</Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
          <Button loading>Loading</Button>
        </div>
      </Block>

      <Block title="Form controls">
        <div className="grid gap-6 md:grid-cols-2">
          <FormField label="Name" htmlFor="g-name" hint="Shown on your receipt">
            <Input id="g-name" placeholder="Your name" />
          </FormField>
          <FormField label="Email" htmlFor="g-email" error="Enter a valid email address">
            <Input id="g-email" invalid defaultValue="not-an-email" aria-describedby="g-email-error" />
          </FormField>
          <FormField label="Disabled" htmlFor="g-disabled">
            <Input id="g-disabled" disabled defaultValue="Disabled input" />
          </FormField>
          <FormField label="Topic" htmlFor="g-topic">
            <Select id="g-topic" defaultValue="general">
              <option value="general">General feedback</option>
              <option value="licence">Song licensing</option>
            </Select>
          </FormField>
          <FormField label="Message" htmlFor="g-message" className="md:col-span-2">
            <Textarea id="g-message" />
          </FormField>
          <Checkbox label="I agree to the terms" checked={checked} onCheckedChange={setChecked} />
          <Checkbox label="Disabled option" disabled />
          <Switch label="Autoplay" checked={on} onCheckedChange={setOn} />
          <Switch label="Disabled switch" disabled />
        </div>
      </Block>

      <Block title="Segmented control, chips, badges">
        <Segmented
          label="Billing period"
          value={segment}
          onChange={setSegment}
          options={[
            { value: "monthly", label: "Monthly" },
            { value: "yearly", label: "Yearly" },
          ]}
        />
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "grid", label: "Grid" },
            { value: "list", label: "List" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Chip>Reggae</Chip>
          <Chip selected>Selected</Chip>
          <Chip onClick={() => undefined}>Toggle</Chip>
          <Chip onRemove={() => undefined} removeLabel="Remove filter" selected>
            Removable
          </Chip>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>Neutral</Badge>
          <Badge tone="accent">Recommended</Badge>
          <Badge tone="success">Paid</Badge>
          <Badge tone="warning">Pending</Badge>
          <Badge tone="error">Failed</Badge>
        </div>
      </Block>

      <Block title="Tabs and accordion">
        <Tabs
          label="Song details"
          items={[
            { value: "story", label: "Story and concept", content: <p>Story text.</p> },
            { value: "lyrics", label: "Lyrics", content: <p>Lyrics text.</p> },
            { value: "credits", label: "Credits and production", content: <p>Credits table.</p> },
          ]}
        />
        <Accordion
          items={[
            { value: "a", title: "Where can I buy songs?", content: <p>Press Buy on any song.</p> },
            { value: "b", title: "Are CDs available?", content: <p>CD orders are planned.</p> },
          ]}
        />
      </Block>

      <Block title="Dialog, bottom sheet, menu panel, toast">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialog(true)}>
            Open dialog
          </Button>
          <Button variant="secondary" onClick={() => setSheet(true)}>
            Open bottom sheet
          </Button>
          <Button variant="secondary" onClick={() => setPanel(true)}>
            Open menu panel
          </Button>
          <Button variant="secondary" onClick={() => toast.show("Saved", "success")}>
            Success toast
          </Button>
          <Button variant="secondary" onClick={() => toast.show("Something went wrong", "error")}>
            Error toast
          </Button>
        </div>
        <Dialog open={dialog} onOpenChange={setDialog} title="Dialog" closeLabel="Close">
          <p className="text-soft">Dialogs use a 20 px radius and trap focus.</p>
        </Dialog>
        <BottomSheet open={sheet} onOpenChange={setSheet} title="Bottom sheet" closeLabel="Close">
          <p className="text-soft">Swipe down to close on touch devices.</p>
        </BottomSheet>
        <MenuPanel open={panel} onOpenChange={setPanel} title="Menu panel" closeLabel="Close">
          <p className="px-5 pt-20 text-soft">Swipe right to close on touch devices.</p>
        </MenuPanel>
      </Block>

      <Block title="Cover, skeleton, price, breadcrumb, equaliser, success">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Cover coverKey={null} title="Fallback cover with a long title" />
          <SongCardSkeleton />
          <Skeleton className="h-24" />
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <PriceTag cents={129} locale={locale} />
          <PriceTag cents={1299} locale={locale} />
          <EqIcon playing />
          <EqIcon playing={false} />
          <SuccessCheck />
        </div>
        <Breadcrumb
          label="Breadcrumb"
          items={[{ label: "Home", href: "/" }, { label: "Songs", href: "/songs" }, { label: "Sample Song 1" }]}
        />
      </Block>

      <Block title="Song card and song row">
        <div className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4">
          <SongCard song={first} locale={locale} labels={labels} actions={actionsFor(first.id)} />
          <SongCard song={second} locale={locale} labels={labels} actions={actionsFor(second.id)} />
          <SongCard
            song={{ ...first, id: "up", upcoming: true, title: "Upcoming Song" }}
            locale={locale}
            labels={labels}
            actions={actionsFor("up")}
          />
        </div>
        <div className="flex flex-col gap-1">
          <SongRow song={first} locale={locale} labels={labels} actions={actionsFor(first.id)} />
          <SongRow song={second} locale={locale} labels={labels} actions={actionsFor(second.id)} />
        </div>
      </Block>

      <Block title="Plan card and partner card">
        <div className="grid gap-6 md:grid-cols-2">
          <PlanCard
            name="Free listener"
            priceLabel="€0"
            periodLabel="forever"
            features={["Previews", "One-off purchases"]}
            action={<Button variant="secondary" className="w-full">Start listening</Button>}
          />
          <PlanCard
            name="All-access"
            priceLabel="€4.99"
            periodLabel="per month"
            recommended
            recommendedLabel="Recommended"
            features={["Full-length streaming", "No ads"]}
            action={<Button className="w-full">Notify me</Button>}
          />
        </div>
        <PartnerCard
          name="Sample Radio"
          type="Internet radio"
          description="One sentence about the station."
          url="https://example.com"
          visitLabel="Visit station"
        />
      </Block>
    </div>
  );
}
