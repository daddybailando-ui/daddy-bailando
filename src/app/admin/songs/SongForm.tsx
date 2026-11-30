"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Chip";
import { Checkbox, FormField, Input, Select, Textarea } from "@/components/ui/Field";
import { BLOCKER_LABELS, type PublishBlocker } from "@/lib/data/publish";
import { SINGLE_PRICE_CENTS } from "@/lib/shop/prices";
import { songFormats } from "@/lib/validation/song";

export type SongFormValues = {
  title: string;
  style: string;
  mood: string;
  language: string;
  story: string;
  lyrics: string;
  productionType: string;
  isrc: string;
  explicit: boolean;
  priceEuros: string;
  formats: string[];
  cdPriceEuros: string;
  status: "draft" | "scheduled" | "published";
  releaseAt: string;
  featured: boolean;
  rightsConfirmed: boolean;
  rightsHolder: string;
  youtubeId: string;
  versionLabel: string;
  parentSongId: string;
  credits: Array<{ role: string; name: string }>;
  platformLinks: Array<{ platform: string; url: string }>;
};

export const EMPTY_SONG: SongFormValues = {
  title: "",
  style: "",
  mood: "",
  language: "en",
  story: "",
  lyrics: "",
  productionType: "",
  isrc: "",
  explicit: false,
  priceEuros: (SINGLE_PRICE_CENTS / 100).toFixed(2),
  formats: ["m4a", "mp3"],
  cdPriceEuros: "",
  status: "draft",
  releaseAt: "",
  featured: false,
  rightsConfirmed: false,
  rightsHolder: "",
  youtubeId: "",
  versionLabel: "",
  parentSongId: "",
  credits: [],
  platformLinks: [],
};

export type JobView = { id: string; kind: string; status: string; error: string | null };

type Props = {
  songId?: string;
  initial: SongFormValues;
  blockers?: PublishBlocker[];
  jobs?: JobView[];
  files?: { hasAudio: boolean; hasCover: boolean; hasRights: boolean; lengthSeconds: number };
  catalogueId?: string;
  shortCode?: string | null;
  siteUrl?: string;
};

const PLATFORMS = ["Spotify", "Apple Music", "YouTube", "Amazon Music", "SoundCloud", "Audiomack"];

