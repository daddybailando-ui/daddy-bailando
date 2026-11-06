import { DbNotice } from "@/components/admin/DbRequired";
import { Button } from "@/components/ui/Button";
import { requireAdmin } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";

/** Press kit builder stub (FR-ABOUT-05). The public ZIP is generated at `/api/press-kit`. */
export default async function AdminPressKitPage() {
  await requireAdmin("pages");
  return (
    <div className="flex flex-col gap-6">
      <h1 className="type-h1">Press kit</h1>
      <DbNotice />
      <p className="measure text-soft">
        The public Download press kit button builds a ZIP from the About story text and a song-list note. When Carl adds
        portraits and logo files in storage, they will be included here. Download the current kit to check it.
      </p>
      <Button href="/api/press-kit" className="self-start">
        Download current press kit
      </Button>
    </div>
  );
}
