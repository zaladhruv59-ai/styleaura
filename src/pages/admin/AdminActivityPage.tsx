import { useEffect, useState } from 'react';
import { fetchAnalyticsData } from '../../services/firestoreService';
import type { AdminActivityLog } from '../../types';
import { getTimestampMillis } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

export function AdminActivityPage() {
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const res = await fetchAnalyticsData();
        const sorted = [...res.activityLogs].sort(
          (a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt),
        );
        setLogs(sorted);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            Admin Activity Logs
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Audit trail of catalog edits, category changes, user restrictions, and settings updates.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-black/10 divide-y divide-black/10">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#5C5852]">
              Loading audit trail...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#5C5852]">
              No administrative actions recorded yet.
            </div>
          ) : (
            logs.map((log) => {
              const ts = getTimestampMillis(log.createdAt);
              return (
                <div
                  key={log.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm text-[#111111] font-medium">{log.summary}</p>
                    <p className="text-xs text-[#5C5852] font-mono mt-0.5">
                      {log.action} · {log.entityType} · {log.actorEmail}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#78746E] shrink-0">
                    {ts ? new Date(ts).toLocaleString() : '—'}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
