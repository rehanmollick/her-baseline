/** The shape of a care-team page while its data arrives: no words, just where things will be. */
export function PageSkeleton() {
  return (
    <main className="mx-auto max-w-[1200px] animate-pulse px-4 pb-16 pt-8 sm:px-8" data-testid="page-skeleton" aria-busy="true">
      <div className="h-3 w-24 rounded-full bg-[#5d2d4c]/[0.06]" />
      <div className="mt-4 h-10 w-56 rounded-full bg-[#5d2d4c]/[0.07]" />
      <div className="mt-3 h-4 w-80 max-w-full rounded-full bg-[#5d2d4c]/[0.05]" />
      <div className="mt-8 h-6 w-[640px] max-w-full rounded-full bg-[#5d2d4c]/[0.06]" />
      <div className="mt-8 h-[300px] rounded-[28px] bg-[#1b1c20]/10" />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[120px] rounded-[22px] bg-[#5d2d4c]/[0.05]" />
        ))}
      </div>
    </main>
  );
}
