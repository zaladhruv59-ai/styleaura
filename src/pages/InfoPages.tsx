import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../contexts/StoreContext';
import { AMAZON_ASSOCIATE_STATEMENT } from '../utils/compliance';

export function AboutPage() {
  const { settings } = useStore();
  const brand = settings.siteName || 'StyleAura';
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-6 text-[#111111]">
      <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
        About {brand}
      </h1>
      <p className="text-base text-[#3B3834] leading-relaxed">
        {brand} is an affiliate product-discovery website designed to curate fashion, lifestyle,
        beauty, accessories, home essentials, and electronics across third-party retailers before
        connecting you directly to the merchant’s website to complete your purchase.
      </p>
      <p className="text-sm text-[#5C5852] leading-relaxed">
        {brand} does not own, manufacture, pack, ship, or fulfil listed items. {AMAZON_ASSOCIATE_STATEMENT}
      </p>
      <div className="pt-2 flex flex-wrap gap-3 text-xs">
        <Link
          to="/legal"
          className="px-4 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-white font-semibold transition-colors"
        >
          Visit Legal Centre
        </Link>
        <Link
          to="/affiliate-disclosure"
          className="px-4 py-2.5 rounded-lg bg-[#F3F0EA] border border-black/10 font-medium text-[#111111]"
        >
          Affiliate Disclosure
        </Link>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { settings } = useStore();
  const [sent, setSent] = useState(false);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-[#111111]">
      <h1 className="font-display text-3xl font-semibold text-[#111111] mb-2">
        Contact Us
      </h1>
      <p className="text-sm text-[#5C5852] mb-8">
        Reach our editorial and partnership team at{' '}
        <span className="text-[#FF5532] font-medium">{settings.contactEmail}</span>.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSent(true);
        }}
        className="rounded-xl bg-white border border-black/10 p-6 sm:p-8 space-y-4"
      >
        <div>
          <label htmlFor="contact-name" className="block text-xs text-[#5C5852] mb-1.5">
            Your Name
          </label>
          <input
            id="contact-name"
            type="text"
            required
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="block text-xs text-[#5C5852] mb-1.5">
            Email Address
          </label>
          <input
            id="contact-email"
            type="email"
            required
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
          />
        </div>
        <div>
          <label htmlFor="contact-msg" className="block text-xs text-[#5C5852] mb-1.5">
            Message
          </label>
          <textarea
            id="contact-msg"
            rows={4}
            required
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-black/15 text-sm text-[#111111]"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#111111] hover:bg-[#FF5532] text-xs font-semibold text-white transition-colors"
        >
          Send Inquiry
        </button>
        {sent && (
          <p className="text-xs text-emerald-700">
            Thank you. Your inquiry has been noted for our team.
          </p>
        )}
      </form>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-5 text-[#111111]">
      <h1 className="font-display text-3xl font-semibold text-[#111111]">
        Privacy Policy
      </h1>
      <p className="text-sm text-[#3B3834] leading-relaxed">
        We collect only the authentication details needed to maintain your account, synced wishlist, shopping shortlist, and reviews. Account profiles are isolated behind strict access controls and are never sold to third parties.
      </p>
      <p className="text-sm text-[#5C5852] leading-relaxed">
        When you click an outbound affiliate link to Meesho, Amazon, or Flipkart, we record an anonymized click timestamp and product identifier for catalog analytics, after which the destination merchant’s privacy policy governs your browsing and checkout.
      </p>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-5 text-[#111111]">
      <h1 className="font-display text-3xl font-semibold text-[#111111]">
        Terms of Service
      </h1>
      <p className="text-sm text-[#3B3834] leading-relaxed">
        StyleAura operates strictly as an editorial product discovery and affiliate curation platform. All orders, shipping, returns, warranties, and customer payments are processed solely by Meesho, Amazon, or Flipkart on their respective platforms.
      </p>
      <p className="text-sm text-[#5C5852] leading-relaxed">
        Product prices, discounts, offers, availability, images, descriptions, delivery details, and seller information may change. Please verify the latest information on the retailer’s website before purchasing.
      </p>
    </div>
  );
}

export function AffiliateDisclosurePage() {
  const { settings } = useStore();
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-5 text-[#111111]">
      <h1 className="font-display text-3xl font-semibold text-[#111111]">
        Affiliate Disclosure
      </h1>
      <p className="text-base text-[#3B3834] leading-relaxed">
        {settings.affiliateDisclosure}
      </p>
      <p className="text-sm text-[#5C5852] leading-relaxed">
        Clicking a "Buy Now" link records an outbound click event for internal catalog performance analytics and redirects you directly to the official Meesho, Amazon, or Flipkart product page. A click does not constitute a purchase or order confirmation.
      </p>
    </div>
  );
}
