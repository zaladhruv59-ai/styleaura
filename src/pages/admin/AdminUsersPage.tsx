import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  fetchProfilesPage,
  type FirestoreCursor,
  toggleUserBlocked,
} from '../../services/firestoreService';
import type { UserProfile } from '../../types';
import { getTimestampMillis } from '../../utils/catalog';
import { AdminLayout } from './AdminLayout';

export function AdminUsersPage() {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<FirestoreCursor>(null);
  const [hasMore, setHasMore] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const page = await fetchProfilesPage(25, null);
      setProfiles(page.items);
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchProfilesPage(25, cursor);
      setProfiles((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleToggleBlock = async (profile: UserProfile) => {
    setUpdatingUid(profile.uid);
    const nextBlocked = !profile.isBlocked;
    try {
      await toggleUserBlocked(profile.uid, nextBlocked, profile.email);
      setProfiles((prev) =>
        prev.map((item) => (item.uid === profile.uid ? { ...item, isBlocked: nextBlocked } : item)),
      );
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            User Management
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Inspect registered customer and admin accounts and restrict abusive accounts.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-black/10 overflow-x-auto">
          {loading ? (
            <div className="p-10 text-center text-sm text-[#5C5852]">
              Loading user accounts...
            </div>
          ) : profiles.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#5C5852]">
              No registered user profiles found yet.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-black/10 text-xs text-[#5C5852] bg-[#FAF8F5]">
                <tr>
                  <th className="py-3.5 px-4 font-medium">User</th>
                  <th className="py-3.5 px-4 font-medium">Role</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium">Joined</th>
                  <th className="py-3.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {profiles.map((u) => {
                  const ts = getTimestampMillis(u.createdAt);
                  const joined = ts ? new Date(ts).toLocaleDateString() : '—';
                  return (
                    <tr key={u.uid} className="hover:bg-[#FAF8F5]">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#111111]">{u.displayName || 'Member'}</p>
                        <p className="text-xs text-[#5C5852]">{u.email}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5C5852] font-mono">
                        {u.role}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {u.isBlocked ? (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Blocked</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Active</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-[#78746E]">
                        {joined}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {u.role !== 'admin' && (
                          <button
                            type="button"
                            disabled={updatingUid === u.uid}
                            onClick={() => void handleToggleBlock(u)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                              u.isBlocked
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            {u.isBlocked ? 'Unblock' : 'Block'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
              {loadingMore ? 'Loading more...' : 'Load More Users'}
            </button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
