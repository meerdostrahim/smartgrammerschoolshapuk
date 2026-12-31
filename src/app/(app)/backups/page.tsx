"use client";

import { Database, Download, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui";

export default function BackupsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-navy">
          <Database className="h-5 w-5 text-gold" /> Backup & Recovery
        </h2>
        <p className="text-xs text-slate-500">
          Super Admin tool for exporting full school ERP backups locally without internet
        </p>
      </div>

      <Card
        title="Manual Full Backup Export"
        subtitle="Downloads students, admissions, fees, challans, results, timetables, users, and activity logs as JSON"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 text-sm text-slate-600">
            <p className="flex items-center gap-2 font-semibold text-navy">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Ready for Offline Archiving
            </p>
            <p className="text-xs text-slate-500">
              Store the downloaded file on an external USB drive or secure school server folder every day after closing.
            </p>
          </div>
          <a
            href="/api/backups"
            className="inline-flex items-center gap-2 rounded-xl bg-[#011658] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-2"
          >
            <Download className="h-4 w-4 text-gold" /> Download Full Backup (JSON)
          </a>
        </div>
      </Card>
    </div>
  );
}
