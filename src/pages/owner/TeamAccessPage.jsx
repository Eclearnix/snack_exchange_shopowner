import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Eye,
  Mail,
  Send,
  ShieldAlert,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import RefreshButton from '../../components/common/RefreshButton';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import {
  assignPrimaryOwner,
  deleteOwnerInvite,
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
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [latestInviteLink, setLatestInviteLink] = useState(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const notify = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 6500);
  };

  const loadTeam = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    setError('');
    try {
      const res = await getOwnerTeam();
      setOwners(res.data.owners || []);
      setInvites(res.data.invites || []);
      setPrimaryOwnerEmail(res.data.primaryOwnerEmail || '');
      setSmtpConfigured(Boolean(res.data.smtpConfigured));
      setSmtpSender(res.data.smtpSender || '');
    } catch (err) {
      if (!silent || showRefreshing) {
        setError(err.message);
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
  useFallbackPoll(pollTeam, 15000);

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
      setError('Could not copy to clipboard.');
    }
  };

  const handleSendInvite = async (e) => {
    e.preventDefault();
    setError('');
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
        setError(
          res.data.emailNotice ||
            'Invitation created, but SMTP email was not delivered. Configure GMAIL_USER and GMAIL_APP_PASSWORD in server/.env.'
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
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleAssignPrimary = async (targetOwner) => {
    setBusyId(targetOwner._id);
    setError('');
    try {
      const res = await assignPrimaryOwner(targetOwner._id);
      setOwners(res.data.owners || []);
      setInvites(res.data.invites || []);
      await refreshUser();
      notify(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleResend = async (invite) => {
    setBusyId(invite._id);
    setError('');
    try {
      const res = await resendOwnerInvite(invite._id);
      if (res.data.emailSent) {
        notify(res.message);
      } else {
        setError(res.data.emailNotice || res.message);
      }
      await loadTeam({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleRevoke = async (invite) => {
    setBusyId(invite._id);
    setError('');
    try {
      const res = await revokeOwnerInvite(invite._id);
      notify(res.message);
      await loadTeam({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (invite) => {
    setBusyId(invite._id);
    setError('');
    try {
      const res = await deleteOwnerInvite(invite._id);
      notify(res.message);
      await loadTeam({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardShell
      title="Shop Owner Team & Gmail Invites"
      description="Invite new Shop Owners via Gmail, manage accepted access, and toggle Primary Owner control."
      actions={
        <RefreshButton
          refreshing={refreshing}
          onClick={async () => {
            await Promise.all([
              loadTeam({ silent: true, showRefreshing: true }),
              refreshUser(),
            ]);
          }}
          label="Refresh Team"
          activeLabel="Refreshing..."
        />
      }
    >
      {!isPrimaryOwner && (
        <div className="mb-5 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
          <Eye className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-950">
              Normal Owner (View-Only Mode)
            </p>
            <p className="text-xs text-amber-800 mt-0.5">
              You can view dashboards, analytics, inventory, pricing, and team members. Only the{' '}
              <strong>Primary Owner</strong> can invite new owners, toggle Primary Owner control, or
              manipulate products, pricing, and stock.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-700">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Send Gmail Invitation Card (Primary Owner Only) */}
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E5E7EB] pb-3">
            <UserPlus className="h-4 w-4 text-[#6D3FE0]" />
            <h2 className="text-base font-bold text-[#1E1B4B]">Invite New Owner via Gmail</h2>
          </div>

          <p className="text-xs text-[#6B7280] leading-relaxed">
            Initially only <strong className="font-mono text-[#1E1B4B]">{primaryOwnerEmail}</strong>{' '}
            is authorized. Send a Gmail invitation to allow another person to accept and sign in as
            a Normal Owner.
          </p>

          <div
            className={`rounded-xl border px-3.5 py-2.5 text-[11px] ${
              smtpConfigured
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {smtpConfigured ? (
              <span>
                <strong>Gmail SMTP Connected:</strong> Sending invites automatically from{' '}
                <span className="font-mono font-bold">{smtpSender}</span>.
              </span>
            ) : (
              <span>
                <strong>Gmail SMTP Not Configured:</strong> Set{' '}
                <code className="font-mono">GMAIL_USER</code> and{' '}
                <code className="font-mono">GMAIL_APP_PASSWORD</code> in{' '}
                <code className="font-mono">server/.env</code> and restart the backend server to
                deliver invite emails automatically.
              </span>
            )}
          </div>

          <form onSubmit={handleSendInvite} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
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
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                Name (Optional)
              </label>
              <input
                type="text"
                disabled={!isPrimaryOwner}
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Co-owner name"
                className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={!isPrimaryOwner || sending}
              className="w-full h-10 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? 'Sending Invite...' : 'Send Gmail Invitation'}</span>
            </button>
          </form>

          {latestInviteLink && (
            <div className="rounded-xl bg-[#F3EEFF] border border-[#6D3FE0]/25 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-[#1E1B4B]">
                Invite Ready for {latestInviteLink.email}
              </p>
              {latestInviteLink.emailNotice && (
                <p className="text-[11px] text-[#5B2BD6]">{latestInviteLink.emailNotice}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('latest', latestInviteLink.link)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] text-xs font-bold text-[#1E1B4B] cursor-pointer"
                >
                  {copiedId === 'latest' ? (
                    <Check className="h-3.5 w-3.5 text-[#22C55E]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#6D3FE0]" />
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6D3FE0] text-white text-xs font-bold"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Open in Gmail</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Authorized Shop Owners & Primary Owner Toggle */}
        <div className="xl:col-span-2 space-y-6">
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-[#6D3FE0]" />
                <h2 className="text-base font-bold text-[#1E1B4B]">
                  Authorized Shop Owners ({owners.length})
                </h2>
              </div>
              <span className="text-[11px] text-[#6B7280]">
                Toggle Primary Owner between old and new owners
              </span>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-[#6B7280]">Loading team...</div>
            ) : owners.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6B7280]">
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
                      className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        ownerIsPrimary
                          ? 'bg-[#F3EEFF]/60 border-[#6D3FE0]/35'
                          : 'bg-[#FAFAFC] border-[#E5E7EB]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[#1E1B4B]">
                            {owner.name}
                          </span>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] text-[10px] font-bold text-[#6B7280]">
                              You
                            </span>
                          )}
                          {ownerIsPrimary ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6D3FE0] text-white">
                              <Crown className="h-3 w-3" />
                              Primary Owner (Full Product &amp; Pricing Control)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <Eye className="h-3 w-3" />
                              Normal Owner (View-Only)
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-mono text-[#6B7280]">{owner.email}</p>
                      </div>

                      {!ownerIsPrimary && isPrimaryOwner && (
                        <button
                          type="button"
                          disabled={busyId === owner._id}
                          onClick={() => handleAssignPrimary(owner)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <Crown className="h-3.5 w-3.5" />
                          <span>
                            {busyId === owner._id ? 'Assigning...' : 'Assign as Primary Owner'}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Invitations Ledger */}
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-[#1E1B4B] border-b border-[#E5E7EB] pb-3">
              Sent Gmail Invitations ({invites.length})
            </h2>

            {invites.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">
                No invitations sent yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {invites.map((inv) => (
                  <div
                    key={inv._id}
                    className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#1E1B4B] truncate">
                          {inv.email}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            INVITE_BADGE[inv.status] || 'bg-gray-100 text-[#6B7280]'
                          }`}
                        >
                          {inv.status}
                        </span>
                        {inv.status === 'pending' && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              inv.emailSent
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-red-50 text-[#EF4444] border-red-200'
                            }`}
                          >
                            {inv.emailSent ? 'SMTP Sent' : 'SMTP Not Sent'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6B7280]">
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6D3FE0] hover:bg-[#5B2BD6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              <Send className="h-3 w-3" />
                              <span>{busyId === inv._id ? 'Sending...' : 'Resend SMTP'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopy(inv._id, inv.inviteLink)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-semibold text-[#1E1B4B] cursor-pointer"
                          >
                            {copiedId === inv._id ? (
                              <Check className="h-3.5 w-3.5 text-[#22C55E]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 text-[#6D3FE0]" />
                            )}
                            <span>{copiedId === inv._id ? 'Copied' : 'Copy Link'}</span>
                          </button>

                          <a
                            href={buildGmailComposeUrl(inv.email, inv.inviteLink, user?.name)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F3EEFF] text-[#6D3FE0] text-xs font-bold"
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
                              <span>Revoke</span>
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
    </DashboardShell>
  );
}
