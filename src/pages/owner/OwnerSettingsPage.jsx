import { Lock, Unlock, SlidersHorizontal, Boxes, Users, UserCircle, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardShell from '../../layouts/DashboardShell';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';

export default function OwnerSettingsPage() {
  const { isPrimaryOwner } = useAuth();
  const {
    allowCounterProductManipulation,
    counterAccessToggling,
    toggleCounterProductManipulation,
  } = useSocket();

  return (
    <DashboardShell
      title="Settings & Controls"
      description="Manage Counter Portal permissions and shop owner controls."
    >
      {!isPrimaryOwner && <ViewOnlyBanner />}

      <div className="space-y-6">
        {/* Counter Portal Access Control */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#113819]">
              Counter Person Product &amp; Stock Access
            </h2>
            <p className="text-xs text-[#6B7280]">
              Allow or lock Manage Products and Product Stock tabs inside the Counter Portal.
            </p>
          </div>

          {isPrimaryOwner ? (
            <button
              type="button"
              disabled={counterAccessToggling}
              onClick={toggleCounterProductManipulation}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-60 shrink-0 ${
                allowCounterProductManipulation
                  ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/40 hover:bg-[#D2F5C4]'
                  : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB] hover:border-[#4CBB17]/40 hover:text-[#113819]'
              }`}
            >
              {allowCounterProductManipulation ? (
                <>
                  <Unlock className="h-4 w-4 text-[#4CBB17]" />
                  <span>{counterAccessToggling ? 'Updating...' : 'Counter Drinks: ON'}</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  <span>{counterAccessToggling ? 'Updating...' : 'Counter Drinks: OFF'}</span>
                </>
              )}
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs font-semibold text-[#6B7280]">
              {allowCounterProductManipulation ? 'Counter Drinks: ON' : 'Counter Drinks: OFF'}
            </span>
          )}
        </div>

        {/* Quick Control Shortcuts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            to="/owner/price-manipulation"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <SlidersHorizontal className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">Price &amp; Trigger Manipulation</h3>
                <p className="text-xs text-[#6B7280]">Adjust soda prices &amp; automatic rules</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>

          <Link
            to="/owner/inventory"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <Boxes className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">Product Stocks</h3>
                <p className="text-xs text-[#6B7280]">Manage 16 L soda tanks &amp; stock alerts</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>

          <Link
            to="/owner/team"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <Users className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">Helpers &amp; Access</h3>
                <p className="text-xs text-[#6B7280]">Manage partner &amp; staff invitations</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>

          <Link
            to="/owner/profile"
            className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] p-5 shadow-sm flex items-center justify-between gap-4 transition-all"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#EAFCE2] flex items-center justify-center">
                <UserCircle className="h-5 w-5 text-[#4CBB17]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#113819]">My Profile</h3>
                <p className="text-xs text-[#6B7280]">Update account name, phone &amp; password</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#4CBB17]" />
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}
