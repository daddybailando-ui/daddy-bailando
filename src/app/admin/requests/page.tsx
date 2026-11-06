import Link from "next/link";
import { DbNotice } from "@/components/admin/DbRequired";
import { requireAdmin } from "@/lib/admin/auth";
import { listLicenceRequestsAdmin, listStationRegistrationsAdmin } from "@/lib/data/requests";
import { listStationsAdmin } from "@/lib/data/stations";
import { getDb } from "@/lib/db/client";
import { StatusActions } from "./StatusActions";

export const dynamic = "force-dynamic";

type Row = { id: string; when: Date; who: string; detail: string; status: string };

/** Licence requests and station registrations with status changes (FR-IND-09, FR-IND-17). */
export default async function AdminRequestsPage() {
  await requireAdmin("requests");
  const db = getDb();
  const [licences, stations, approvedStations] = db
    ? await Promise.all([listLicenceRequestsAdmin(db), listStationRegistrationsAdmin(db), listStationsAdmin(db)])
    : [[], [], []];

  return (
    <div className="flex flex-col gap-8">
      <h1 className="type-h1">Licence and stations</h1>
      <DbNotice />

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Licence requests</h2>
        <RequestTable
          kind="licence"
          rows={licences.map((row) => ({
            id: row.id,
            when: row.createdAt,
            who: `${row.name} <${row.email}>`,
            detail: [row.role, row.use, row.country, row.message].filter(Boolean).join(" · "),
            status: row.status,
          }))}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Station registrations</h2>
        <RequestTable
          kind="station"
          rows={stations.map((row) => ({
            id: row.id,
            when: row.createdAt,
            who: `${row.name} · ${row.contactName} <${row.email}>`,
            detail: [row.type, row.country, row.website, row.playlistUrl].filter(Boolean).join(" · "),
            status: row.status,
          }))}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="type-h2">Station area access</h2>
        <p className="text-soft">
          Approving a registration gives that email address access to the station area at /stations. Setting the
          registration to declined or closed removes the access again. Play reports sent by the station are counted here.
        </p>
        <div className="overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[640px] text-left">
            <caption className="sr-only">Stations</caption>
            <thead className="bg-surface text-soft">
              <tr>
                <th scope="col" className="p-2">Station</th>
                <th scope="col" className="p-2">Sign-in email</th>
                <th scope="col" className="p-2">Access</th>
                <th scope="col" className="p-2">Play reports</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {approvedStations.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-soft">
                    No approved stations yet.
                  </td>
                </tr>
              ) : (
                approvedStations.map((row) => (
                  <tr key={row.id}>
                    <td className="p-2">
                      {row.name}
                      <span className="type-small block text-soft">{[row.type, row.country].join(" · ")}</span>
                    </td>
                    <td className="p-2">{row.email}</td>
                    <td className="p-2">{row.revokedAt ? "Revoked" : "Active"}</td>
                    <td className="type-numbers p-2">{row.reportCount}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-soft">
        Approving or declining a station emails the station. Collections live under{" "}
        <Link href="/admin/collections" className="text-accent-hover hover:underline">
          Collections
        </Link>
        .
      </p>
    </div>
  );
}

function RequestTable({ kind, rows }: { kind: "licence" | "station"; rows: ReadonlyArray<Row> }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full min-w-[720px] text-left">
        <caption className="sr-only">{kind === "licence" ? "Licence requests" : "Station registrations"}</caption>
        <thead className="bg-surface text-soft">
          <tr>
            <th scope="col" className="p-2">
              When
            </th>
            <th scope="col" className="p-2">
              Who
            </th>
            <th scope="col" className="p-2">
              Detail
            </th>
            <th scope="col" className="p-2">
              Status
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={4} className="p-4 text-soft">
                None yet.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <td className="type-small p-2 text-soft">{row.when.toLocaleString("en-GB")}</td>
                <td className="p-2">{row.who}</td>
                <td className="type-small max-w-xs p-2 text-soft">{row.detail}</td>
                <td className="p-2">
                  <StatusActions kind={kind} id={row.id} status={row.status} allowDecision />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
