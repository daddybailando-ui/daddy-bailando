import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { listPlans } from "@/lib/data/plans";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

/** Plans overview (FR-ADM-13). Editing lands with Phase 2/3 billing. */
export default async function AdminPlansPage() {
  await requireAdmin("plans");
  const plans = await listPlans();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="type-h1">Plans</h1>
      <DbNotice />
      <div className="overflow-x-auto rounded-card border border-line">
        <table className="w-full min-w-[640px] text-left">
          <thead className="bg-surface text-soft">
            <tr>
              <th scope="col" className="p-2">
                Key
              </th>
              <th scope="col" className="p-2">
                Name
              </th>
              <th scope="col" className="p-2">
                Monthly
              </th>
              <th scope="col" className="p-2">
                Yearly
              </th>
              <th scope="col" className="p-2">
                Features
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {plans.map((plan) => (
              <tr key={plan.key}>
                <td className="p-2">{plan.key}</td>
                <td className="p-2">{plan.name}</td>
                <td className="type-numbers p-2">{formatMoney(plan.priceMonthCents)}</td>
                <td className="type-numbers p-2">{formatMoney(plan.priceYearCents)}</td>
                <td className="type-small p-2 text-soft">{plan.features.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
