import { hasDatabase } from "@/lib/db/client";

/** Admin screens need the database. In local sample mode they show this notice instead. */
export function DbNotice() {
  if (hasDatabase()) return null;
  return (
    <p role="status" className="mb-6 rounded-card border border-warning p-4 text-warning">
      DATABASE_URL is not set, so the portal is running on sample data and admin changes cannot be saved.
      Add the Supabase pooled connection string to .env.local.
    </p>
  );
}
