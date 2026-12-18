import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import { useStore } from '../../contexts/StoreContext';
import { AMAZON_ASSOCIATE_STATEMENT } from '../../utils/compliance';

interface DisclosureStripProps {
  compact?: boolean;
  dark?: boolean;
}

export function DisclosureStrip({ compact = false, dark = false }: DisclosureStripProps) {
  const { legalSettings } = useStore();
  const amazonText = legalSettings.amazonRequiredStatement || AMAZON_ASSOCIATE_STATEMENT;

  return (
    <div
      role="note"
      aria-label="Affiliate disclosure"
      className={`rounded-xl border px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
        dark
          ? 'bg-[#1A1A1A] border-white/15 text-[#D8D3CA]'
          : 'bg-[#F3F0EA] border-black/10 text-[#3B3834]'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5">
        <Info className="w-4 h-4 text-[#FF5532] shrink-0 mt-0.5 sm:mt-0" />
        <p className="leading-relaxed">
          <strong className={dark ? 'text-white' : 'text-[#111111]'}>{amazonText}</strong>
          {!compact && (
            <>
              {' '}
              StyleAura is an affiliate product-discovery website and may earn a commission on
              qualifying links at no extra cost to you. Verify final prices &amp; stock on the
              retailer’s site.
            </>
          )}
        </p>
      </div>
      <div className="flex items-center gap-3 shrink-0 text-[11px] font-medium pl-6 sm:pl-0">
        <Link
          to="/affiliate-disclosure"
          className={`underline whitespace-nowrap ${
            dark ? 'text-white hover:text-[#FF5532]' : 'text-[#111111] hover:text-[#FF5532]'
          }`}
        >
          Affiliate Disclosure
        </Link>
        <Link
          to="/disclaimer"
          className={`underline whitespace-nowrap ${
            dark ? 'text-[#B8B2A8] hover:text-white' : 'text-[#5C5852] hover:text-[#111111]'
          }`}
        >
          Disclaimer
        </Link>
      </div>
    </div>
  );
}
