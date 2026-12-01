import { Eye } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function ViewOnlyBanner({
  message = 'Normal Owner (View-Only): You can inspect all dashboards and reports, while only the Primary Owner can add, remove, or modify products, prices, price breaks, and stock.',
}) {
  return (
    <div className="mb-5 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="h-8 w-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
          <Eye className="h-4 w-4" />
        </div>
        <p className="text-xs text-amber-900 leading-relaxed font-medium">{message}</p>
      </div>
      <Link
        to="/owner/team"
        className="shrink-0 inline-flex items-center px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-bold text-amber-900 hover:bg-amber-100 transition-colors"
      >
        View Team &amp; Primary Owner
      </Link>
    </div>
  );
}
