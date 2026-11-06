import { redirect } from "next/navigation";
import { getAdminState } from "@/lib/admin/auth";
import { MfaForm } from "./MfaForm";

export default async function AdminMfaPage() {
  const state = await getAdminState();
  if (state.status === "ok") redirect("/admin");
  if (state.status !== "mfa_required") redirect("/admin/login");
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 pt-16">
      <h1 className="type-h1">Two-step verification</h1>
      <MfaForm hasFactor={state.hasFactor} />
    </div>
  );
}
