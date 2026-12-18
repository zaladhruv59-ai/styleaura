import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileCheck2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../contexts/StoreContext';
import {
  addAdminRegistryEntry,
  buildFullSiteSnapshot,
  createSystemBackup,
  deleteSystemBackup,
  fetchAdminActivityLogsPage,
  fetchAdminsRegistry,
  fetchSystemBackups,
  removeAdminRegistryEntry,
  restoreSnapshotToFirestore,
} from '../../services/firestoreService';
import type { AdminActivityLog, SystemBackupRecord } from '../../types';
import { validateBackupSnapshot } from '../../utils/recommendations';
import { AdminLayout } from './AdminLayout';

async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function formatCreatedAt(raw: unknown): string {
  if (!raw) return 'Just now';
  if (typeof raw === 'string') return raw.slice(0, 19).replace('T', ' ');
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'toDate' in raw &&
    typeof (raw as { toDate: () => Date }).toDate === 'function'
  ) {
    return (raw as { toDate: () => Date }).toDate().toISOString().slice(0, 19).replace('T', ' ');
  }
  return 'Recorded';
}

interface RecoveryReport {
  sourceLabel: string;
  valid: boolean;
  checksumMatched: boolean;
  expectedChecksum?: string;
  computedChecksum: string;
  counts: {
    products: number;
    categories: number;
    collections: number;
    banners: number;
    legalPages: number;
    affiliatePartners: number;
  };
  errors: string[];
  snapshot?: SystemBackupRecord['snapshot'];
}

