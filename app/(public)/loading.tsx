export default function PublicLoading() {
  return (
    <div className="min-h-[75vh] w-full bg-[#FAF7F2]">
      <div className="bg-[#F5F0E8] border-b border-[#E8E0D0] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-center gap-4">
          <div className="w-8 h-8 rounded-full border-2 border-[#B8960C]/25 border-t-[#B8960C] animate-spin" />
          <div className="h-3 w-40 rounded bg-[#E8E0D0] animate-pulse" />
          <div className="h-10 w-72 max-w-full rounded-lg bg-[#E8E0D0] animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded bg-[#EDE8DF] animate-pulse" />
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="bg-white rounded-xl border border-[#EDE8DF] overflow-hidden shadow-sm"
            >
              <div className="h-56 bg-[#EDE8DF] animate-pulse" />
              <div className="p-6 space-y-3">
                <div className="h-3 w-24 rounded bg-[#EDE8DF] animate-pulse" />
                <div className="h-6 w-full rounded bg-[#E8E0D0] animate-pulse" />
                <div className="h-6 w-3/4 rounded bg-[#EDE8DF] animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
