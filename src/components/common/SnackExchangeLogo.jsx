export default function SnackExchangeLogo({ showTagline = false, badge = 'Shop Owner' }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="10" fill="#F3EEFF" />
        <path
          d="M21 7.5L18.5 13"
          stroke="#6D3FE0"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M11 13H25L23.2 27.5C23.08 28.35 22.35 29 21.5 29H14.5C13.65 29 12.92 28.35 12.8 27.5L11 13Z"
          fill="#6D3FE0"
        />
        <rect x="9.5" y="11" width="17" height="2.5" rx="1.25" fill="#5B2BD6" />
        <path
          d="M13.5 23.5L16.5 20.5L18.8 22.2L22.5 18"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M20 18H22.5V20.5"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <div className="flex items-baseline gap-1 text-base font-extrabold tracking-tight">
            <span className="text-[#1E1B4B]">Snack</span>
            <span className="text-[#6D3FE0]">Exchange</span>
          </div>
          {badge && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#F3EEFF] text-[#6D3FE0] border border-[#6D3FE0]/20">
              {badge}
            </span>
          )}
        </div>
        {showTagline && (
          <p className="text-[11px] font-semibold text-[#6B7280] mt-0.5">
            Easy Drink Prices, Juice Stock &amp; Counter Orders
          </p>
        )}
      </div>
    </div>
  );
}
