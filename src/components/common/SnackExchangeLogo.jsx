export default function SnackExchangeLogo({ showTagline = false, badge = 'Shop Owner' }) {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/images/snack-exchange-logo.jpg"
        alt="Snack Exchange"
        className="h-9 w-9 rounded-xl object-cover shrink-0 shadow-sm"
      />

      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <div className="flex items-baseline gap-1 text-base font-extrabold tracking-tight">
            <span className="text-[#0F172A]">Snack</span>
            <span className="text-[#047857]">Exchange POS</span>
          </div>
          {badge && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#ECFDF5] text-[#047857] border border-[#047857]/20">
              {badge}
            </span>
          )}
        </div>
        {showTagline && (
          <p className="text-[11px] font-semibold text-[#475569] mt-0.5">
            Easy Drink Prices, Live Market &amp; Soda Stock
          </p>
        )}
      </div>
    </div>
  );
}
