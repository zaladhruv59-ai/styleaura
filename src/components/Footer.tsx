import { Link } from 'react-router-dom';
import { useCookieConsent } from '../contexts/CookieConsentContext';
import { useStore } from '../contexts/StoreContext';
import { AMAZON_ASSOCIATE_STATEMENT } from '../utils/compliance';

export function Footer() {
  const { settings, legalSettings } = useStore();
  const { openModal } = useCookieConsent();
  const brand = settings.siteName || legalSettings.brandName || 'StyleAura';
  const contactEmail = settings.contactEmail || legalSettings.contactEmail || 'zaladhruv60@gmail.com';

  return (
    <footer className="bg-[#111111] text-[#D8D3CA] border-t border-black/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/15">
          <div className="md:col-span-5">
            <p className="font-display text-2xl font-semibold tracking-[0.14em] text-[#FAF8F5] mb-3">
              {brand}
            </p>
            <p className="text-sm text-[#B8B2A8] max-w-md leading-relaxed">
              {settings.footerText}
            </p>
            <p className="text-xs font-semibold text-[#FAF8F5] mt-4">
              {legalSettings.amazonRequiredStatement || AMAZON_ASSOCIATE_STATEMENT}
            </p>
            <p className="text-xs text-[#8E887E] mt-3 max-w-xl leading-relaxed">
              {settings.affiliateDisclosure}
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold tracking-wider text-[#FAF8F5] mb-4">
              Discovery
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/explore" className="hover:text-[#FF5532] transition-colors">
                  Editorial Lookbook
                </Link>
              </li>
              <li>
                <Link to="/products" className="hover:text-[#FF5532] transition-colors">
                  All Products
                </Link>
              </li>
              <li>
                <Link to="/categories" className="hover:text-[#FF5532] transition-colors">
                  Categories
                </Link>
              </li>
              <li>
                <Link to="/collections" className="hover:text-[#FF5532] transition-colors">
                  Collections
                </Link>
              </li>
              <li>
                <Link to="/style-finder" className="hover:text-[#FF5532] transition-colors">
                  Style Finder AI
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#FF5532] transition-colors">
                  About Us
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-semibold tracking-wider text-[#FAF8F5]">
                Legal Centre
              </h3>
              <Link
                to="/legal"
                className="text-xs text-[#FF5532] hover:underline font-medium"
              >
                All Policies →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm">
              <Link to="/affiliate-disclosure" className="hover:text-[#FF5532] transition-colors">
                Affiliate Disclosure
              </Link>
              <Link to="/disclaimer" className="hover:text-[#FF5532] transition-colors">
                Product Disclaimer
              </Link>
              <Link to="/privacy-policy" className="hover:text-[#FF5532] transition-colors">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-[#FF5532] transition-colors">
                Terms &amp; Conditions
              </Link>
              <Link to="/cookie-policy" className="hover:text-[#FF5532] transition-colors">
                Cookie Policy
              </Link>
              <Link to="/contact" className="hover:text-[#FF5532] transition-colors">
                Contact Us
              </Link>
              <Link to="/grievance-policy" className="hover:text-[#FF5532] transition-colors">
                Grievance &amp; Complaints
              </Link>
              <Link to="/copyright-policy" className="hover:text-[#FF5532] transition-colors">
                Copyright &amp; IP Policy
              </Link>
              <Link
                to="/purchases-shipping-returns"
                className="hover:text-[#FF5532] transition-colors sm:col-span-2"
              >
                Purchases, Shipping, Returns &amp; Refunds Info
              </Link>
            </div>
            <div className="mt-4 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={openModal}
                className="text-xs text-[#FAF8F5] underline hover:text-[#FF5532] transition-colors"
              >
                Cookie Preferences
              </button>
            </div>
          </div>
        </div>

        <div className="pt-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8E887E]">
          <p>
            © {new Date().getFullYear()} {brand}. Independent affiliate product discovery — purchases are completed on partner retailers.
          </p>
          <p>{contactEmail}</p>
        </div>
      </div>
    </footer>
  );
}
