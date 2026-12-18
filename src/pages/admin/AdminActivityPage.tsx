import { useEffect, useState } from 'react';
import {
  fetchAdminActivityLogsPage,
  type FirestoreCursor,
} from '../../services/firestoreService';
import type { AdminActivityLog } from '../../types';
import { getTimestampMillis } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

export function AdminActivityPage() {
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<FirestoreCursor>(null);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const page = await fetchAdminActivityLogsPage(25, null);
        setLogs(page.items);
        setCursor(page.nextCursor);
        setHasMore(page.hasMore);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchAdminActivityLogsPage(25, cursor);
      setLogs((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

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

        {hasMore && !loading && (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
              className="px-5 py-2.5 rounded-lg bg-white hover:bg-[#F3F0EA] border border-black/10 text-xs font-semibold text-[#111111] transition-colors disabled:opacity-60"
            >
              {loadingMore ? 'Loading more...' : 'Load More Activity'}
            </button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
