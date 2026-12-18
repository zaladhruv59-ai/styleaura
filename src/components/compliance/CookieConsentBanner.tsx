import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useCookieConsent } from '../../contexts/CookieConsentContext';

export function CookieConsentBanner() {
  const {
    preferences,
    hasDecided,
    modalOpen,
    openModal,
    closeModal,
    acceptAll,
    rejectOptional,
    saveCustomPreferences,
  } = useCookieConsent();

  const [analyticsDraft, setAnalyticsDraft] = useState(preferences.analytics);
  const [telemetryDraft, setTelemetryDraft] = useState(preferences.affiliateTelemetry);

  useEffect(() => {
    setAnalyticsDraft(preferences.analytics);
    setTelemetryDraft(preferences.affiliateTelemetry);
  }, [preferences, modalOpen]);

  return (
    <>
      {!hasDecided && !modalOpen && (
        <aside
          aria-label="Cookie and storage consent"
          className="fixed bottom-4 left-4 right-4 z-50 max-w-4xl mx-auto rounded-2xl bg-[#FAF8F5]/95 backdrop-blur-md border border-black/15 shadow-[0_18px_45px_rgba(17,17,17,0.12)] p-4 sm:p-5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2">
                <Cookie className="w-4 h-4 text-[#FF5532] shrink-0" />
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
                  Cookie &amp; Storage Notice
                </p>
              </div>
              <p className="text-xs text-[#5C5852] leading-relaxed">
                StyleAura uses essential browser storage to keep sign-in sessions, your shortlist, and
                your preferences working. Optional product-click telemetry only runs if you allow it.{' '}
                <Link to="/cookie-policy" className="underline text-[#111111] hover:text-[#FF5532]">
                  Read Cookie Policy
                </Link>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openModal}
                className="px-3.5 py-2 rounded-lg bg-[#F3F0EA] hover:bg-black/5 border border-black/10 text-xs font-medium text-[#111111] transition-colors inline-flex items-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Preferences
              </button>
              <button
                type="button"
                onClick={rejectOptional}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#F3F0EA] border border-black/15 text-xs font-semibold text-[#111111] transition-colors"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={acceptAll}
                className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-preferences-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#FAF8F5] border border-black/15 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-black/10 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FF5532]" />
                <h2
                  id="cookie-preferences-heading"
                  className="font-display text-lg font-semibold text-[#111111]"
                >
                  Cookie &amp; Storage Preferences
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close Cookie Preferences"
                className="p-1.5 rounded-lg text-[#5C5852] hover:text-[#111111] hover:bg-[#F3F0EA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-xl bg-white border border-black/10 p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="font-semibold text-[#111111]">Essential Session &amp; List Storage</p>
                  <p className="text-[#5C5852] mt-1 leading-relaxed">
                    Always active for Firebase sign-in sessions, local wishlist/shortlist, comparison
                    selections, form rate-limits, and remembering this choice.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-[#F3F0EA] text-[10px] font-mono uppercase tracking-wider text-[#111111] shrink-0">
                  Always On
                </span>
              </div>

              <label className="rounded-xl bg-white border border-black/10 p-4 flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-semibold text-[#111111]">Optional Product Interest Analytics</p>
                  <p className="text-[#5C5852] mt-1 leading-relaxed">
                    Helps StyleAura understand which categories and products visitors inspect so we can
                    keep curated listings accurate.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsDraft}
                  onChange={(e) => setAnalyticsDraft(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#FF5532]"
                />
              </label>

              <label className="rounded-xl bg-white border border-black/10 p-4 flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <p className="font-semibold text-[#111111]">Outbound Affiliate Link Telemetry</p>
                  <p className="text-[#5C5852] mt-1 leading-relaxed">
                    Records when an outbound retailer button is clicked so broken merchant links can be
                    detected and fixed.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={telemetryDraft}
                  onChange={(e) => setTelemetryDraft(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#FF5532]"
                />
              </label>

              <p className="text-[11px] text-[#7A756E] leading-relaxed">
                See our{' '}
                <Link
                  to="/cookie-policy"
                  onClick={closeModal}
                  className="underline text-[#111111] hover:text-[#FF5532]"
                >
                  Cookie Policy
                </Link>{' '}
                and{' '}
                <Link
                  to="/privacy-policy"
                  onClick={closeModal}
                  className="underline text-[#111111] hover:text-[#FF5532]"
                >
                  Privacy Policy
                </Link>{' '}
                for full details.
              </p>
            </div>

            <div className="px-6 py-4 border-t border-black/10 bg-white flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={rejectOptional}
                className="px-4 py-2 rounded-lg bg-[#F3F0EA] hover:bg-black/5 border border-black/10 text-xs font-medium text-[#111111]"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() =>
                  saveCustomPreferences({
                    analytics: analyticsDraft,
                    affiliateTelemetry: telemetryDraft,
                  })
                }
                className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
