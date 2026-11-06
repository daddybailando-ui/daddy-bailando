"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Field";

/** Creates an empty collection and opens it so songs can be added. */
export function NewCollectionForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await fetch("/api/admin/collections", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    setBusy(false);
    if (!response.ok) {
      setError(response.status === 422 ? "Enter a title." : "The collection could not be created.");
      return;
    }
    const data = (await response.json()) as { id: string };
    router.push(`/admin/collections/${data.id}`);
  }

  return (
    <form onSubmit={submit} className="card-surface flex max-w-xl flex-col gap-4 p-5" aria-label="New collection">
      <h2 className="type-h2">New collection</h2>
      <FormField label="Title" htmlFor="collection-title" error={error ?? undefined}>
        <Input
          id="collection-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          disabled={disabled}
        />
      </FormField>
      <div>
        <Button type="submit" loading={busy} disabled={disabled || title.trim() === ""}>
          Create collection
        </Button>
      </div>
    </form>
  );
}
