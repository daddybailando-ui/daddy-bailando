import { safeAdminNext } from "@/lib/admin/allowlist";
import { CallbackClient } from "./CallbackClient";

export default async function AdminAuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; token_hash?: string; type?: string; next?: string }>;
}) {
  const query = await searchParams;
  return (
    <CallbackClient
      code={query.code ?? null}
      tokenHash={query.token_hash ?? null}
      type={query.type ?? null}
      next={safeAdminNext(query.next)}
    />
  );
}
