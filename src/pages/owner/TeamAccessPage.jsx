import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  Mail,
  Send,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import RefreshButton from '../../components/common/RefreshButton';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  assignPrimaryOwner,
  deleteOwnerInvite,
  deletePartnerOwner,
  getOwnerTeam,
  resendOwnerInvite,
  revokeOwnerInvite,
  sendOwnerInvite,
} from '../../services/team.service';
import { formatDateTime } from '../../utils/format';

const INVITE_BADGE = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  revoked: 'bg-red-50 text-[#EF4444] border-red-200',
};

const buildGmailComposeUrl = (toEmail, inviteLink, inviterName) => {
  const loginUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
  const subject = encodeURIComponent('Invitation to Join Snack Exchange Shop Owner Portal');
  const body = encodeURIComponent(
    `Hi,\n\n${inviterName || 'The Primary Owner'} has invited you to join the Snack Exchange Shop Owner Portal.\n\nAccept your invitation using this link:\n${inviteLink}\n\nAfter accepting the invitation, you can sign in at ${loginUrl} using your Gmail.`
  );
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toEmail)}&su=${subject}&body=${body}`;
};

export default function TeamAccessPage() {
  const { user, isPrimaryOwner, refreshUser } = useAuth();
  const { socket } = useSocket();
  const [owners, setOwners] = useState([]);
  const [invites, setInvites] = useState([]);
  const [primaryOwnerEmail, setPrimaryOwnerEmail] = useState('');
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [smtpSender, setSmtpSender] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();
  const [latestInviteLink, setLatestInviteLink] = useState(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const notify = (msg) => {
    toast.success(msg);
  };

  const loadTeam = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    try {
      const res = await getOwnerTeam();
      setOwners(res.data.owners || []);
      setInvites(res.data.invites || []);
      setPrimaryOwnerEmail(res.data.primaryOwnerEmail || '');
      setSmtpConfigured(Boolean(res.data.smtpConfigured));
      setSmtpSender(res.data.smtpSender || '');
    } catch (err) {
      if (!silent || showRefreshing) {
        toast.error(err.message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const pollTeam = useCallback(() => {
    loadTeam({ silent: true });
    refreshUser();
  }, [loadTeam, refreshUser]);
  useFallbackPoll(pollTeam, 5000, { pollWhilePaused: true });

  useEffect(() => {
    if (!socket) return undefined;
    const handleTeamUpdated = () => {
      loadTeam({ silent: true });
    };
    socket.on('ownerTeamUpdated', handleTeamUpdated);
    return () => {
      socket.off('ownerTeamUpdated', handleTeamUpdated);
    };
  }, [socket, loadTeam]);

  const handleCopy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(''), 2000);
    } catch {
      toast.error('Could not copy to clipboard.');
    }
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    setLatestInviteLink(null);
    setSending(true);
    try {
      const res = await sendOwnerInvite({
        email: inviteEmail.trim(),
        name: inviteName.trim(),
      });
      if (res.data.emailSent) {
        notify(res.message);
      } else {
        toast.warning(
          'Invite created! Automatic email is not turned on right now — click "Copy Invite Link" or "Open in Gmail" below to share it.'
        );
      }
      setLatestInviteLink({
        email: res.data.invite.email,
        link: res.data.inviteLink,
        emailSent: res.data.emailSent,
        emailNotice: res.data.emailNotice,
      });
      setInviteEmail('');
      setInviteName('');
      await loadTeam({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleAssignPrimary = async (targetOwner) => {
    setBusyId(targetOwner._id);
    try {
      const res = await assignPrimaryOwner(targetOwner._id);
      setOwners(res.data.owners || []);
      setInvites(res.data.invites || []);
      await refreshUser();
      notify(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleResend = async (invite) => {
    setBusyId(invite._id);
    try {
      const res = await resendOwnerInvite(invite._id);
      if (res.data.emailSent) {
        notify(res.message);
      } else {
        toast.warning(res.data.emailNotice || res.message);
      }
      await loadTeam({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleRevoke = async (invite) => {
    setBusyId(invite._id);
    try {
      const res = await revokeOwnerInvite(invite._id);
      notify(res.message);
      await loadTeam({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (invite) => {
    setBusyId(invite._id);
    try {
      const res = await deleteOwnerInvite(invite._id);
      notify(res.message);
      await loadTeam({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleConfirmDeletePartner = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget._id);
    try {
      const res = await deletePartnerOwner(deleteTarget._id);
      setOwners(res.data.owners || []);
      setInvites(res.data.invites || []);
      setDeleteTarget(null);
      notify(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardShell
      title="Helpers & Access"
      description="Invite another person by Gmail to see your shop, or hand over Main Owner control."
      actions={
        <RefreshButton
          refreshing={refreshing}
          onClick={async () => {
            await Promise.all([
              loadTeam({ silent: true, showRefreshing: true }),
              refreshUser(),
            ]);
          }}
          label="Refresh List"
          activeLabel="Refreshing..."
        />
      }
    >
      {!isPrimaryOwner && (
        <div className="mb-5 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
          <Eye className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-950">View-Only Access</p>
            <p className="text-xs text-amber-800 mt-0.5">
              You can check shop numbers, soda stock, prices, and orders. Only the{' '}
              <strong>Main Owner</strong> can invite helpers, switch Main Owner control, or change
              drinks, prices, and stock.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Invite Helper Card */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <UserPlus className="h-4 w-4 text-[#047857]" />
            <h2 className="text-base font-bold text-[#0F172A]">Invite Partner via Gmail</h2>
          </div>

          {isPrimaryOwner ? (
            <p className="text-xs text-[#475569] leading-relaxed">
              You have <strong className="text-[#0F172A]">Main Owner (Full Access)</strong>. Send a
              Gmail invite to add another Shop Owner. Any 3 Shop Owners can hold Main Owner access,
              while additional members are View-Only.
            </p>
          ) : (
            <p className="text-xs text-[#475569] leading-relaxed">
              Your account (<strong className="font-mono text-[#0F172A]">{user?.email}</strong>)
              currently has <strong className="text-[#0F172A]">View-Only</strong> access. Only a{' '}
              <strong className="text-[#0F172A]">Main Owner</strong> can send Gmail invitations or
              manage Shop Owner access.
            </p>
          )}

          <div
            className={`rounded-xl border px-3.5 py-2.5 text-[11px] ${smtpConfigured
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
          >
            {smtpConfigured ? (
              <span>
                <strong>Auto Email Ready:</strong> Invites are emailed from{' '}
                <span className="font-mono font-bold">{smtpSender}</span>.
              </span>
            ) : (
              <span>
                <strong>Send Link Yourself:</strong> After clicking Invite, copy the link or click{' '}
                <strong>Open in Gmail</strong> to share it.
              </span>
            )}
          </div>

          <form onSubmit={handleSendInvite} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Invitee Gmail Address
              </label>
              <div className="relative flex items-center">
                <Mail className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  required
                  disabled={!isPrimaryOwner}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="newowner@gmail.com"
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-10 pr-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#047857] focus:bg-white disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Name (Optional)
              </label>
              <input
                type="text"
                disabled={!isPrimaryOwner}
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Co-owner name"
                className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#047857] focus:bg-white disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={!isPrimaryOwner || sending}
              className="w-full h-10 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? 'Sending Invite...' : 'Send Gmail Invitation'}</span>
            </button>
          </form>

          {latestInviteLink && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#047857]/25 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-[#0F172A]">
                Invite Ready for {latestInviteLink.email}
              </p>
              {latestInviteLink.emailNotice && (
                <p className="text-[11px] text-[#047857]">{latestInviteLink.emailNotice}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('latest', latestInviteLink.link)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A] cursor-pointer"
                >
                  {copiedId === 'latest' ? (
                    <Check className="h-3.5 w-3.5 text-[#047857]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#047857]" />
                  )}
                  <span>{copiedId === 'latest' ? 'Copied Link' : 'Copy Invite Link'}</span>
                </button>

                <a
                  href={buildGmailComposeUrl(
                    latestInviteLink.email,
                    latestInviteLink.link,
                    user?.name
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-bold"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Open in Gmail</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Authorized Shop Owners & Main Owner Switch */}
        <div className="xl:col-span-2 space-y-6">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-[#047857]" />
                <h2 className="text-base font-bold text-[#0F172A]">
                  Shop Owners ({owners.length})
                </h2>
              </div>
              <span className="text-[11px] text-[#475569]">
                Any 3 Shop Owners can be Main Owner (Full Access) • Others are View-Only
              </span>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-[#475569]">Loading team...</div>
            ) : owners.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#475569]">
                No authorized owners found.
              </div>
            ) : (
              <div className="space-y-3">
                {owners.map((owner) => {
                  const isSelf = owner._id === user?._id;
                  const ownerIsPrimary = Boolean(owner.isPrimaryOwner);

                  return (
                    <div
                      key={owner._id}
                      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${ownerIsPrimary
                          ? 'bg-[#ECFDF5]/60 border-[#047857]/35'
                          : 'bg-[#FAFAFC] border-[#E2E8F0]'
                        }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[#0F172A]">
                            {owner.name}
                          </span>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-[10px] font-bold text-[#475569]">
                              You
                            </span>
                          )}
                          {ownerIsPrimary ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#047857] text-white">
                              <Crown className="h-3 w-3" />
                              Main Owner (Full Access)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <Eye className="h-3 w-3" />
                              View Only
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-[#475569]">{owner.email}</p>
                      </div>

                      {isPrimaryOwner && !isSelf && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === owner._id}
                            onClick={() => handleAssignPrimary(owner)}
                            className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50 ${
                              ownerIsPrimary
                                ? 'bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800'
                                : 'bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 text-white'
                            }`}
                          >
                            {ownerIsPrimary ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <Crown className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {busyId === owner._id
                                ? 'Updating...'
                                : ownerIsPrimary
                                  ? 'Set View-Only'
                                  : 'Make Main Owner'}
                            </span>
                          </button>

                          {owner.email?.toLowerCase() !== primaryOwnerEmail?.toLowerCase() && (
                            <button
                              type="button"
                              disabled={busyId === owner._id}
                              onClick={() => setDeleteTarget(owner)}
                              title="Remove partner access (requires a new Gmail invite to sign in again)"
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-[#EF4444] text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sent Invites List */}
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-3">
              Sent Invites ({invites.length})
            </h2>

            {invites.length === 0 ? (
              <p className="text-xs text-[#475569] py-4 text-center">No invites sent yet.</p>
            ) : (
              <div className="space-y-2.5">
                {invites.map((inv) => (
                  <div
                    key={inv._id}
                    className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#0F172A] truncate">
                          {inv.email}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${INVITE_BADGE[inv.status] || 'bg-gray-100 text-[#475569]'
                            }`}
                        >
                          {inv.status}
                        </span>
                        {inv.status === 'pending' && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${inv.emailSent
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-red-50 text-[#EF4444] border-red-200'
                              }`}
                          >
                            {inv.emailSent ? 'Email Sent' : 'Not Emailed Yet'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#475569]">
                        {inv.name ? `${inv.name} • ` : ''}
                        Sent {formatDateTime(inv.createdAt)}
                        {inv.acceptedAt ? ` • Accepted ${formatDateTime(inv.acceptedAt)}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {inv.status === 'pending' && (
                        <>
                          {isPrimaryOwner && (
                            <button
                              type="button"
                              disabled={busyId === inv._id}
                              onClick={() => handleResend(inv)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#047857] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Send className="h-3 w-3" />
                              <span>{busyId === inv._id ? 'Sending...' : 'Send Email Again'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopy(inv._id, inv.inviteLink)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#047857] text-xs font-semibold text-[#0F172A] cursor-pointer"
                          >
                            {copiedId === inv._id ? (
                              <Check className="h-3.5 w-3.5 text-[#047857]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 text-[#047857]" />
                            )}
                            <span>{copiedId === inv._id ? 'Copied' : 'Copy Link'}</span>
                          </button>

                          <a
                            href={buildGmailComposeUrl(inv.email, inv.inviteLink, user?.name)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] text-[#047857] text-xs font-bold"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span>Gmail</span>
                          </a>

                          {isPrimaryOwner && (
                            <button
                              type="button"
                              disabled={busyId === inv._id}
                              onClick={() => handleRevoke(inv)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-50 text-amber-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Cancel Invite</span>
                            </button>
                          )}
                        </>
                      )}

                      {isPrimaryOwner && (
                        <button
                          type="button"
                          disabled={busyId === inv._id}
                          onClick={() => handleDelete(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-[#EF4444] text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Partner Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-50 border border-red-200 text-[#EF4444] flex items-center justify-center shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Delete Partner Access?
                </h3>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  Removing <strong>{deleteTarget.name}</strong> (
                  <span className="font-mono text-[#0F172A]">{deleteTarget.email}</span>) will
                  permanently delete their Shop Owner access and revoke their old invitation so
                  they cannot sign in again unless you send a new Gmail invitation.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={busyId === deleteTarget._id}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget._id}
                onClick={handleConfirmDeletePartner}
                className="px-4 py-2 rounded-xl bg-[#EF4444] hover:bg-red-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busyId === deleteTarget._id ? 'Deleting...' : 'Delete Partner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
