export function ProductCardSkeleton() {
  return (
    <div
      className="rounded-xl bg-white border border-black/10 overflow-hidden animate-pulse"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] bg-[#EDE9E0]" />
      <div className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="h-3 w-20 rounded bg-[#E6E2D8]" />
          <div className="h-3 w-16 rounded bg-[#E6E2D8]" />
        </div>
        <div className="h-5 w-4/5 rounded bg-[#E6E2D8]" />
        <div className="h-4 w-3/5 rounded bg-[#EDE9E0]" />
        <div className="pt-2 flex items-center justify-between">
          <div className="h-6 w-24 rounded bg-[#E6E2D8]" />
          <div className="h-8 w-24 rounded-lg bg-[#EDE9E0]" />
        </div>
      </div>
    </div>
  );
}

export function HeroStageSkeleton() {
  return (
    <div
      className="rounded-2xl bg-[#EDE9E0] border border-black/10 aspect-[4/3] animate-pulse flex items-end p-6"
      aria-hidden="true"
    >
      <div className="space-y-2 w-1/2">
        <div className="h-3 w-24 rounded bg-black/10" />
        <div className="h-5 w-44 rounded bg-black/15" />
      </div>
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 animate-pulse" aria-hidden="true">
      <div className="h-3 w-48 rounded bg-[#E6E2D8] mb-8" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 aspect-[4/3] rounded-2xl bg-[#EDE9E0]" />
        <div className="lg:col-span-5 space-y-4">
          <div className="h-3 w-32 rounded bg-[#E6E2D8]" />
          <div className="h-9 w-4/5 rounded bg-[#E6E2D8]" />
          <div className="h-20 w-full rounded bg-[#EDE9E0]" />
          <div className="h-12 w-full rounded-lg bg-[#E6E2D8]" />
        </div>
      </div>
    </div>
  );
}
