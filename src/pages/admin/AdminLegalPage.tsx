import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Plus,
  Scale,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../contexts/StoreContext';
import {
  deleteGrievanceReport,
  deleteIpReport,
  fetchAffiliatePartners,
  fetchGrievanceReportsPage,
  fetchIpReportsPage,
  fetchLegalPages,
  fetchLegalSettings,
  fetchPolicyChangeLogsPage,
  type FirestoreCursor,
  saveAffiliatePartner,
  saveLegalPage,
  saveLegalSettings,
  updateGrievanceReport,
  updateIpReport,
} from '../../services/firestoreService';
import type {
  AffiliatePartnerConfig,
  GrievanceReport,
  GrievanceStatus,
  IpInfringementReport,
  IpReportStatus,
  LegalComplianceSettings,
  LegalPageDoc,
  LegalPageSlug,
  PartnerAccountStatus,
  PolicyChangeLog,
} from '../../types';
import {
  buildDefaultAffiliatePartners,
  buildDefaultLegalPages,
  DEFAULT_LEGAL_SETTINGS,
  getLaunchReadinessChecklist,
  LEGAL_PAGE_ROUTES,
} from '../../utils/compliance';
import { AdminLayout } from './AdminLayout';

type AdminLegalTab = 'readiness' | 'pages' | 'partners' | 'grievances' | 'ip';