function toCents(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  if (!trimmed) return null;
  const amount = Number(trimmed);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

export function SongForm({ songId, initial, blockers = [], jobs = [], files, catalogueId, shortCode, siteUrl }: Props) {
  const router = useRouter();
  const [values, setValues] = useState<SongFormValues>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const processing = jobs.some((job) => job.status === "queued" || job.status === "running");
  useEffect(() => {
    if (!processing) return undefined;
    const timer = window.setInterval(() => router.refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [processing, router]);

  function set<K extends keyof SongFormValues>(key: K, value: SongFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      title: values.title,
      style: values.style,
      mood: values.mood,
      language: values.language,
      story: values.story,
      lyrics: values.lyrics,
      productionType: values.productionType,
      isrc: values.isrc,
      explicit: values.explicit,
      priceCents: SINGLE_PRICE_CENTS,
      formats: values.formats,
      cdPriceCents: toCents(values.cdPriceEuros),
      status: values.status,
      releaseAt: values.releaseAt ? new Date(values.releaseAt).toISOString() : "",
      featured: values.featured,
      rightsConfirmed: values.rightsConfirmed,
      rightsHolder: values.rightsHolder,
      youtubeId: values.youtubeId,
      versionLabel: values.versionLabel,
      parentSongId: values.parentSongId || null,
      credits: values.credits.filter((credit) => credit.role && credit.name),
      platformLinks: values.platformLinks.filter((link) => link.platform && link.url),
    };
    const response = await fetch(songId ? `/api/admin/songs/${songId}` : "/api/admin/songs", {
      method: songId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json()) as {
      id?: string;
      error?: string;
      blockers?: PublishBlocker[];
      issues?: Array<{ path: Array<string | number>; message: string }>;
    };
    setSaving(false);
    if (!response.ok) {
      if (data.blockers) {
        setError(`Cannot publish yet: ${data.blockers.map((blocker) => BLOCKER_LABELS[blocker]).join("; ")}`);
      } else if (data.issues) {
        setError(data.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "));
      } else {
        setError(data.error ?? "Could not save");
      }
      router.refresh();
      return;
    }
    setSaved(true);
    if (!songId && data.id) router.replace(`/admin/songs/${data.id}`);
    else router.refresh();
  }

  function toggleFormat(format: string, checked: boolean) {
    set("formats", checked ? [...new Set([...values.formats, format])] : values.formats.filter((f) => f !== format));
  }

  return (
    <div className="flex flex-col gap-10">
      <form onSubmit={submit} className="flex flex-col gap-8">
        <fieldset className="grid gap-5 md:grid-cols-2">
          <legend className="type-h3 mb-3">Details</legend>
          <FormField label="Title" htmlFor="s-title" required>
            <Input id="s-title" value={values.title} onChange={(e) => set("title", e.target.value)} required />
          </FormField>
          <FormField label="Style" htmlFor="s-style" required>
            <Input id="s-style" value={values.style} onChange={(e) => set("style", e.target.value)} placeholder="Reggae, Latin, Disco, Tropical Pop" required />
          </FormField>
          <FormField label="Mood" htmlFor="s-mood">
            <Input id="s-mood" value={values.mood} onChange={(e) => set("mood", e.target.value)} />
          </FormField>
          <FormField label="Language" htmlFor="s-lang">
            <Input id="s-lang" value={values.language} onChange={(e) => set("language", e.target.value)} />
          </FormField>
          <FormField label="Version label" htmlFor="s-version" hint="For example Tropical Edit or Extended Version">
            <Input id="s-version" value={values.versionLabel} onChange={(e) => set("versionLabel", e.target.value)} />
          </FormField>
          <FormField label="Parent song id" htmlFor="s-parent" hint="Leave empty for an original. Bulk import groups versions automatically.">
            <Input id="s-parent" value={values.parentSongId} onChange={(e) => set("parentSongId", e.target.value)} />
          </FormField>
          <FormField label="ISRC" htmlFor="s-isrc">
            <Input id="s-isrc" value={values.isrc} onChange={(e) => set("isrc", e.target.value)} />
          </FormField>
          <FormField label="Production type" htmlFor="s-prod">
            <Input id="s-prod" value={values.productionType} onChange={(e) => set("productionType", e.target.value)} />
          </FormField>
          <FormField label="YouTube video id" htmlFor="s-yt">
            <Input id="s-yt" value={values.youtubeId} onChange={(e) => set("youtubeId", e.target.value)} />
          </FormField>
          <FormField label="Rights holder" htmlFor="s-holder" hint="Shown after All rights reserved">
            <Input id="s-holder" value={values.rightsHolder} onChange={(e) => set("rightsHolder", e.target.value)} />
          </FormField>
          <FormField label="Story and concept" htmlFor="s-story" className="md:col-span-2">
            <Textarea id="s-story" value={values.story} onChange={(e) => set("story", e.target.value)} />
          </FormField>
          <FormField label="Lyrics" htmlFor="s-lyrics" className="md:col-span-2">
            <Textarea id="s-lyrics" value={values.lyrics} onChange={(e) => set("lyrics", e.target.value)} className="min-h-56" />
          </FormField>
          <Checkbox label="Explicit" checked={values.explicit} onCheckedChange={(v) => set("explicit", v)} />
        </fieldset>

        <fieldset className="grid gap-5 md:grid-cols-2">
          <legend className="type-h3 mb-3">Sales</legend>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">Single download price (EUR)</span>
            <p className="min-h-12 rounded-input border border-line bg-raised px-3 py-3 type-numbers">
              {(SINGLE_PRICE_CENTS / 100).toFixed(2)}
            </p>
          </div>
          <FormField label="CD price (EUR)" htmlFor="s-cd" hint="Only shown when CD orders are switched on">
            <Input id="s-cd" inputMode="decimal" value={values.cdPriceEuros} onChange={(e) => set("cdPriceEuros", e.target.value)} />
          </FormField>
          <div className="md:col-span-2">
            <p className="mb-1 text-base font-medium">Download formats</p>
            <div className="flex flex-wrap gap-4">
              {songFormats.map((format) => (
                <Checkbox
                  key={format}
                  label={format.toUpperCase()}
                  checked={values.formats.includes(format)}
                  onCheckedChange={(checked) => toggleFormat(format, checked)}
                />
              ))}
            </div>
          </div>
        </fieldset>

        <fieldset className="grid gap-5 md:grid-cols-2">
          <legend className="type-h3 mb-3">Publishing</legend>
          <FormField label="Status" htmlFor="s-status">
            <Select id="s-status" value={values.status} onChange={(e) => set("status", e.target.value as SongFormValues["status"])}>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="published">Published</option>
            </Select>
          </FormField>
          <FormField label="Release date and time" htmlFor="s-release" hint="Required for scheduled songs">
            <Input id="s-release" type="datetime-local" value={values.releaseAt} onChange={(e) => set("releaseAt", e.target.value)} />
          </FormField>
          <Checkbox label="Featured release on the home page" checked={values.featured} onCheckedChange={(v) => set("featured", v)} />
          <Checkbox label="Rights confirmed (agreement attached below)" checked={values.rightsConfirmed} onCheckedChange={(v) => set("rightsConfirmed", v)} />
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="type-h3 mb-3">Credits</legend>
          {values.credits.map((credit, index) => (
            <div key={index} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <Input aria-label="Role" placeholder="Role (Music and production, Lyrics)" value={credit.role} onChange={(e) => set("credits", values.credits.map((c, i) => (i === index ? { ...c, role: e.target.value } : c)))} />
              <Input aria-label="Name" placeholder="Name" value={credit.name} onChange={(e) => set("credits", values.credits.map((c, i) => (i === index ? { ...c, name: e.target.value } : c)))} />
              <Button variant="ghost" onClick={() => set("credits", values.credits.filter((_, i) => i !== index))}>Remove</Button>
            </div>
          ))}
          <div>
            <Button variant="secondary" onClick={() => set("credits", [...values.credits, { role: "", name: "" }])}>Add credit</Button>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="type-h3 mb-3">Platform links</legend>
          {values.platformLinks.map((link, index) => (
            <div key={index} className="grid gap-3 sm:grid-cols-[200px_1fr_auto]">
              <Select aria-label="Platform" value={link.platform} onChange={(e) => set("platformLinks", values.platformLinks.map((l, i) => (i === index ? { ...l, platform: e.target.value } : l)))}>
                <option value="">Choose platform</option>
                {PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>{platform}</option>
                ))}
              </Select>
              <Input aria-label="URL" placeholder="https://" value={link.url} onChange={(e) => set("platformLinks", values.platformLinks.map((l, i) => (i === index ? { ...l, url: e.target.value } : l)))} />
              <Button variant="ghost" onClick={() => set("platformLinks", values.platformLinks.filter((_, i) => i !== index))}>Remove</Button>
            </div>
          ))}
          <div>
            <Button variant="secondary" onClick={() => set("platformLinks", [...values.platformLinks, { platform: "", url: "" }])}>Add link</Button>
          </div>
        </fieldset>

        {error ? (
          <p role="alert" className="rounded-card border border-error p-4 text-error">{error}</p>
        ) : null}
        {saved ? <p role="status" className="text-success">Saved.</p> : null}
        <div>
          <Button type="submit" size="lg" loading={saving}>{songId ? "Save song" : "Create draft"}</Button>
        </div>
      </form>

      {songId ? (
        <section aria-labelledby="files-heading" className="flex flex-col gap-5 border-t border-line pt-8">
          <h2 id="files-heading" className="type-h2">
            Files {catalogueId ? <span className="text-soft">({catalogueId})</span> : null}
          </h2>
          {shortCode && siteUrl ? (
            <p className="text-soft">
              Short link: <code className="text-ink">{siteUrl}/s/{shortCode}</code>
            </p>
          ) : null}
          <FileUploader songId={songId} kind="audio" label="Audio file (WAV, MP3, FLAC or M4A)" accept="audio/*" done={files?.hasAudio} />
          <FileUploader songId={songId} kind="cover" label="Cover image (square, at least 1000 px)" accept="image/jpeg,image/png,image/webp" done={files?.hasCover} />
          <FileUploader songId={songId} kind="rights" label="Rights agreement or split sheet (PDF or image)" accept="application/pdf,image/jpeg,image/png" done={files?.hasRights} />

          <div>
            <h3 className="type-h3 mb-2">Processing</h3>
            {jobs.length === 0 ? <p className="text-soft">No jobs yet.</p> : null}
            <ul className="flex flex-col gap-2">
              {jobs.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center gap-2">
                  <Badge tone={job.status === "done" ? "success" : job.status === "failed" ? "error" : "warning"}>{job.status}</Badge>
                  <span>{job.kind}</span>
                  {job.error ? <span className="text-error">{job.error}</span> : null}
                </li>
              ))}
            </ul>
            {files && files.lengthSeconds > 0 ? <p className="mt-2 text-soft">Length: {files.lengthSeconds} seconds</p> : null}
          </div>

          <div>
            <h3 className="type-h3 mb-2">Ready to publish?</h3>
            {blockers.length === 0 ? (
              <p className="text-success">Everything required is in place.</p>
            ) : (
              <ul className="list-disc pl-6 text-warning">
                {blockers.map((blocker) => (
                  <li key={blocker}>{BLOCKER_LABELS[blocker]}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : (
        <p className="text-soft">After creating the draft you can upload audio, the cover and the rights document.</p>
      )}
    </div>
  );
}

function FileUploader({
  songId,
  kind,
  label,
  accept,
  done,
}: {
  songId: string;
  kind: "audio" | "cover" | "rights";
  label: string;
  accept: string;
  done?: boolean;
}) {
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setMessage(null);
    setProgress(0);
    const signed = await fetch("/api/admin/uploads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, ownerId: songId, filename: file.name, contentType: file.type || "application/octet-stream" }),
    });
    const signedData = (await signed.json()) as { uploadUrl?: string; key?: string; error?: string };
    if (!signed.ok || !signedData.uploadUrl || !signedData.key) {
      setError(signedData.error ?? "Could not start the upload");
      setProgress(null);
      return;
    }
    // Direct to storage with progress, never through the website's functions.
    const ok = await new Promise<boolean>((resolve) => {
      const request = new XMLHttpRequest();
      request.open("PUT", signedData.uploadUrl ?? "");
      request.setRequestHeader("content-type", file.type || "application/octet-stream");
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
      };
      request.onload = () => resolve(request.status >= 200 && request.status < 300);
      request.onerror = () => resolve(false);
      request.send(file);
    });
    if (!ok) {
      setError("The upload failed. Please try again.");
      setProgress(null);
      return;
    }
    const confirm = await fetch(`/api/admin/songs/${songId}/uploaded`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, key: signedData.key }),
    });
    setProgress(null);
    if (!confirm.ok) {
      setError("Uploaded, but saving failed.");
      return;
    }
    setMessage(kind === "rights" ? "Document attached." : "Uploaded. Processing has started.");
    router.refresh();
  }

  const id = `upload-${kind}`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-medium">
        {label} {done ? <Badge tone="success">attached</Badge> : <Badge>missing</Badge>}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
        className="block w-full max-w-xl rounded-input border border-line bg-raised p-2 text-soft file:mr-4 file:rounded-pill file:border-0 file:bg-accent file:px-4 file:py-2 file:font-medium file:text-on-accent"
      />
      {progress !== null ? (
        <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-2 max-w-xl overflow-hidden rounded-pill bg-raised">
          <div className="logo-gradient h-full origin-left" style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
      ) : null}
      {message ? <p role="status" className="text-success">{message}</p> : null}
      {error ? <p role="alert" className="text-error">{error}</p> : null}
    </div>
  );
}