export function AdminSecurityPage() {
  const { user } = useAuth();
  const { refreshCatalog } = useStore();

  const [admins, setAdmins] = useState<Array<{ uid: string; email: string; createdAt?: unknown }>>([]);
  const [backups, setBackups] = useState<SystemBackupRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Add admin form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  // Backup label
  const [backupLabel, setBackupLabel] = useState('');
  const [recoveryReport, setRecoveryReport] = useState<RecoveryReport | null>(null);
  const [logSearch, setLogSearch] = useState('');

  const loadSecurityState = useCallback(async () => {
    setLoading(true);
    try {
      const [adminRows, backupRows, logPage] = await Promise.all([
        fetchAdminsRegistry(),
        fetchSystemBackups(),
        fetchAdminActivityLogsPage(30, null),
      ]);
      setAdmins(adminRows);
      setBackups(backupRows);
      setAuditLogs(logPage.items);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load security state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurityState();
  }, [loadSecurityState]);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
    setBusy(true);
    setNotice('');
    try {
      await addAdminRegistryEntry(newAdminUid, newAdminEmail);
      setNewAdminUid('');
      setNewAdminEmail('');
      await loadSecurityState();
      setNotice('Granted admin role entry in Firestore registry.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to add admin.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAdmin = async (uid: string, email: string) => {
    if (uid === user?.uid) {
      setNotice('You cannot revoke your own active administrator entry.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await removeAdminRegistryEntry(uid, email);
      await loadSecurityState();
      setNotice(`Removed admin entry for ${email}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to remove admin.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    setNotice('');
    try {
      const snapshot = await buildFullSiteSnapshot();
      const checksum = await computeSha256Hex(JSON.stringify(snapshot));
      const label =
        backupLabel.trim() || `Catalog Snapshot ${new Date().toISOString().slice(0, 10)}`;
      await createSystemBackup(label, checksum, snapshot);
      setBackupLabel('');
      await loadSecurityState();
      setNotice(`Created verified snapshot "${label}" with SHA-256 integrity checksum.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Snapshot creation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportJson = async () => {
    setBusy(true);
    setNotice('');
    try {
      const snapshot = await buildFullSiteSnapshot();
      const checksum = await computeSha256Hex(JSON.stringify(snapshot));
      const payload = {
        exportedAt: new Date().toISOString(),
        checksum,
        snapshot,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `styleaura-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice('Downloaded JSON catalog backup with SHA-256 checksum.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestBackupRecord = async (record: SystemBackupRecord) => {
    const validation = validateBackupSnapshot(record.snapshot);
    const computedChecksum = await computeSha256Hex(JSON.stringify(record.snapshot));
    const checksumMatched = record.checksum ? computedChecksum === record.checksum : true;
    setRecoveryReport({
      sourceLabel: record.label,
      valid: validation.valid && checksumMatched,
      checksumMatched,
      expectedChecksum: record.checksum,
      computedChecksum,
      counts: validation.counts,
      errors: checksumMatched
        ? validation.errors
        : ['SHA-256 checksum mismatch detected on stored snapshot.', ...validation.errors],
      snapshot: record.snapshot,
    });
  };

  const handleUploadRecoveryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        checksum?: string;
        snapshot?: SystemBackupRecord['snapshot'];
      };
      const snapTarget = parsed.snapshot || (parsed as unknown as SystemBackupRecord['snapshot']);
      const validation = validateBackupSnapshot(snapTarget);
      const computedChecksum = await computeSha256Hex(JSON.stringify(snapTarget));
      const checksumMatched = parsed.checksum ? computedChecksum === parsed.checksum : true;
      setRecoveryReport({
        sourceLabel: file.name,
        valid: validation.valid && checksumMatched,
        checksumMatched,
        expectedChecksum: parsed.checksum,
        computedChecksum,
        counts: validation.counts,
        errors: checksumMatched
          ? validation.errors
          : ['SHA-256 checksum mismatch against uploaded backup metadata.', ...validation.errors],
        snapshot: snapTarget,
      });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to parse backup JSON file.');
    }
    e.target.value = '';
  };

  const handleRestoreReport = async () => {
    if (!recoveryReport?.valid || !recoveryReport.snapshot) return;
    setBusy(true);
    setNotice('');
    try {
      const res = await restoreSnapshotToFirestore(recoveryReport.snapshot);
      await Promise.all([loadSecurityState(), refreshCatalog()]);
      setNotice(
        `Restored ${res.restoredProducts} products and ${res.restoredCategories} categories from verified snapshot.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  const filteredLogs = auditLogs.filter((log) => {
    if (!logSearch.trim()) return true;
    const q = logSearch.toLowerCase();
    return (
      log.action.toLowerCase().includes(q) ||
      log.summary.toLowerCase().includes(q) ||
      log.actorEmail.toLowerCase().includes(q)
    );
  });

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            Security, Backups &amp; Recovery Testing
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Manage administrator privileges, create integrity-checked database backups, run dry-run recovery tests, and inspect security audit logs.
          </p>
        </div>

        {notice && (
          <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs font-mono text-[#111111]">
            {notice}
          </div>
        )}

        {/* Access Protection Summary */}
        <section className="rounded-xl bg-white border border-black/10 p-6 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <h2 className="font-display text-lg font-semibold text-[#111111]">
              Access Protection &amp; Admin Registry
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-lg bg-[#FAF8F5] border border-black/10 space-y-1">
              <p className="font-semibold text-[#111111] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#FF5532]" />
                <span>Database Rules Guard</span>
              </p>
              <p className="text-[#5C5852]">
                Cloud Firestore security rules enforce verified email + admin registry membership on every catalog, backup, and audit write.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#FAF8F5] border border-black/10 space-y-1">
              <p className="font-semibold text-[#111111]">Server Endpoint Verification</p>
              <p className="text-[#5C5852]">
                Media uploads and live link audits validate Firebase ID tokens server-side with strict SSRF protection against private IP ranges.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#FAF8F5] border border-black/10 space-y-1">
              <p className="font-semibold text-[#111111]">Primary Bootstrap Owner</p>
              <p className="font-mono text-[#FF5532]">zaladhruv59@gmail.com</p>
              <p className="text-[#5C5852]">Active session: {user?.email}</p>
            </div>
          </div>

          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
            <input
              type="text"
              required
              value={newAdminUid}
              onChange={(e) => setNewAdminUid(e.target.value)}
              placeholder="Firebase User UID"
              className="sm:col-span-5 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs font-mono"
            />
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="Admin Email"
              className="sm:col-span-5 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Admin</span>
            </button>
          </form>

          {admins.length > 0 && (
            <div className="divide-y divide-black/10 text-xs">
              {admins.map((adm) => (
                <div key={adm.uid} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold text-[#111111]">{adm.email}</span>{' '}
                    <span className="font-mono text-[#78746E]">({adm.uid})</span>
                  </div>
                  {adm.uid !== user?.uid && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveAdmin(adm.uid, adm.email)}
                      className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 font-medium"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Backups & Recovery Testing */}
        <section className="rounded-xl bg-white border border-black/10 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <DatabaseBackup className="w-5 h-5 text-[#FF5532]" />
              <h2 className="font-display text-lg font-semibold text-[#111111]">
                Database Backups &amp; Recovery Verification
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportJson()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download JSON Backup</span>
              </button>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Verify Backup File</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleUploadRecoveryFile(e)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Snapshot label (e.g. Pre-Festive Sale Catalog)"
              className="flex-1 min-w-[240px] px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateBackup()}
              className="px-4 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white disabled:opacity-50"
            >
              {busy ? 'Snapshotting...' : 'Create Firestore Snapshot'}
            </button>
          </div>

          {/* Recovery Dry-Run Verification Report */}
          {recoveryReport && (
            <div
              className={`rounded-xl p-5 border space-y-3 ${
                recoveryReport.valid
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : 'bg-rose-50/60 border-rose-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileCheck2
                    className={`w-5 h-5 ${
                      recoveryReport.valid ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#111111]">
                      Recovery Test Report: {recoveryReport.sourceLabel}
                    </p>
                    <p className="text-xs font-mono text-[#5C5852]">
                      SHA-256: {recoveryReport.computedChecksum.slice(0, 24)}... (
                      {recoveryReport.checksumMatched ? 'Checksum Verified' : 'Checksum Mismatch'})
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded text-xs font-mono font-semibold ${
                    recoveryReport.valid
                      ? 'bg-emerald-700 text-white'
                      : 'bg-rose-700 text-white'
                  }`}
                >
                  {recoveryReport.valid ? 'PASS — READY TO RESTORE' : 'FAIL — INTEGRITY ERRORS'}
                </span>
              </div>

              <p className="text-xs font-mono text-[#111111]">
                Verified Schema Counts: {recoveryReport.counts.products} products ·{' '}
                {recoveryReport.counts.categories} categories ·{' '}
                {recoveryReport.counts.collections} collections ·{' '}
                {recoveryReport.counts.banners} banners ·{' '}
                {recoveryReport.counts.legalPages} legal pages
              </p>

              {recoveryReport.errors.length > 0 && (
                <ul className="text-xs text-rose-700 list-disc pl-5 space-y-1">
                  {recoveryReport.errors.slice(0, 8).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}

              {recoveryReport.valid && recoveryReport.snapshot && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRestoreReport()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Verified Catalog Snapshot</span>
                </button>
              )}
            </div>
          )}

          {/* Stored Backups Table */}
          {loading ? (
            <p className="text-xs text-[#5C5852]">Loading stored snapshots...</p>
          ) : backups.length === 0 ? (
            <p className="text-xs text-[#5C5852]">
              No Firestore snapshots stored yet. Create a snapshot above before major catalog imports or schema edits.
            </p>
          ) : (
            <div className="divide-y divide-black/10 text-xs">
              {backups.map((bkp) => (
                <div
                  key={bkp.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="font-semibold text-[#111111]">{bkp.label}</p>
                    <p className="font-mono text-[#5C5852]">
                      {bkp.counts.products} products · {bkp.counts.categories} categories · SHA-256{' '}
                      {bkp.checksum.slice(0, 12)}... · {formatCreatedAt(bkp.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTestBackupRecord(bkp)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-[#111111] font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Test Recovery</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void deleteSystemBackup(bkp.id, bkp.label).then(loadSecurityState)}
                      aria-label={`Delete backup ${bkp.label}`}
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Security & Operations Audit Trail */}
        <section className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-[#111111]">
              Security &amp; Admin Audit Trail ({filteredLogs.length})
            </h2>
            <input
              type="search"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter audit trail..."
              aria-label="Filter security audit trail"
              className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs"
            />
          </div>

          {filteredLogs.length === 0 ? (
            <p className="text-xs text-[#5C5852]">No matching audit log events recorded.</p>
          ) : (
            <div className="divide-y divide-black/10 text-xs">
              {filteredLogs.slice(0, 30).map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-[#FF5532] mr-2">
                      {log.action}
                    </span>
                    <span className="text-[#111111]">{log.summary}</span>
                  </div>
                  <span className="font-mono text-[#78746E]">
                    {log.actorEmail} · {formatCreatedAt(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