export function AdminLegalPage() {
  const { refreshCatalog } = useStore();
  const [tab, setTab] = useState<AdminLegalTab>('readiness');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [legalSettings, setLegalSettings] = useState<LegalComplianceSettings>(
    DEFAULT_LEGAL_SETTINGS,
  );
  const [legalPages, setLegalPages] = useState<LegalPageDoc[]>(() =>
    buildDefaultLegalPages(),
  );
  const [partners, setPartners] = useState<AffiliatePartnerConfig[]>(() =>
    buildDefaultAffiliatePartners(),
  );
  const [policyLogs, setPolicyLogs] = useState<PolicyChangeLog[]>([]);
  const [policyLogsCursor, setPolicyLogsCursor] = useState<FirestoreCursor>(null);
  const [hasMorePolicyLogs, setHasMorePolicyLogs] = useState(false);
  const [loadingMorePolicyLogs, setLoadingMorePolicyLogs] = useState(false);

  const [grievances, setGrievances] = useState<GrievanceReport[]>([]);
  const [grievancesCursor, setGrievancesCursor] = useState<FirestoreCursor>(null);
  const [hasMoreGrievances, setHasMoreGrievances] = useState(false);
  const [loadingMoreGrievances, setLoadingMoreGrievances] = useState(false);

  const [ipReports, setIpReports] = useState<IpInfringementReport[]>([]);
  const [ipReportsCursor, setIpReportsCursor] = useState<FirestoreCursor>(null);
  const [hasMoreIpReports, setHasMoreIpReports] = useState(false);
  const [loadingMoreIpReports, setLoadingMoreIpReports] = useState(false);

  // Legal Page Editor State
  const [selectedPageId, setSelectedPageId] = useState<string>('affiliate-disclosure');
  const [draftPage, setDraftPage] = useState<LegalPageDoc | null>(null);
  const [changeSummary, setChangeSummary] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  // Selected Ticket Notes
  const [grievanceDrafts, setGrievanceDrafts] = useState<
    Record<string, { status: GrievanceStatus; note: string }>
  >({});
  const [ipDrafts, setIpDrafts] = useState<
    Record<string, { status: IpReportStatus; note: string }>
  >({});

  const loadAll = async () => {
    setLoading(true);
    setError('');
    const emptyPage = { items: [], nextCursor: null as FirestoreCursor, hasMore: false };
    try {
      const [cfg, pages, partList, logsPage, grvsPage, ipsPage] = await Promise.all([
        fetchLegalSettings(),
        fetchLegalPages(true),
        fetchAffiliatePartners(),
        fetchPolicyChangeLogsPage(25, null).catch(() => emptyPage as { items: PolicyChangeLog[]; nextCursor: FirestoreCursor; hasMore: boolean }),
        fetchGrievanceReportsPage(25, null).catch(() => emptyPage as { items: GrievanceReport[]; nextCursor: FirestoreCursor; hasMore: boolean }),
        fetchIpReportsPage(25, null).catch(() => emptyPage as { items: IpInfringementReport[]; nextCursor: FirestoreCursor; hasMore: boolean }),
      ]);
      setLegalSettings(cfg);
      setLegalPages(pages);
      setPartners(partList);

      setPolicyLogs(logsPage.items);
      setPolicyLogsCursor(logsPage.nextCursor);
      setHasMorePolicyLogs(logsPage.hasMore);

      setGrievances(grvsPage.items);
      setGrievancesCursor(grvsPage.nextCursor);
      setHasMoreGrievances(grvsPage.hasMore);

      setIpReports(ipsPage.items);
      setIpReportsCursor(ipsPage.nextCursor);
      setHasMoreIpReports(ipsPage.hasMore);

      const gMap: Record<string, { status: GrievanceStatus; note: string }> = {};
      for (const g of grvsPage.items) {
        gMap[g.id] = { status: g.status, note: g.adminResponseNote || '' };
      }
      setGrievanceDrafts(gMap);

      const ipMap: Record<string, { status: IpReportStatus; note: string }> = {};
      for (const item of ipsPage.items) {
        ipMap[item.id] = { status: item.status, note: item.adminResolutionNote || '' };
      }
      setIpDrafts(ipMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load legal records.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMorePolicyLogs = async () => {
    if (!hasMorePolicyLogs || loadingMorePolicyLogs) return;
    setLoadingMorePolicyLogs(true);
    try {
      const page = await fetchPolicyChangeLogsPage(25, policyLogsCursor);
      setPolicyLogs((prev) => [...prev, ...page.items]);
      setPolicyLogsCursor(page.nextCursor);
      setHasMorePolicyLogs(page.hasMore);
    } finally {
      setLoadingMorePolicyLogs(false);
    }
  };

  const handleLoadMoreGrievances = async () => {
    if (!hasMoreGrievances || loadingMoreGrievances) return;
    setLoadingMoreGrievances(true);
    try {
      const page = await fetchGrievanceReportsPage(25, grievancesCursor);
      setGrievances((prev) => [...prev, ...page.items]);
      setGrievancesCursor(page.nextCursor);
      setHasMoreGrievances(page.hasMore);
      setGrievanceDrafts((prev) => {
        const next = { ...prev };
        for (const g of page.items) {
          if (!next[g.id]) next[g.id] = { status: g.status, note: g.adminResponseNote || '' };
        }
        return next;
      });
    } finally {
      setLoadingMoreGrievances(false);
    }
  };

  const handleLoadMoreIpReports = async () => {
    if (!hasMoreIpReports || loadingMoreIpReports) return;
    setLoadingMoreIpReports(true);
    try {
      const page = await fetchIpReportsPage(25, ipReportsCursor);
      setIpReports((prev) => [...prev, ...page.items]);
      setIpReportsCursor(page.nextCursor);
      setHasMoreIpReports(page.hasMore);
      setIpDrafts((prev) => {
        const next = { ...prev };
        for (const item of page.items) {
          if (!next[item.id]) next[item.id] = { status: item.status, note: item.adminResolutionNote || '' };
        }
        return next;
      });
    } finally {
      setLoadingMoreIpReports(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    const match = legalPages.find((p) => p.id === selectedPageId) || legalPages[0];
    if (match) {
      setDraftPage({
        ...match,
        sections: match.sections.map((s) => ({ ...s })),
      });
    }
  }, [selectedPageId, legalPages]);

  const checklist = useMemo(
    () => getLaunchReadinessChecklist(legalSettings, partners, legalPages),
    [legalSettings, partners, legalPages],
  );
  const readyCount = checklist.filter((c) => c.ready).length;

  const handleSaveLegalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    try {
      await saveLegalSettings(legalSettings);
      await refreshCatalog();
      setNotice('Legal identity, disclosures, and privacy settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save legal settings.');
    }
  };

  const handleSavePolicyPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftPage) return;
    setNotice('');
    setError('');
    try {
      const bumped: LegalPageDoc = {
        ...draftPage,
        version: Number(draftPage.version || 1) + 1,
        lastReviewedAt: new Date().toISOString().slice(0, 10),
      };
      await saveLegalPage(
        bumped,
        changeSummary.trim() || `Updated ${draftPage.title}`,
      );
      setChangeSummary('');
      await Promise.all([loadAll(), refreshCatalog()]);
      setNotice(`Saved "${bumped.title}" (v${bumped.version}) and logged revision.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save legal page.');
    }
  };

  const handleSavePartner = async (partner: AffiliatePartnerConfig) => {
    setNotice('');
    setError('');
    try {
      await saveAffiliatePartner(partner);
      await Promise.all([loadAll(), refreshCatalog()]);
      setNotice(`Saved affiliate partner "${partner.partnerName}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save affiliate partner.');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#FF5532] mb-1">
              Compliance &amp; Governance
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#111111]">
              Legal, Privacy &amp; Affiliate Compliance
            </h1>
            <p className="text-sm text-[#5C5852]">
              Manage all 9 Legal Centre pages, placeholders, partner approval statuses, complaints,
              and copyright reports.
            </p>
          </div>
          <Link
            to="/legal"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-semibold text-[#111111] hover:border-black/25 whitespace-nowrap"
          >
            <Scale className="w-3.5 h-3.5 text-[#FF5532]" />
            <span>Open Public Legal Centre</span>
          </Link>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-black/10 pb-3">
          {(
            [
              { id: 'readiness', label: `Launch Readiness (${readyCount}/${checklist.length})` },
              { id: 'pages', label: `Legal Pages (${legalPages.length})` },
              { id: 'partners', label: `Affiliate Partners (${partners.length})` },
              {
                id: 'grievances',
                label: `Grievances (${grievances.filter((g) => g.status === 'open').length} open)`,
              },
              {
                id: 'ip',
                label: `IP Reports (${ipReports.filter((r) => r.status === 'open').length} open)`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setNotice('');
                setError('');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-[#111111] text-white'
                  : 'bg-white border border-black/10 text-[#5C5852] hover:text-[#111111]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700">
            {error}
          </div>
        )}

        {loading && (
          <div className="h-48 rounded-xl bg-[#F3F0EA] border border-black/10 animate-pulse" />
        )}

        {/* TAB 1: LAUNCH READINESS & IDENTITY */}
        {!loading && tab === 'readiness' && (
          <div className="space-y-6">
            <section className="rounded-xl bg-white border border-black/10 p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-[#111111]">
                  Pre-Launch Legal &amp; Compliance Checklist
                </h2>
                <span className="text-xs font-mono text-[#5C5852]">
                  {readyCount} / {checklist.length} confirmed
                </span>
              </div>
              <div className="space-y-2.5">
                {checklist.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-3.5 flex items-start gap-3 text-xs ${
                      item.ready
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-amber-50/60 border-amber-200'
                    }`}
                  >
                    {item.ready ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-semibold text-[#111111]">{item.label}</p>
                      {!item.ready && (
                        <p className="text-[#5C5852] mt-0.5">{item.actionHint}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <form
              onSubmit={handleSaveLegalSettings}
              className="rounded-xl bg-white border border-black/10 p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-semibold text-[#111111]">
                Legal Entity Placeholders &amp; Disclosure Controls
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">Website Name</label>
                  <input
                    type="text"
                    required
                    value={legalSettings.brandName}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({ ...prev, brandName: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Official Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    value={legalSettings.contactEmail}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({ ...prev, contactEmail: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Legal Owner / Business Name
                  </label>
                  <input
                    type="text"
                    value={legalSettings.legalOwnerPlaceholder}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({
                        ...prev,
                        legalOwnerPlaceholder: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Business Entity Status
                  </label>
                  <input
                    type="text"
                    value={legalSettings.businessEntityStatus}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({
                        ...prev,
                        businessEntityStatus: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Registered Address / City &amp; State
                  </label>
                  <input
                    type="text"
                    value={legalSettings.registeredAddressPlaceholder}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({
                        ...prev,
                        registeredAddressPlaceholder: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Grievance Officer Name &amp; Contact
                  </label>
                  <input
                    type="text"
                    value={legalSettings.grievanceOfficerPlaceholder}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({
                        ...prev,
                        grievanceOfficerPlaceholder: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Contact Phone (if applicable)
                  </label>
                  <input
                    type="text"
                    value={legalSettings.phonePlaceholder}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({ ...prev, phonePlaceholder: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    GSTIN / PAN (if registered)
                  </label>
                  <input
                    type="text"
                    value={legalSettings.gstinPanPlaceholder}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({
                        ...prev,
                        gstinPanPlaceholder: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#5C5852] mb-1">
                  Amazon Required Statement (Must remain exact verbatim)
                </label>
                <input
                  type="text"
                  required
                  value={legalSettings.amazonRequiredStatement}
                  onChange={(e) =>
                    setLegalSettings((prev) => ({
                      ...prev,
                      amazonRequiredStatement: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#5C5852] mb-1">
                  Product &amp; Price Disclaimer Text
                </label>
                <textarea
                  rows={2}
                  required
                  value={legalSettings.productPriceNotice}
                  onChange={(e) =>
                    setLegalSettings((prev) => ({
                      ...prev,
                      productPriceNotice: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-black/10">
                <label className="inline-flex items-center gap-2 text-xs text-[#111111] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={legalSettings.analyticsConsentRequired}
                    onChange={(e) =>
                      setLegalSettings((prev) => ({
                        ...prev,
                        analyticsConsentRequired: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#FF5532]"
                  />
                  <span>
                    Gate product/affiliate click telemetry behind visitor Cookie Consent
                  </span>
                </label>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors"
                >
                  Save Legal Identity &amp; Controls
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2: LEGAL PAGES CMS + PREVIEW + CHANGE LOG */}
        {!loading && tab === 'pages' && draftPage && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 rounded-xl bg-white border border-black/10 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#5C5852] px-2 pb-1">
                  Select Policy Page
                </p>
                {legalPages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPageId(p.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                      selectedPageId === p.id
                        ? 'bg-[#111111] text-white'
                        : 'hover:bg-[#F3F0EA] text-[#111111]'
                    }`}
                  >
                    <span className="font-medium truncate">{p.title}</span>
                    <span
                      className={`text-[10px] font-mono uppercase shrink-0 ${
                        p.status === 'published'
                          ? selectedPageId === p.id
                            ? 'text-emerald-300'
                            : 'text-emerald-700'
                          : 'text-amber-600'
                      }`}
                    >
                      {p.status}
                    </span>
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSavePolicyPage}
                className="lg:col-span-8 rounded-xl bg-white border border-black/10 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-black/10">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#111111]">
                      Edit: {draftPage.title}
                    </h2>
                    <p className="text-xs font-mono text-[#78746E]">
                      Version {draftPage.version} · Last reviewed {draftPage.lastReviewedAt}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                    <Link
                      to={`${LEGAL_PAGE_ROUTES[draftPage.slug as LegalPageSlug] || `/legal/${draftPage.slug}`}?preview=1`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white border border-black/10 text-xs font-medium text-[#5C5852] hover:text-[#111111]"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Live Route</span>
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[#5C5852] mb-1">Page Title</label>
                    <input
                      type="text"
                      required
                      value={draftPage.title}
                      onChange={(e) =>
                        setDraftPage((prev) => (prev ? { ...prev, title: e.target.value } : prev))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5C5852] mb-1">Visibility</label>
                    <select
                      value={draftPage.status}
                      onChange={(e) =>
                        setDraftPage((prev) =>
                          prev
                            ? { ...prev, status: e.target.value as 'published' | 'draft' }
                            : prev,
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">Summary</label>
                  <textarea
                    rows={2}
                    value={draftPage.summary}
                    onChange={(e) =>
                      setDraftPage((prev) => (prev ? { ...prev, summary: e.target.value } : prev))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm"
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#111111]">Policy Sections</p>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPage((prev) =>
                          prev
                            ? {
                                ...prev,
                                sections: [...prev.sections, { heading: 'New Section', body: '' }],
                              }
                            : prev,
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3F0EA] text-xs font-medium text-[#111111]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Section</span>
                    </button>
                  </div>

                  {draftPage.sections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-[#FAF8F5] border border-black/10 p-3.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={sec.heading}
                          onChange={(e) =>
                            setDraftPage((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.sections];
                              next[idx] = { ...next[idx], heading: e.target.value };
                              return { ...prev, sections: next };
                            })
                          }
                          placeholder="Section Heading"
                          className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-black/15 text-xs font-semibold"
                        />
                        {draftPage.sections.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPage((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      sections: prev.sections.filter((_, i) => i !== idx),
                                    }
                                  : prev,
                              )
                            }
                            aria-label="Remove section"
                            className="p-1.5 text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={sec.body}
                        onChange={(e) =>
                          setDraftPage((prev) => {
                            if (!prev) return prev;
                            const next = [...prev.sections];
                            next[idx] = { ...next[idx], body: e.target.value };
                            return { ...prev, sections: next };
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-white border border-black/15 text-xs leading-relaxed"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Change Summary (recorded in Policy History)
                  </label>
                  <input
                    type="text"
                    value={changeSummary}
                    onChange={(e) => setChangeSummary(e.target.value)}
                    placeholder="e.g. Confirmed business address and updated DPDP section"
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white transition-colors"
                >
                  Save &amp; Publish Revision
                </button>
              </form>
            </div>

            {policyLogs.length > 0 && (
              <section className="rounded-xl bg-white border border-black/10 p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#FF5532]" />
                  <h3 className="font-display text-base font-semibold text-[#111111]">
                    Policy Revision History
                  </h3>
                </div>
                <div className="divide-y divide-black/10 text-xs">
                  {policyLogs.map((log) => (
                    <div key={log.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#111111]">{log.pageTitle}</span>{' '}
                        <span className="font-mono text-[#78746E]">(v{log.version})</span> —{' '}
                        <span className="text-[#3B3834]">{log.changeSummary}</span>
                      </div>
                      <span className="text-[#78746E] font-mono">{log.actorEmail}</span>
                    </div>
                  ))}
                </div>
                {hasMorePolicyLogs && (
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={loadingMorePolicyLogs}
                      onClick={() => void handleLoadMorePolicyLogs()}
                      className="px-4 py-2 rounded-lg bg-[#F3F0EA] hover:bg-[#E7E2D8] text-xs font-semibold text-[#111111] transition-colors disabled:opacity-60"
                    >
                      {loadingMorePolicyLogs ? 'Loading...' : 'Load More Revisions'}
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* TAB 3: AFFILIATE PARTNERS */}
        {!loading && tab === 'partners' && (
          <div className="space-y-4">
            {partners.map((partner) => (
              <div
                key={partner.id}
                className="rounded-xl bg-white border border-black/10 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#111111]">
                      {partner.partnerName} ({partner.platformKey})
                    </h2>
                    <p className="text-xs text-[#5C5852]">
                      Controls CTA wording and disclosure labels on every {partner.platformKey}{' '}
                      product card and detail page.
                    </p>
                  </div>
                  <select
                    value={partner.accountStatus}
                    onChange={(e) =>
                      setPartners((prev) =>
                        prev.map((p) =>
                          p.id === partner.id
                            ? { ...p, accountStatus: e.target.value as PartnerAccountStatus }
                            : p,
                        ),
                      )
                    }
                    className="px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs font-semibold"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending_approval">Pending Approval</option>
                    <option value="paused">Paused</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">Disclosure Text</label>
                  <textarea
                    rows={2}
                    value={partner.disclosureText}
                    onChange={(e) =>
                      setPartners((prev) =>
                        prev.map((p) =>
                          p.id === partner.id ? { ...p, disclosureText: e.target.value } : p,
                        ),
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#5C5852] mb-1">
                      Approved Domains (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={partner.approvedDomains.join(', ')}
                      onChange={(e) =>
                        setPartners((prev) =>
                          prev.map((p) =>
                            p.id === partner.id
                              ? {
                                  ...p,
                                  approvedDomains: e.target.value
                                    .split(',')
                                    .map((d) => d.trim())
                                    .filter(Boolean),
                                }
                              : p,
                          ),
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#5C5852] mb-1">
                        Tracking Query Param (e.g. tag, affid)
                      </label>
                      <input
                        type="text"
                        value={partner.trackingParamName || ''}
                        onChange={(e) =>
                          setPartners((prev) =>
                            prev.map((p) =>
                              p.id === partner.id
                                ? { ...p, trackingParamName: e.target.value.trim() }
                                : p,
                            ),
                          )
                        }
                        placeholder="tag"
                        className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#5C5852] mb-1">
                        Affiliate Tag ID (e.g. styleaura-21)
                      </label>
                      <input
                        type="text"
                        value={partner.trackingTagValue || ''}
                        onChange={(e) =>
                          setPartners((prev) =>
                            prev.map((p) =>
                              p.id === partner.id
                                ? { ...p, trackingTagValue: e.target.value.trim() }
                                : p,
                            ),
                          )
                        }
                        placeholder="styleaura-21"
                        className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                {partner.trackingParamName && partner.trackingTagValue && (
                  <p className="text-[11px] font-mono text-[#5C5852] bg-[#FAF8F5] px-3 py-1.5 rounded border border-black/10">
                    Auto-tag preview:{' '}
                    <span className="text-[#111111]">
                      ?{partner.trackingParamName}={partner.trackingTagValue}
                    </span>{' '}
                    ({partner.accountStatus === 'approved' ? 'Active on approved domains' : 'Paused until partner approved'})
                  </p>
                )}

                <div className="flex items-center">
                  <label className="inline-flex items-center gap-2 text-xs text-[#111111] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={partner.logoAuthorised}
                      onChange={(e) =>
                        setPartners((prev) =>
                          prev.map((p) =>
                            p.id === partner.id
                              ? { ...p, logoAuthorised: e.target.checked }
                              : p,
                          ),
                        )
                      }
                      className="w-4 h-4 accent-[#FF5532]"
                    />
                    <span>Trademark / Logo Usage Authorised by Partner</span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs text-[#5C5852] mb-1">
                    Programme Link &amp; Content Rules
                  </label>
                  <textarea
                    rows={2}
                    value={partner.linkAndContentRules}
                    onChange={(e) =>
                      setPartners((prev) =>
                        prev.map((p) =>
                          p.id === partner.id
                            ? { ...p, linkAndContentRules: e.target.value }
                            : p,
                        ),
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15 text-xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => void handleSavePartner(partner)}
                  className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
                >
                  Save {partner.partnerName} Settings
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 4: GRIEVANCES */}
        {!loading && tab === 'grievances' && (
          <div className="space-y-4">
            {grievances.length === 0 ? (
              <div className="rounded-xl bg-white border border-black/10 p-10 text-center text-sm text-[#5C5852]">
                No grievance or contact submissions recorded yet.
              </div>
            ) : (
              grievances.map((item) => {
                const draft = grievanceDrafts[item.id] || {
                  status: item.status,
                  note: item.adminResponseNote || '',
                };
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-white border border-black/10 p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#FF5532]">
                          {item.referenceNumber}
                        </span>{' '}
                        · <span className="font-semibold text-[#111111]">{item.category}</span>
                      </div>
                      <span className="font-mono uppercase px-2 py-0.5 rounded bg-[#F3F0EA]">
                        {item.status}
                      </span>
                    </div>
                    <p className="text-[#5C5852]">
                      From: <strong className="text-[#111111]">{item.senderName}</strong> (
                      {item.senderEmail})
                      {item.orderOrProductRef ? ` · Ref: ${item.orderOrProductRef}` : ''}
                    </p>
                    <p className="text-sm text-[#111111] bg-[#FAF8F5] rounded-lg p-3 whitespace-pre-line">
                      {item.message}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-1">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setGrievanceDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, status: e.target.value as GrievanceStatus },
                          }))
                        }
                        className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15"
                      >
                        <option value="open">Open</option>
                        <option value="in_review">In Review</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Resolution / admin note..."
                        value={draft.note}
                        onChange={(e) =>
                          setGrievanceDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, note: e.target.value },
                          }))
                        }
                        className="sm:col-span-6 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15"
                      />
                      <div className="sm:col-span-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateGrievanceReport(item.id, draft.status, draft.note);
                            await loadAll();
                            setNotice(`Updated grievance ${item.referenceNumber}.`);
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-white font-semibold"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteGrievanceReport(item.id);
                            await loadAll();
                            setNotice(`Deleted grievance ${item.referenceNumber}.`);
                          }}
                          aria-label={`Delete grievance ${item.referenceNumber}`}
                          className="p-2 rounded-lg border border-black/10 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            {hasMoreGrievances && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMoreGrievances}
                  onClick={() => void handleLoadMoreGrievances()}
                  className="px-5 py-2.5 rounded-lg bg-white hover:bg-[#F3F0EA] border border-black/10 text-xs font-semibold text-[#111111] transition-colors disabled:opacity-60"
                >
                  {loadingMoreGrievances ? 'Loading...' : 'Load More Grievances'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: COPYRIGHT & IP REPORTS */}
        {!loading && tab === 'ip' && (
          <div className="space-y-4">
            {ipReports.length === 0 ? (
              <div className="rounded-xl bg-white border border-black/10 p-10 text-center text-sm text-[#5C5852]">
                No copyright or IP infringement reports submitted yet.
              </div>
            ) : (
              ipReports.map((item) => {
                const draft = ipDrafts[item.id] || {
                  status: item.status,
                  note: item.adminResolutionNote || '',
                };
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-white border border-black/10 p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-[#FF5532]" />
                        <span className="font-mono font-semibold text-[#FF5532]">
                          {item.referenceNumber}
                        </span>
                        <span className="font-semibold text-[#111111]">
                          {item.reportType} · {item.requestedAction}
                        </span>
                      </div>
                      <span className="font-mono uppercase px-2 py-0.5 rounded bg-[#F3F0EA]">
                        {item.status}
                      </span>
                    </div>
                    <p className="text-[#5C5852]">
                      Claimant: <strong className="text-[#111111]">{item.claimantName}</strong> (
                      {item.claimantEmail})
                    </p>
                    <p className="text-[#111111]">
                      Target: <span className="font-mono">{item.affectedUrlOrProduct}</span>
                    </p>
                    <p className="text-sm text-[#111111] bg-[#FAF8F5] rounded-lg p-3 whitespace-pre-line">
                      {item.ownershipDetails}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center pt-1">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setIpDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, status: e.target.value as IpReportStatus },
                          }))
                        }
                        className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15"
                      >
                        <option value="open">Open</option>
                        <option value="under_review">Under Review</option>
                        <option value="removed">Content Removed</option>
                        <option value="resolved">Resolved</option>
                        <option value="rejected">Rejected</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Resolution / takedown note..."
                        value={draft.note}
                        onChange={(e) =>
                          setIpDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, note: e.target.value },
                          }))
                        }
                        className="sm:col-span-6 px-3 py-2 rounded-lg bg-[#FAF8F5] border border-black/15"
                      />
                      <div className="sm:col-span-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateIpReport(item.id, draft.status, draft.note);
                            await loadAll();
                            setNotice(`Updated IP report ${item.referenceNumber}.`);
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-white font-semibold"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteIpReport(item.id);
                            await loadAll();
                            setNotice(`Deleted IP report ${item.referenceNumber}.`);
                          }}
                          aria-label={`Delete IP report ${item.referenceNumber}`}
                          className="p-2 rounded-lg border border-black/10 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            {hasMoreIpReports && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMoreIpReports}
                  onClick={() => void handleLoadMoreIpReports()}
                  className="px-5 py-2.5 rounded-lg bg-white hover:bg-[#F3F0EA] border border-black/10 text-xs font-semibold text-[#111111] transition-colors disabled:opacity-60"
                >
                  {loadingMoreIpReports ? 'Loading...' : 'Load More IP Reports'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* PREVIEW MODAL BEFORE PUBLISHING */}
        {previewOpen && draftPage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Legal Policy Preview"
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          >
            <div className="max-w-2xl w-full max-h-[85vh] overflow-y-auto rounded-2xl bg-[#FAF8F5] border border-black/15 p-6 sm:p-8 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-black/10 pb-4">
                <div>
                  <p className="text-xs font-mono text-[#FF5532]">
                    Preview ({draftPage.status}) · Version {Number(draftPage.version || 1) + 1}
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-[#111111]">
                    {draftPage.title}
                  </h3>
                  <p className="text-xs text-[#5C5852] mt-1">{draftPage.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-black/10 text-xs font-medium"
                >
                  Close
                </button>
              </div>
              {draftPage.sections.map((s, idx) => (
                <div key={idx} className="space-y-1.5">
                  <h4 className="font-display text-lg font-semibold text-[#111111]">
                    {s.heading}
                  </h4>
                  <p className="text-xs sm:text-sm text-[#3B3834] leading-relaxed whitespace-pre-line">
                    {s.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
