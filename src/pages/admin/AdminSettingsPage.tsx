import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useStore } from '../../contexts/StoreContext';
import {
  fetchWebsiteSettings,
  saveWebsiteSettings,
} from '../../services/firestoreService';
import type { WebsiteSettings } from '../../types';
import { AdminLayout } from './AdminLayout';

export function AdminSettingsPage() {
  const { refreshCatalog } = useStore();
  const [form, setForm] = useState<WebsiteSettings>({
    siteName: 'StyleAura',
    tagline: '',
    heroTitle: '',
    heroSubtitle: '',
    contactEmail: '',
    seoTitle: '',
    seoDescription: '',
    footerText: '',
    affiliateDisclosure: '',
  });
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    void (async () => {
      const current = await fetchWebsiteSettings();
      setForm(current);
    })();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      await saveWebsiteSettings(form);
      await refreshCatalog();
      setStatusMsg('Website settings saved and applied to live storefront.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            Website Settings
          </h1>
          <p className="text-sm text-[#5C5852] mt-1">
            Update brand copy, hero headlines, SEO metadata, footer text, and affiliate disclosure without editing code.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-white border border-black/10 p-6 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-name" className="block text-xs font-medium text-[#5C5852] mb-1.5">
                Site Name *
              </label>
              <input
                id="set-name"
                type="text"
                required
                value={form.siteName}
                onChange={(e) => setForm({ ...form, siteName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>
            <div>
              <label htmlFor="set-email" className="block text-xs font-medium text-[#5C5852] mb-1.5">
                Contact Email
              </label>
              <input
                id="set-email"
                type="email"
                value={form.contactEmail || ''}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-tagline" className="block text-xs font-medium text-[#5C5852] mb-1.5">
              Tagline
            </label>
            <input
              id="set-tagline"
              type="text"
              value={form.tagline || ''}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div>
            <label htmlFor="set-hero-title" className="block text-xs font-medium text-[#5C5852] mb-1.5">
              Editorial Hero Title *
            </label>
            <input
              id="set-hero-title"
              type="text"
              required
              value={form.heroTitle}
              onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div>
            <label htmlFor="set-hero-sub" className="block text-xs font-medium text-[#5C5852] mb-1.5">
              Editorial Hero Subtitle
            </label>
            <textarea
              id="set-hero-sub"
              rows={2}
              value={form.heroSubtitle || ''}
              onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-seo-title" className="block text-xs font-medium text-[#5C5852] mb-1.5">
                SEO Document Title
              </label>
              <input
                id="set-seo-title"
                type="text"
                value={form.seoTitle || ''}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>
            <div>
              <label htmlFor="set-seo-desc" className="block text-xs font-medium text-[#5C5852] mb-1.5">
                SEO Meta Description
              </label>
              <input
                id="set-seo-desc"
                type="text"
                value={form.seoDescription || ''}
                onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="set-footer" className="block text-xs font-medium text-[#5C5852] mb-1.5">
              Footer Summary
            </label>
            <textarea
              id="set-footer"
              rows={2}
              value={form.footerText || ''}
              onChange={(e) => setForm({ ...form, footerText: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div>
            <label htmlFor="set-disc" className="block text-xs font-medium text-[#5C5852] mb-1.5">
              Affiliate Disclosure *
            </label>
            <textarea
              id="set-disc"
              rows={3}
              required
              value={form.affiliateDisclosure}
              onChange={(e) =>
                setForm({ ...form, affiliateDisclosure: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111] focus:outline-none focus:border-[#FF5532]"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            {statusMsg ? (
              <p className="text-xs font-medium text-emerald-700">{statusMsg}</p>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5532] hover:bg-[#E24322] text-xs font-semibold text-white whitespace-nowrap transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
