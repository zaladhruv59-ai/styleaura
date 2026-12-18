import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cookie,
  ExternalLink,
  FileText,
  Mail,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCookieConsent } from '../contexts/CookieConsentContext';
import { useStore } from '../contexts/StoreContext';
import {
  fetchLegalPages,
  submitGrievanceReport,
  submitIpReport,
} from '../services/firestoreService';
import type {
  GrievanceCategory,
  IpReportType,
  LegalPageDoc,
  LegalPageSlug,
} from '../types';
import { validateSafeHref } from '../utils/catalog';
import {
  AMAZON_ASSOCIATE_STATEMENT,
  checkLocalRateLimit,
  LEGAL_PAGE_ROUTES,
  recordLocalSubmission,
  validateGrievanceInput,
  validateIpReportInput,
} from '../utils/compliance';

const GRIEVANCE_CATEGORIES: GrievanceCategory[] = [
  'General Website Inquiry',
  'Broken Link / Incorrect Product Info',
  'Privacy / Data Deletion Request',
  'Grievance / Complaint',
  'Affiliate Compliance Question',
];

const IP_REPORT_TYPES: IpReportType[] = [
  'Copyright Infringement',
  'Unauthorised Product Image',
  'Trademark Misuse',
  'Incorrect Attribution',
  'Other IP Issue',
];

