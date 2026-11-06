import { highlight } from "@/lib/library/match";

/** Marks the words that matched a search (FR-LIB-02). Plain text when there is no search. */
export function Highlight({ text, query }: { text: string; query?: string }) {
  if (!query) return <>{text}</>;
  return (
    <>
      {highlight(text, query).map((part, index) =>
        part.match ? (
          <mark key={index} className="rounded-[2px] bg-accent-tint text-ink underline decoration-accent decoration-2 underline-offset-4">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
