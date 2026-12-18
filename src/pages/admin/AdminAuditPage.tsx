import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Edit,
  Globe,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../contexts/StoreContext';
import {
  batchUpdateProducts,
  clearDatabaseFailureLogs,
  fetchAdminProducts,
  fetchAffiliatePartners,
  getDatabaseFailureLogs,
  saveProduct,
} from '../../services/firestoreService';
import type {
  AffiliatePartnerConfig,
  DatabaseFailureLog,
  Product,
} from '../../types';
import {
  applyAffiliateTagToUrl,
  auditProductCatalog,
  getNormalizedProductOffers,
  type ProductAuditFinding,
} from '../../utils/affiliateTools';
import { AdminLayout } from './AdminLayout';

interface LiveProbeResult {
  productId: string;
  label: string;
  url: string;
  kind: 'link' | 'image';
  ok: boolean;
  status: number;
  latencyMs: number;
  note: string;
}

type AuditFilter = 'all' | 'critical' | 'missing_image' | 'missing_tag' | 'stale_price';

export function AdminAuditPage() {
  const { user } = useAuth();
  const { refreshCatalog } = useStore();

  const [products, setProducts] = useState<Product[]>([]);
  const [partners, setPartners] = useState<AffiliatePartnerConfig[]>([]);
  const [dbFailures, setDbFailures] = useState<DatabaseFailureLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [filter, setFilter] = useState<AuditFilter>('all');
  const [liveResults, setLiveResults] = useState<LiveProbeResult[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, partnerList] = await Promise.all([
        fetchAdminProducts(),
        fetchAffiliatePartners(),
      ]);
      setProducts(prods);
      setPartners(partnerList);
      setDbFailures(getDatabaseFailureLogs());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const summary = useMemo(
    () => auditProductCatalog(products, partners),
    [products, partners],
  );

  const filteredFindings = useMemo(() => {
    return summary.findings.filter((f) => {
      if (filter === 'critical') return f.severity === 'critical';
      if (filter === 'missing_image') return f.code === 'MISSING_IMAGE';
      if (filter === 'missing_tag') return f.code === 'MISSING_TRACKING_TAG';
      if (filter === 'stale_price') return f.code === 'STALE_PRICE';
      return true;
    });
  }, [summary.findings, filter]);

  const handleBulkAutoTag = async () => {
    setBusyAction('tagging');
    setStatusMessage('');
    try {
      const changed: Product[] = [];
      for (const product of products) {
        let modified = false;
        const primaryRes = applyAffiliateTagToUrl(
          product.affiliateUrl,
          product.platform,
          partners,
          true,
        );
        const nextUrl = primaryRes.applied ? primaryRes.url : product.affiliateUrl;
        if (primaryRes.applied && nextUrl !== product.affiliateUrl) {
          modified = true;
        }

        const nextOffers = (product.retailerOffers || []).map((offer) => {
          const offerRes = applyAffiliateTagToUrl(
            offer.affiliateUrl,
            offer.platform,
            partners,
            true,
          );
          if (offerRes.applied && offerRes.url !== offer.affiliateUrl) {
            modified = true;
            return { ...offer, affiliateUrl: offerRes.url };
          }
          return offer;
        });

        if (modified) {
          changed.push({
            ...product,
            affiliateUrl: nextUrl,
            retailerOffers: nextOffers,
          });
        }
      }

      if (changed.length === 0) {
        setStatusMessage('All approved partner links already carry configured affiliate tags.');
        return;
      }

      const count = await batchUpdateProducts(
        changed,
        `Bulk auto-tagged affiliate URLs across ${changed.length} products`,
      );
      await Promise.all([loadAll(), refreshCatalog()]);
      setStatusMessage(`Applied partner affiliate tags across ${count} product(s).`);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Unable to complete bulk affiliate tagging.',
      );
    } finally {
      setBusyAction('');
    }
  };

  const handleMarkStalePricesToday = async () => {
    const staleIds = new Set(
      summary.findings.filter((f) => f.code === 'STALE_PRICE').map((f) => f.productId),
    );
    const toUpdate = products.filter((p) => staleIds.has(p.id));
    if (toUpdate.length === 0) {
      setStatusMessage('No outdated prices flagged right now.');
      return;
    }

    setBusyAction('stale');
    setStatusMessage('');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const updated = toUpdate.map((p) => ({ ...p, lastPriceVerifiedAt: today }));
      const count = await batchUpdateProducts(
        updated,
        `Marked ${updated.length} product price snapshots verified on ${today}`,
      );
      await Promise.all([loadAll(), refreshCatalog()]);
      setStatusMessage(`Marked ${count} product price snapshot(s) verified today (${today}).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to update price timestamps.');
    } finally {
      setBusyAction('');
    }
  };

  const handleAutoTagSingle = async (finding: ProductAuditFinding) => {
    const product = products.find((p) => p.id === finding.productId);
    if (!product) return;
    setBusyAction(finding.productId);
    try {
      const primaryRes = applyAffiliateTagToUrl(
        product.affiliateUrl,
        product.platform,
        partners,
        true,
      );
      const nextOffers = (product.retailerOffers || []).map((offer) => {
        const res = applyAffiliateTagToUrl(offer.affiliateUrl, offer.platform, partners, true);
        return res.applied ? { ...offer, affiliateUrl: res.url } : offer;
      });
      await saveProduct(
        {
          ...product,
          affiliateUrl: primaryRes.applied ? primaryRes.url : product.affiliateUrl,
          retailerOffers: nextOffers,
        },
        product.id,
      );
      await Promise.all([loadAll(), refreshCatalog()]);
      setStatusMessage(`Updated tracking tag for "${product.name}".`);
    } finally {
      setBusyAction('');
    }
  };

  const handleLiveProbe = async () => {
    if (!user) return;
    setBusyAction('live');
    setStatusMessage('');
    try {
      const token = await user.getIdToken();
      const items: Array<{
        productId: string;
        label: string;
        url: string;
        kind: 'link' | 'image';
      }> = [];

      for (const product of products) {
        if (product.mainImageUrl) {
          items.push({
            productId: product.id,
            label: `${product.name} (Main Image)`,
            url: product.mainImageUrl,
            kind: 'image',
          });
        }
        for (const offer of getNormalizedProductOffers(product)) {
          items.push({
            productId: product.id,
            label: `${product.name} (${offer.platform})`,
            url: offer.affiliateUrl,
            kind: 'link',
          });
        }
      }

      const res = await fetch('/api/admin/audit-links', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items: items.slice(0, 40) }),
      });

      const data = (await res.json()) as { results?: LiveProbeResult[]; error?: string };
      if (!res.ok) {
        setStatusMessage(data.error || 'Live URL probe failed.');
        return;
      }

      const results = Array.isArray(data.results) ? data.results : [];
      setLiveResults(results);
      const failures = results.filter((r) => !r.ok).length;
      setStatusMessage(
        `Scanned ${results.length} URL(s) and image asset(s): ${results.length - failures} reachable, ${failures} flagged.`,
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to execute live probe.');
    } finally {
      setBusyAction('');
    }
  };

  const handleClearDbLogs = () => {
    clearDatabaseFailureLogs();
    setDbFailures([]);
    setStatusMessage('Cleared recorded database failure diagnostics.');
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
              Automated Maintenance &amp; Link Audit
            </h1>
            <p className="text-sm text-[#5C5852] mt-1">
              Detect broken affiliate links, missing tracking tags, missing photography, outdated prices, and database failures.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111] w-fit"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-run Checks</span>
          </button>
        </div>

        {/* Summary KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-xl bg-white border border-black/10 p-4">
            <p className="text-xs text-[#5C5852] mb-1">Healthy Products</p>
            <p className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums">
              {loading ? '—' : `${summary.healthyProducts}/${summary.totalProducts}`}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-black/10 p-4">
            <p className="text-xs text-[#5C5852] mb-1">Critical Issues</p>
            <p className="text-2xl font-mono font-semibold text-rose-600 tabular-nums">
              {loading ? '—' : summary.criticalCount}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-black/10 p-4">
            <p className="text-xs text-[#5C5852] mb-1">Missing Affiliate Tags</p>
            <p className="text-2xl font-mono font-semibold text-[#FF5532] tabular-nums">
              {loading ? '—' : summary.missingTagCount}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-black/10 p-4">
            <p className="text-xs text-[#5C5852] mb-1">Stale Prices (&gt;14d)</p>
            <p className="text-2xl font-mono font-semibold text-amber-700 tabular-nums">
              {loading ? '—' : summary.staleCount}
            </p>
          </div>
          <div className="rounded-xl bg-white border border-black/10 p-4">
            <p className="text-xs text-[#5C5852] mb-1">DB Failure Logs</p>
            <p className="text-2xl font-mono font-semibold text-[#111111] tabular-nums">
              {dbFailures.length}
            </p>
          </div>
        </div>

        {/* Bulk Maintenance Actions */}
        <div className="rounded-xl bg-white border border-black/10 p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busyAction !== '' || loading}
              onClick={() => void handleBulkAutoTag()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                {busyAction === 'tagging'
                  ? 'Applying Partner Tags...'
                  : 'Auto-Tag Missing Approved URLs'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== '' || loading || summary.staleCount === 0}
              onClick={() => void handleMarkStalePricesToday()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] border border-black/10 text-xs font-semibold text-[#111111] disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {busyAction === 'stale'
                  ? 'Updating...'
                  : 'Mark Outdated Prices Checked Today'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== '' || loading}
              onClick={() => void handleLiveProbe()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>
                {busyAction === 'live'
                  ? 'Scanning Live Endpoints...'
                  : 'Run Live URL & Image Scan'}
              </span>
            </button>
          </div>

          {statusMessage && (
            <p className="text-xs font-mono text-[#111111] bg-[#FAF8F5] px-3 py-2 rounded border border-black/10">
              {statusMessage}
            </p>
          )}
        </div>

        {/* Catalog Audit Findings */}
        <section className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-[#111111]">
              Catalog Health Findings ({filteredFindings.length})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${summary.findings.length})` },
                  { id: 'critical', label: `Critical (${summary.criticalCount})` },
                  { id: 'missing_image', label: `Missing Image (${summary.missingImageCount})` },
                  { id: 'missing_tag', label: `Missing Tag (${summary.missingTagCount})` },
                  { id: 'stale_price', label: `Stale Price (${summary.staleCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    filter === tab.id
                      ? 'bg-[#111111] border-[#111111] text-white'
                      : 'bg-[#FAF8F5] border-black/10 text-[#5C5852]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredFindings.length === 0 ? (
            <div className="py-8 text-center text-sm text-emerald-700 flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>No issues detected under this filter.</span>
            </div>
          ) : (
            <div className="divide-y divide-black/10">
              {filteredFindings.map((finding, idx) => (
                <div
                  key={`${finding.productId}-${finding.code}-${idx}`}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      {finding.severity === 'critical' ? (
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span className="font-semibold text-[#111111]">
                        {finding.productName}
                      </span>
                      <span className="text-[#5C5852]">· {finding.offerLabel}</span>
                      <span className="font-mono text-[11px] text-[#78746E]">
                        [{finding.code}]
                      </span>
                    </div>
                    <p className="text-xs text-[#5C5852] pl-6">{finding.message}</p>
                    {finding.url && (
                      <p className="text-[11px] font-mono text-[#78746E] truncate pl-6 max-w-2xl">
                        {finding.url}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-6 sm:pl-0">
                    {finding.canAutoTag && (
                      <button
                        type="button"
                        disabled={busyAction !== ''}
                        onClick={() => void handleAutoTagSingle(finding)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-medium text-white"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>Auto-Tag</span>
                      </button>
                    )}
                    <Link
                      to={`/admin/products/${finding.productId}/edit`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111]"
                    >
                      <Edit className="w-3 h-3" />
                      <span>Edit</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live HTTP & Asset Verification Results */}
        {liveResults.length > 0 && (
          <section className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#111111]">
              Live Endpoint &amp; Image Probe Results ({liveResults.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/10 text-[#5C5852]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Target</th>
                    <th className="py-2 px-3 font-medium">Type</th>
                    <th className="py-2 px-3 font-medium">Result</th>
                    <th className="py-2 px-3 font-medium text-right">Latency</th>
                    <th className="py-2 pl-3 font-medium">URL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {liveResults.map((row, i) => (
                    <tr key={`${row.productId}-${i}`}>
                      <td className="py-2.5 pr-4 font-medium text-[#111111]">{row.label}</td>
                      <td className="py-2.5 px-3 font-mono uppercase">{row.kind}</td>
                      <td className="py-2.5 px-3 font-mono">
                        <span className={row.ok ? 'text-emerald-700' : 'text-rose-600 font-semibold'}>
                          {row.ok ? 'OK' : 'FLAGGED'} ({row.note})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.latencyMs}ms
                      </td>
                      <td className="py-2.5 pl-3 font-mono text-[#78746E] truncate max-w-xs">
                        {row.url}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Database Failure Diagnostics */}
        <section className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#FF5532]" />
              <h2 className="font-display text-lg font-semibold text-[#111111]">
                Failed Database Operations ({dbFailures.length})
              </h2>
            </div>
            {dbFailures.length > 0 && (
              <button
                type="button"
                onClick={handleClearDbLogs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Log</span>
              </button>
            )}
          </div>

          {dbFailures.length === 0 ? (
            <p className="text-xs text-[#5C5852]">
              No failed Firestore operations recorded in this browser session.
            </p>
          ) : (
            <div className="divide-y divide-black/10 text-xs">
              {dbFailures.map((entry) => (
                <div key={entry.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between font-mono">
                    <span className="text-rose-700 font-semibold">
                      {entry.operation} · {entry.path}
                    </span>
                    <span className="text-[#78746E]">{entry.createdAt.slice(0, 19).replace('T', ' ')}</span>
                  </div>
                  <p className="text-[#5C5852]">{entry.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
