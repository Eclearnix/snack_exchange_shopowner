import api from './api';

export const getOwnerTeam = () => api.get('/owner/team');

export const sendOwnerInvite = (payload) => api.post('/owner/team/invite', payload);

export const resendOwnerInvite = (inviteId) =>
  api.post(`/owner/team/invites/${inviteId}/resend`);

export const revokeOwnerInvite = (inviteId) =>
  api.patch(`/owner/team/invites/${inviteId}/revoke`);

export const deleteOwnerInvite = (inviteId) =>
  api.delete(`/owner/team/invites/${inviteId}`);

export const assignPrimaryOwner = (ownerId) =>
  api.patch(`/owner/team/${ownerId}/primary`);

export const deletePartnerOwner = (ownerId) =>
  api.delete(`/owner/team/${ownerId}`);