function LegalBreadcrumb({ current }: { current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-[#5C5852] flex items-center gap-2">
      <Link to="/" className="hover:text-[#111111]">
        Home
      </Link>
      <span aria-hidden="true">/</span>
      <Link to="/legal" className="hover:text-[#111111]">
        Legal Centre
      </Link>
      <span aria-hidden="true">/</span>
      <span className="text-[#111111] truncate">{current}</span>
    </nav>
  );
}

function LegalSidebarNav({ activeSlug }: { activeSlug?: string }) {
  const { legalPages } = useStore();
  return (
    <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
      <div className="rounded-xl bg-white border border-black/10 p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#78746E] mb-3">
          Legal Centre
        </p>
        <nav aria-label="Legal policies" className="space-y-1">
          <Link
            to="/legal"
            className={`block px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
              !activeSlug
                ? 'bg-[#111111] text-white'
                : 'text-[#5C5852] hover:bg-[#F3F0EA] hover:text-[#111111]'
            }`}
          >
            Legal Centre Overview
          </Link>
          {legalPages.map((page) => {
            const path =
              LEGAL_PAGE_ROUTES[page.slug as LegalPageSlug] || `/legal/${page.slug}`;
            const isActive = activeSlug === page.slug;
            return (
              <Link
                key={page.id}
                to={path}
                className={`block px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#FF5532] text-white'
                    : 'text-[#5C5852] hover:bg-[#F3F0EA] hover:text-[#111111]'
                }`}
              >
                {page.title}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl bg-[#F3F0EA] border border-black/10 p-5 space-y-2 text-xs">
        <p className="font-semibold text-[#111111]">Amazon Associate Notice</p>
        <p className="text-[#3B3834] leading-relaxed font-medium">
          {AMAZON_ASSOCIATE_STATEMENT}
        </p>
        <p className="text-[#5C5852] pt-1">
          Support: <span className="text-[#111111] font-medium">zaladhruv60@gmail.com</span>
        </p>
      </div>
    </aside>
  );
}

export function LegalCentreHubPage() {
  const { legalPages, legalSettings, affiliatePartners } = useStore();
  const { openModal } = useCookieConsent();

  const hasUnconfirmedFields = [
    legalSettings.legalOwnerPlaceholder,
    legalSettings.registeredAddressPlaceholder,
    legalSettings.grievanceOfficerPlaceholder,
  ].some((v) => !v || v.includes('[') || v.includes('REQUIRED'));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-10 text-[#111111]">
      <div className="space-y-3 border-b border-black/10 pb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FF5532]">
          Compliance &amp; Governance
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
          {legalSettings.brandName || 'StyleAura'} Legal Centre
        </h1>
        <p className="text-sm text-[#5C5852] max-w-2xl leading-relaxed">
          Transparent policies explaining how affiliate discovery works, how privacy and browser
          storage are handled, and how to contact us for complaints, privacy requests, or
          copyright notices.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <div className="px-4 py-2.5 rounded-lg bg-[#F3F0EA] border border-black/10 text-xs font-medium text-[#111111]">
            {legalSettings.amazonRequiredStatement || AMAZON_ASSOCIATE_STATEMENT}
          </div>
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
          >
            <Cookie className="w-3.5 h-3.5" />
            <span>Manage Cookie Preferences</span>
          </button>
        </div>
      </div>

      {hasUnconfirmedFields && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-900 leading-relaxed">
            <p className="font-semibold">Pre-Launch Legal Details Marked for Confirmation</p>
            <p>
              Operator entity name, registered address, and statutory grievance officer details
              currently use explicit placeholders until confirmed by the site owner and reviewed by
              an Indian lawyer/CA. See{' '}
              <Link to="/privacy-policy" className="underline font-medium">
                Privacy Policy
              </Link>{' '}
              or update via{' '}
              <Link to="/admin/legal" className="underline font-medium">
                Admin Legal &amp; Compliance
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {legalPages.map((page) => {
          const path =
            LEGAL_PAGE_ROUTES[page.slug as LegalPageSlug] || `/legal/${page.slug}`;
          return (
            <Link
              key={page.id}
              to={path}
              className="group rounded-xl bg-white border border-black/10 hover:border-[#FF5532] p-6 flex flex-col justify-between transition-all hover:-translate-y-0.5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <FileText className="w-4 h-4 text-[#FF5532]" />
                  <span className="text-[11px] font-mono text-[#78746E]">
                    Updated {page.lastReviewedAt}
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold text-[#111111] group-hover:text-[#FF5532] transition-colors">
                  {page.title}
                </h2>
                <p className="text-xs text-[#5C5852] leading-relaxed">{page.summary}</p>
              </div>
              <div className="mt-5 pt-3 border-t border-black/10 flex items-center justify-between text-xs font-medium text-[#111111]">
                <span>Read Policy</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

      <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#FF5532]" />
          <h2 className="font-display text-xl font-semibold text-[#111111]">
            Retailer &amp; Affiliate Programme Status
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {affiliatePartners.map((partner) => (
            <div
              key={partner.id}
              className="rounded-lg bg-[#FAF8F5] border border-black/10 p-4 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#111111]">{partner.partnerName}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                    partner.accountStatus === 'approved'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {partner.accountStatus.replace('_', ' ')}
                </span>
              </div>
              <p className="text-[#5C5852] leading-relaxed">{partner.disclosureText}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function DynamicLegalPage({ forcedSlug }: { forcedSlug?: LegalPageSlug }) {
  const { slug: routeSlug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const { isAdmin } = useAuth();
  const { legalPages, legalSettings, affiliatePartners } = useStore();
  const { preferences, acceptAll, rejectOptional, saveCustomPreferences, openModal } =
    useCookieConsent();

  const targetSlug = forcedSlug || routeSlug || 'affiliate-disclosure';
  const isAdminPreview = searchParams.get('preview') === '1' && isAdmin;
  const [previewDoc, setPreviewDoc] = useState<LegalPageDoc | null>(null);

  useEffect(() => {
    if (!isAdminPreview) {
      setPreviewDoc(null);
      return;
    }
    let cancelled = false;
    void fetchLegalPages(true).then((docs) => {
      if (cancelled) return;
      const found = docs.find((d) => d.slug === targetSlug || d.id === targetSlug) ?? null;
      setPreviewDoc(found);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdminPreview, targetSlug]);

  const page =
    previewDoc ||
    legalPages.find((d) => d.slug === targetSlug || d.id === targetSlug);

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[#111111]">
          Legal Page Not Found
        </h1>
        <p className="text-sm text-[#5C5852]">
          This policy may be in draft mode or does not exist.
        </p>
        <Link
          to="/legal"
          className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#111111] text-xs font-semibold text-white"
        >
          Visit Legal Centre
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6 text-[#111111]">
      <LegalBreadcrumb current={page.title} />

      {page.status === 'draft' && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
          Admin Draft Preview — This policy is currently saved as a draft and is not publicly visible.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <article className="lg:col-span-8 rounded-xl bg-white border border-black/10 p-6 sm:p-10 space-y-7">
          <header className="border-b border-black/10 pb-6 space-y-2.5">
            <p className="text-xs font-mono text-[#78746E]">
              Last reviewed: {page.lastReviewedAt} · Version {page.version}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              {page.title}
            </h1>
            {page.summary && (
              <p className="text-sm text-[#5C5852] leading-relaxed">{page.summary}</p>
            )}
          </header>

          {page.slug === 'affiliate-disclosure' && (
            <div className="rounded-xl bg-[#F3F0EA] border border-black/10 p-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FF5532]">
                Required Amazon Associates Statement
              </p>
              <p className="text-sm font-semibold text-[#111111]">
                {legalSettings.amazonRequiredStatement || AMAZON_ASSOCIATE_STATEMENT}
              </p>
            </div>
          )}

          {page.requiresLegalReview && page.lawyerReviewNotes && (
            <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-semibold">Pre-Launch Legal Review Note</p>
                <p className="mt-0.5 leading-relaxed">{page.lawyerReviewNotes}</p>
              </div>
            </div>
          )}

          <div className="space-y-7">
            {page.sections.map((section, idx) => (
              <section key={`${section.heading}-${idx}`} className="space-y-2.5">
                <h2 className="font-display text-xl font-semibold text-[#111111]">
                  {section.heading}
                </h2>
                <p className="text-sm text-[#3B3834] leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]">
                  {section.body
                    .replace(
                      /\[LEGAL_OWNER_OR_BUSINESS_NAME_REQUIRED\]/g,
                      legalSettings.legalOwnerPlaceholder || '[LEGAL_OWNER_OR_BUSINESS_NAME_REQUIRED]',
                    )
                    .replace(
                      /\[CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED\]/g,
                      legalSettings.registeredAddressPlaceholder ||
                        '[CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED]',
                    )
                    .replace(
                      /\[CONTACT_PHONE_REQUIRED_IF_APPLICABLE\]/g,
                      legalSettings.phonePlaceholder || '[CONTACT_PHONE_REQUIRED_IF_APPLICABLE]',
                    )
                    .replace(
                      /\[GRIEVANCE_OFFICER_NAME_AND_DESIGNATED_CONTACT_REQUIRED_IF_APPLICABLE\]/g,
                      legalSettings.grievanceOfficerPlaceholder ||
                        '[GRIEVANCE_OFFICER_NAME_AND_DESIGNATED_CONTACT_REQUIRED_IF_APPLICABLE]',
                    )}
                </p>
              </section>
            ))}
          </div>

          {page.slug === 'affiliate-disclosure' && (
            <section className="pt-6 border-t border-black/10 space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#111111]">
                Partner-Specific Affiliate Status &amp; Rules
              </h2>
              <div className="space-y-3">
                {affiliatePartners.map((partner) => (
                  <div
                    key={partner.id}
                    className="rounded-xl bg-[#FAF8F5] border border-black/10 p-4 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#111111]">
                        {partner.partnerName} ({partner.platformKey})
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded font-mono uppercase text-[10px] ${
                          partner.accountStatus === 'approved'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {partner.accountStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-[#3B3834] leading-relaxed">{partner.disclosureText}</p>
                    <p className="text-[#5C5852]">
                      Approved destination domains:{' '}
                      <span className="font-mono text-[#111111]">
                        {partner.approvedDomains.join(', ')}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-4 pt-1">
                      {partner.programTermsUrl && (
                        <a
                          href={validateSafeHref(partner.programTermsUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#FF5532] hover:underline"
                        >
                          <span>Programme Terms</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {partner.privacyPolicyUrl && (
                        <a
                          href={validateSafeHref(partner.privacyPolicyUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#5C5852] hover:text-[#111111] hover:underline"
                        >
                          <span>Partner Privacy Policy</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {page.slug === 'cookie-policy' && (
            <section className="pt-6 border-t border-black/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-semibold text-[#111111]">
                  Live Cookie &amp; Storage Controls
                </h2>
                <button
                  type="button"
                  onClick={openModal}
                  className="text-xs font-medium text-[#FF5532] hover:underline"
                >
                  Open Preferences Modal
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-[#FAF8F5] border border-black/10 p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-[#111111]">Essential Storage (Always Active)</p>
                    <p className="text-[#5C5852] mt-0.5">
                      Required for sign-in, guest shortlist/wishlist, and consent state.
                    </p>
                  </div>
                  <span className="font-mono text-emerald-700 font-semibold">ON</span>
                </div>

                <label className="rounded-xl bg-[#FAF8F5] border border-black/10 p-4 flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <p className="font-semibold text-[#111111]">Optional Product Analytics</p>
                    <p className="text-[#5C5852] mt-0.5">
                      Records product view events to understand catalog interest.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences.analytics}
                    onChange={(e) =>
                      saveCustomPreferences({
                        analytics: e.target.checked,
                        affiliateTelemetry: preferences.affiliateTelemetry,
                      })
                    }
                    className="w-4 h-4 accent-[#FF5532]"
                  />
                </label>

                <label className="rounded-xl bg-[#FAF8F5] border border-black/10 p-4 flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <p className="font-semibold text-[#111111]">Outbound Affiliate Telemetry</p>
                    <p className="text-[#5C5852] mt-0.5">
                      Logs clicks on Buy Now links to detect broken merchant URLs.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences.affiliateTelemetry}
                    onChange={(e) =>
                      saveCustomPreferences({
                        analytics: preferences.analytics,
                        affiliateTelemetry: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#FF5532]"
                  />
                </label>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={rejectOptional}
                    className="px-4 py-2 rounded-lg bg-[#F3F0EA] border border-black/10 font-medium text-[#111111]"
                  >
                    Use Essential Only
                  </button>
                  <button
                    type="button"
                    onClick={acceptAll}
                    className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] font-semibold text-white transition-colors"
                  >
                    Accept All Optional Analytics
                  </button>
                </div>
              </div>
            </section>
          )}

          {page.slug === 'privacy-policy' && (
            <section className="pt-6 border-t border-black/10 flex flex-wrap gap-3 text-xs">
              <Link
                to="/profile"
                className="px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-white font-semibold transition-colors"
              >
                Manage / Export / Delete Account Data
              </Link>
              <Link
                to="/contact"
                className="px-4 py-2.5 rounded-lg bg-[#F3F0EA] border border-black/10 font-medium text-[#111111]"
              >
                Submit Privacy Request
              </Link>
            </section>
          )}
        </article>

        <LegalSidebarNav activeSlug={page.slug} />
      </div>
    </div>
  );
}

export function ContactAndGrievancePage({ mode = 'contact' }: { mode?: 'contact' | 'grievance' }) {
  const { legalPages, legalSettings } = useStore();
  const pageDoc = legalPages.find(
    (p) => p.slug === (mode === 'grievance' ? 'grievance-policy' : 'contact-us'),
  );

  const [category, setCategory] = useState<GrievanceCategory>(
    mode === 'grievance' ? 'Grievance / Complaint' : 'General Website Inquiry',
  );
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [orderOrProductRef, setOrderOrProductRef] = useState('');
  const [message, setMessage] = useState('');
  const [consentAcknowledged, setConsentAcknowledged] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [mountedAt] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (Date.now() - mountedAt < 1500 && !honeypot) {
      setError('Please take a moment to complete the form before submitting.');
      return;
    }

    const limitCheck = checkLocalRateLimit('styleaura_grv_rate_v1', 3, 10 * 60 * 1000);
    if (!limitCheck.allowed) {
      setError(
        `Submission limit reached. Please wait about ${limitCheck.waitMinutes} minute(s) or email ${legalSettings.contactEmail || 'zaladhruv60@gmail.com'} directly.`,
      );
      return;
    }

    const validation = validateGrievanceInput({
      senderName,
      senderEmail,
      category,
      orderOrProductRef,
      message,
      consentAcknowledged,
      honeypot,
    });
    if (!validation.ok) {
      setError('error' in validation ? validation.error : 'Invalid input.');
      return;
    }

    setSubmitting(true);
    try {
      const ref = await submitGrievanceReport({
        category,
        senderName: validation.data.senderName,
        senderEmail: validation.data.senderEmail,
        orderOrProductRef: validation.data.orderOrProductRef,
        message: validation.data.message,
        consentAcknowledged: true,
      });
      recordLocalSubmission('styleaura_grv_rate_v1');
      setReferenceNumber(ref);
      setSenderName('');
      setSenderEmail('');
      setOrderOrProductRef('');
      setMessage('');
      setConsentAcknowledged(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit right now. Please email zaladhruv60@gmail.com directly.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6 text-[#111111]">
      <LegalBreadcrumb
        current={mode === 'grievance' ? 'Grievance & Complaint Policy' : 'Contact StyleAura'}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#FF5532]">
              <Mail className="w-4 h-4" />
              <span>{mode === 'grievance' ? 'Grievance Redressal' : 'Contact StyleAura'}</span>
            </div>
            <h1 className="font-display text-3xl font-semibold text-[#111111]">
              {pageDoc?.title || (mode === 'grievance' ? 'Grievance and Complaint Policy' : 'Contact StyleAura')}
            </h1>
            <p className="text-sm text-[#3B3834] leading-relaxed">
              For questions about StyleAura, website problems, incorrect product information,
              broken affiliate links, privacy concerns, or copyright complaints:
            </p>
            <div className="rounded-xl bg-[#FAF8F5] border border-black/10 p-4 text-xs space-y-1.5">
              <p>
                <span className="text-[#5C5852]">Website:</span>{' '}
                <strong className="text-[#111111]">{legalSettings.brandName || 'StyleAura'}</strong>
              </p>
              <p>
                <span className="text-[#5C5852]">Email:</span>{' '}
                <a
                  href={`mailto:${legalSettings.contactEmail || 'zaladhruv60@gmail.com'}`}
                  className="font-semibold text-[#FF5532] hover:underline"
                >
                  {legalSettings.contactEmail || 'zaladhruv60@gmail.com'}
                </a>
              </p>
              <p className="break-words [overflow-wrap:anywhere]">
                <span className="text-[#5C5852]">Registered Address:</span>{' '}
                <span className="text-[#111111] break-words [overflow-wrap:anywhere]">
                  {legalSettings.registeredAddressPlaceholder ||
                    '[CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED]'}
                </span>
              </p>
              {mode === 'grievance' && (
                <p className="break-words [overflow-wrap:anywhere]">
                  <span className="text-[#5C5852]">Grievance Officer:</span>{' '}
                  <span className="text-[#111111] break-words [overflow-wrap:anywhere]">
                    {legalSettings.grievanceOfficerPlaceholder ||
                      '[GRIEVANCE_OFFICER_NAME_AND_DESIGNATED_CONTACT_REQUIRED_IF_APPLICABLE]'}
                  </span>
                </p>
              )}
            </div>

            <div className="rounded-xl bg-[#F3F0EA] border border-black/10 p-4 text-xs text-[#3B3834] leading-relaxed">
              Please note that StyleAura does not handle retailer orders, payments, shipping,
              cancellations, returns, or refunds. For those matters, contact the retailer directly.
            </div>
          </section>

          {pageDoc && pageDoc.sections.length > 0 && (
            <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-5">
              {pageDoc.sections.map((sec, idx) => (
                <div key={`${sec.heading}-${idx}`} className="space-y-1.5">
                  <h2 className="font-display text-lg font-semibold text-[#111111]">
                    {sec.heading}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#3B3834] leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]">
                    {sec.body
                      .replace(
                        /\[LEGAL_OWNER_OR_BUSINESS_NAME_REQUIRED\]/g,
                        legalSettings.legalOwnerPlaceholder || '[LEGAL_OWNER_OR_BUSINESS_NAME_REQUIRED]',
                      )
                      .replace(
                        /\[CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED\]/g,
                        legalSettings.registeredAddressPlaceholder ||
                          '[CITY_STATE_AND_REGISTERED_ADDRESS_REQUIRED]',
                      )
                      .replace(
                        /\[CONTACT_PHONE_REQUIRED_IF_APPLICABLE\]/g,
                        legalSettings.phonePlaceholder || '[CONTACT_PHONE_REQUIRED_IF_APPLICABLE]',
                      )
                      .replace(
                        /\[GRIEVANCE_OFFICER_NAME_AND_DESIGNATED_CONTACT_REQUIRED_IF_APPLICABLE\]/g,
                        legalSettings.grievanceOfficerPlaceholder ||
                          '[GRIEVANCE_OFFICER_NAME_AND_DESIGNATED_CONTACT_REQUIRED_IF_APPLICABLE]',
                      )}
                  </p>
                </div>
              ))}
            </section>
          )}

          <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#111111]">
                {mode === 'grievance' ? 'Submit a Formal Grievance or Complaint' : 'Send an Inquiry or Report'}
              </h2>
              <p className="text-xs text-[#5C5852] mt-1">
                Do not enter credit card numbers, passwords, or government ID numbers in this form.
              </p>
            </div>

            {referenceNumber && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 space-y-1.5 text-xs text-emerald-900"
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>Submission Received</span>
                </div>
                <p>
                  Your reference number is{' '}
                  <span className="font-mono font-semibold">{referenceNumber}</span>. Please keep
                  this ID for follow-up via{' '}
                  <span className="font-medium">{legalSettings.contactEmail || 'zaladhruv60@gmail.com'}</span>.
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Honeypot spam trap */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="sa-company-website">Leave empty</label>
                <input
                  id="sa-company-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="grv-name" className="block text-xs text-[#5C5852] mb-1.5">
                    Your Name *
                  </label>
                  <input
                    id="grv-name"
                    type="text"
                    required
                    maxLength={120}
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="grv-email" className="block text-xs text-[#5C5852] mb-1.5">
                    Contact Email *
                  </label>
                  <input
                    id="grv-email"
                    type="email"
                    required
                    maxLength={200}
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="grv-cat" className="block text-xs text-[#5C5852] mb-1.5">
                    Category *
                  </label>
                  <select
                    id="grv-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as GrievanceCategory)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  >
                    {GRIEVANCE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="grv-ref" className="block text-xs text-[#5C5852] mb-1.5">
                    Product URL / Name (Optional)
                  </label>
                  <input
                    id="grv-ref"
                    type="text"
                    maxLength={160}
                    placeholder="e.g. /products/aether-reference-anc-headphones"
                    value={orderOrProductRef}
                    onChange={(e) => setOrderOrProductRef(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="grv-msg" className="block text-xs text-[#5C5852] mb-1.5">
                  Message Details (min 15 characters) *
                </label>
                <textarea
                  id="grv-msg"
                  rows={4}
                  required
                  minLength={15}
                  maxLength={2500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe the broken link, product discrepancy, privacy request, or complaint..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#5C5852] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAcknowledged}
                  onChange={(e) => setConsentAcknowledged(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#FF5532]"
                />
                <span>
                  I understand StyleAura will store these contact details solely to review and
                  respond to this inquiry in line with the{' '}
                  <Link to="/privacy-policy" className="underline text-[#111111]">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Inquiry'}
              </button>
            </form>
          </section>
        </div>

        <LegalSidebarNav activeSlug={mode === 'grievance' ? 'grievance-policy' : 'contact-us'} />
      </div>
    </div>
  );
}

export function CopyrightIpReportPage() {
  const { legalPages, legalSettings } = useStore();
  const pageDoc = legalPages.find((p) => p.slug === 'copyright-ip-policy');

  const [reportType, setReportType] = useState<IpReportType>('Copyright Infringement');
  const [claimantName, setClaimantName] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [affectedUrlOrProduct, setAffectedUrlOrProduct] = useState('');
  const [ownershipDetails, setOwnershipDetails] = useState('');
  const [requestedAction, setRequestedAction] = useState<
    'Remove Content' | 'Update Attribution' | 'Replace Image'
  >('Remove Content');
  const [goodFaithDeclaration, setGoodFaithDeclaration] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [mountedAt] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (Date.now() - mountedAt < 1500 && !honeypot) {
      setError('Please complete the form details before submitting.');
      return;
    }

    const limitCheck = checkLocalRateLimit('styleaura_ip_rate_v1', 3, 10 * 60 * 1000);
    if (!limitCheck.allowed) {
      setError(
        `Submission limit reached. Please wait about ${limitCheck.waitMinutes} minute(s) or email ${legalSettings.contactEmail || 'zaladhruv60@gmail.com'}.`,
      );
      return;
    }

    const validation = validateIpReportInput({
      claimantName,
      claimantEmail,
      affectedUrlOrProduct,
      ownershipDetails,
      goodFaithDeclaration,
      honeypot,
    });
    if (!validation.ok) {
      setError('error' in validation ? validation.error : 'Invalid IP report input.');
      return;
    }

    setSubmitting(true);
    try {
      const ref = await submitIpReport({
        reportType,
        claimantName: validation.data.claimantName,
        claimantEmail: validation.data.claimantEmail,
        affectedUrlOrProduct: validation.data.affectedUrlOrProduct,
        ownershipDetails: validation.data.ownershipDetails,
        requestedAction,
        goodFaithDeclaration: true,
      });
      recordLocalSubmission('styleaura_ip_rate_v1');
      setReferenceNumber(ref);
      setClaimantName('');
      setClaimantEmail('');
      setAffectedUrlOrProduct('');
      setOwnershipDetails('');
      setGoodFaithDeclaration(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not submit IP report right now. Email zaladhruv60@gmail.com directly.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6 text-[#111111]">
      <LegalBreadcrumb current="Copyright & IP Policy" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#FF5532]">
              <ShieldAlert className="w-4 h-4" />
              <span>Copyright &amp; Image Rights</span>
            </div>
            <h1 className="font-display text-3xl font-semibold text-[#111111]">
              {pageDoc?.title || 'Copyright & Intellectual Property Policy'}
            </h1>
            {pageDoc?.sections.map((sec, idx) => (
              <div key={`${sec.heading}-${idx}`} className="space-y-1.5">
                <h2 className="font-display text-lg font-semibold text-[#111111]">
                  {sec.heading}
                </h2>
                <p className="text-sm text-[#3B3834] leading-relaxed whitespace-pre-line">
                  {sec.body}
                </p>
              </div>
            ))}
          </section>

          <section className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FF5532]" />
              <h2 className="font-display text-2xl font-semibold text-[#111111]">
                Report Unauthorised Image, Trademark, or Content
              </h2>
            </div>

            {referenceNumber && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 space-y-1 text-xs text-emerald-900"
              >
                <p className="font-semibold text-sm">IP Notice Logged</p>
                <p>
                  Reference number: <span className="font-mono font-semibold">{referenceNumber}</span>
                  . Our team will review the affected asset and respond via{' '}
                  {legalSettings.contactEmail || 'zaladhruv60@gmail.com'}.
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="hidden" aria-hidden="true">
                <label htmlFor="sa-ip-hp">Leave empty</label>
                <input
                  id="sa-ip-hp"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ip-name" className="block text-xs text-[#5C5852] mb-1.5">
                    Rights Holder / Representative Name *
                  </label>
                  <input
                    id="ip-name"
                    type="text"
                    required
                    value={claimantName}
                    onChange={(e) => setClaimantName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="ip-email" className="block text-xs text-[#5C5852] mb-1.5">
                    Official Contact Email *
                  </label>
                  <input
                    id="ip-email"
                    type="email"
                    required
                    value={claimantEmail}
                    onChange={(e) => setClaimantEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ip-type" className="block text-xs text-[#5C5852] mb-1.5">
                    Issue Type *
                  </label>
                  <select
                    id="ip-type"
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as IpReportType)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  >
                    {IP_REPORT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ip-action" className="block text-xs text-[#5C5852] mb-1.5">
                    Requested Action *
                  </label>
                  <select
                    id="ip-action"
                    value={requestedAction}
                    onChange={(e) =>
                      setRequestedAction(
                        e.target.value as 'Remove Content' | 'Update Attribution' | 'Replace Image',
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                  >
                    <option value="Remove Content">Remove Content</option>
                    <option value="Replace Image">Replace Image</option>
                    <option value="Update Attribution">Update Attribution</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ip-target" className="block text-xs text-[#5C5852] mb-1.5">
                  Affected StyleAura URL or Product Name *
                </label>
                <input
                  id="ip-target"
                  type="text"
                  required
                  placeholder="https://.../products/..."
                  value={affectedUrlOrProduct}
                  onChange={(e) => setAffectedUrlOrProduct(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                />
              </div>

              <div>
                <label htmlFor="ip-details" className="block text-xs text-[#5C5852] mb-1.5">
                  Proof of Ownership &amp; Description (min 20 characters) *
                </label>
                <textarea
                  id="ip-details"
                  rows={4}
                  required
                  minLength={20}
                  value={ownershipDetails}
                  onChange={(e) => setOwnershipDetails(e.target.value)}
                  placeholder="Provide links to the original work, registration details, or brand authority..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#5C5852] cursor-pointer">
                <input
                  type="checkbox"
                  checked={goodFaithDeclaration}
                  onChange={(e) => setGoodFaithDeclaration(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#FF5532]"
                />
                <span>
                  I declare in good faith that the identified use is not authorised by the rights
                  holder or applicable law, and the information in this notice is accurate.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors disabled:opacity-50"
              >
                {submitting ? 'Submitting Notice...' : 'Submit Copyright / IP Report'}
              </button>
            </form>
          </section>
        </div>

        <LegalSidebarNav activeSlug="copyright-ip-policy" />
      </div>
    </div>
  );
}
