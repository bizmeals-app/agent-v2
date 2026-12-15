import React, { useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Pencil,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { EngagementType, OnboardingInviteItem, TeamMemberItem, UserRole } from '../types';
import { formatRoleLabel, generateSafeId } from '../utils/erpLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';

interface HrOnboardingViewProps {
  teamMembers: TeamMemberItem[];
  invites: OnboardingInviteItem[];
  ownerId: string;
  onCreateInvite: (invite: OnboardingInviteItem) => Promise<void>;
  onRevokeInvite?: (inviteId: string) => Promise<void>;
  onOpenOnboardingPreview: (invite: OnboardingInviteItem) => void;
  onUpdateMemberRole: (
    memberId: string,
    updates: Partial<
      Pick<
        TeamMemberItem,
        | 'fullName'
        | 'email'
        | 'whatsappPhone'
        | 'role'
        | 'status'
        | 'department'
        | 'engagementType'
        | 'skills'
        | 'rateLabel'
      >
    >
  ) => Promise<void>;
  onCreateMember: (member: TeamMemberItem) => Promise<void>;
}

const ENGAGEMENT_LABELS: Record<EngagementType, string> = {
  full_time: 'Full-Time',
  part_time: 'Part-Time',
  freelancer: 'Freelancer',
  field_contractor: 'Field Staff',
};

export function HrOnboardingView({
  teamMembers,
  invites,
  ownerId,
  onCreateInvite,
  onRevokeInvite,
  onOpenOnboardingPreview,
  onUpdateMemberRole,
  onCreateMember,
}: HrOnboardingViewProps) {
  const [inviteRole, setInviteRole] = useState<OnboardingInviteItem['role']>('freelancer');
  const [inviteDept, setInviteDept] = useState('Field Delivery & Audits');
  const [inviteEngagement, setInviteEngagement] = useState<EngagementType>('freelancer');
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');

  // Edit Member modal state
  const [editingMember, setEditingMember] = useState<TeamMemberItem | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editEngagement, setEditEngagement] = useState<EngagementType>('full_time');
  const [editRate, setEditRate] = useState('');
  const [editSkills, setEditSkills] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const openEditMember = (m: TeamMemberItem) => {
    setEditingMember(m);
    setEditFullName(m.fullName);
    setEditEmail(m.email);
    setEditPhone(m.whatsappPhone);
    setEditDept(m.department);
    setEditEngagement(m.engagementType);
    setEditRate(m.rateLabel);
    setEditSkills(m.skills);
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || editFullName.trim().length < 2) return;
    setEditSaving(true);
    try {
      await onUpdateMemberRole(editingMember.id, {
        fullName: editFullName.trim().slice(0, 120),
        email: editEmail.trim().slice(0, 160),
        whatsappPhone: editPhone.trim().slice(0, 24),
        department: editDept.trim().slice(0, 80) || 'Operations',
        engagementType: editEngagement,
        rateLabel: editRate.trim().slice(0, 60),
        skills: editSkills.trim().slice(0, 300),
      });
      setEditingMember(null);
    } finally {
      setEditSaving(false);
    }
  };

  const filteredMembers = teamMembers.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return `${m.fullName} ${m.email} ${m.department} ${m.skills} ${m.role}`
      .toLowerCase()
      .includes(q);
  });

  // Manual member state
  const [mName, setMName] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mRole, setMRole] = useState<UserRole>('employee');
  const [mDept, setMDept] = useState('Operations');
  const [mEngagement, setMEngagement] = useState<EngagementType>('full_time');
  const [mRate, setMRate] = useState('');
  const [mSkills, setMSkills] = useState('');
  const [mError, setMError] = useState('');

  const buildInviteUrl = (invite: OnboardingInviteItem) => {
    const base = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
    return `${base}?invite=${encodeURIComponent(invite.id)}`;
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = generateSafeId('inv');
    const invite: OnboardingInviteItem = {
      id,
      token: `INV_${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      role: inviteRole,
      department: inviteDept.trim().slice(0, 80) || 'Operations',
      engagementType: inviteEngagement,
      status: 'open',
      createdBy: ownerId,
    };
    await onCreateInvite(invite);
  };

  const handleCopyLink = async (invite: OnboardingInviteItem) => {
    try {
      await navigator.clipboard.writeText(buildInviteUrl(invite));
      setCopiedInviteId(invite.id);
      setTimeout(() => setCopiedInviteId(null), 2000);
    } catch {
      setCopiedInviteId(invite.id);
      setTimeout(() => setCopiedInviteId(null), 2000);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setMError('');
    if (mName.trim().length < 2 || !mEmail.includes('@') || mPhone.trim().length < 7) {
      setMError('Enter valid full name, email, and WhatsApp phone number.');
      return;
    }
    const uid = generateSafeId('usr');
    const member: TeamMemberItem = {
      id: generateSafeId('tm'),
      userId: uid,
      fullName: mName.trim().slice(0, 120),
      email: mEmail.trim().slice(0, 160),
      whatsappPhone: mPhone.trim().slice(0, 24),
      role: mRole,
      department: mDept.trim().slice(0, 80) || 'Operations',
      engagementType: mEngagement,
      skills: mSkills.trim().slice(0, 300),
      rateLabel: mRate.trim().slice(0, 60) || 'Standard',
      linkedinOrPortfolio: '',
      status: 'active',
    };
    await onCreateMember(member);
    setMName('');
    setMEmail('');
    setMPhone('');
    setMRate('');
    setMSkills('');
    setShowManualAdd(false);
  };

  return (
    <div className="space-y-6">
      {/* Candidate Self-Onboarding Link Generator */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Candidate Self-Onboarding Links (Auto Account Creation)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share a link via WhatsApp or email. When a candidate submits the form, their profile & portal access are automatically created.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManualAdd((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {showManualAdd ? 'Close Manual Form' : 'Add Member Manually'}
          </button>
        </div>

        <form onSubmit={handleGenerateInvite} className="grid grid-cols-1 @md:grid-cols-2 @3xl:grid-cols-12 gap-3 items-end">
          <div className="@3xl:col-span-3">
            <label htmlFor="inv-role" className="block text-xs font-medium text-slate-700 mb-1">
              Portal Access Role
            </label>
            <select
              id="inv-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as OnboardingInviteItem['role'])}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="freelancer">Freelancer (Employee Portal)</option>
              <option value="field_staff">Field Staff (Employee Portal)</option>
              <option value="employee">Employee (Employee Portal)</option>
              <option value="ops_manager">Operations Manager</option>
              <option value="hr_manager">HR Manager</option>
              <option value="marketing_manager">Marketing Manager</option>
            </select>
          </div>

          <div className="@3xl:col-span-3">
            <label htmlFor="inv-eng" className="block text-xs font-medium text-slate-700 mb-1">
              Engagement Type
            </label>
            <select
              id="inv-eng"
              value={inviteEngagement}
              onChange={(e) => setInviteEngagement(e.target.value as EngagementType)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="freelancer">Freelancer</option>
              <option value="part_time">Part-Time</option>
              <option value="field_contractor">Field Contractor</option>
              <option value="full_time">Full-Time</option>
            </select>
          </div>

          <div className="@3xl:col-span-3">
            <label htmlFor="inv-dept" className="block text-xs font-medium text-slate-700 mb-1">
              Department
            </label>
            <input
              id="inv-dept"
              type="text"
              value={inviteDept}
              onChange={(e) => setInviteDept(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="@3xl:col-span-3">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Link2 className="w-4 h-4 shrink-0" />
              Generate Invite Link
            </button>
          </div>
        </form>

        {/* Active & Redeemed Invite Links List */}
        {invites.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2 px-4">Invite Token & Role</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4">Candidate</th>
                  <th className="py-2 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {invites.map((inv, idx) => (
                  <tr
                    key={inv.id}
                    className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50/80`}
                  >
                    <td className="py-2.5 px-4">
                      <span className="font-mono font-semibold text-slate-900">{inv.token}</span>
                      <span className="text-slate-500">
                        {' '}· {formatRoleLabel(inv.role)} · {ENGAGEMENT_LABELS[inv.engagementType]} · {inv.department}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-medium">
                      {inv.status === 'open' ? (
                        <span className="text-blue-700">Open Link</span>
                      ) : inv.status === 'redeemed' ? (
                        <span className="text-emerald-700">Redeemed (Account Created)</span>
                      ) : (
                        <span className="text-slate-500">Revoked</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {inv.candidateName ? `${inv.candidateName} (${inv.candidateEmail})` : 'Awaiting submission'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {inv.status === 'open' && (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyLink(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md"
                          >
                            {copiedInviteId === inv.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy Link
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOnboardingPreview(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md"
                          >
                            Open Form <ExternalLink className="w-3 h-3" />
                          </button>
                          {onRevokeInvite && (
                            <button
                              type="button"
                              onClick={() => void onRevokeInvite(inv.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md"
                            >
                              <Ban className="w-3 h-3" />
                              Revoke
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Manual Add Member Form */}
      {showManualAdd && (
        <form
          onSubmit={handleManualAdd}
          className="erp-card-enter bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">Add Team Member Manually</h3>
          {mError && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md">
              {mError}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label htmlFor="m-name" className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input id="m-name" type="text" value={mName} onChange={(e) => setMName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" required />
            </div>
            <div>
              <label htmlFor="m-email" className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
              <input id="m-email" type="email" value={mEmail} onChange={(e) => setMEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" required />
            </div>
            <div>
              <label htmlFor="m-phone" className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Phone *</label>
              <input id="m-phone" type="text" value={mPhone} onChange={(e) => setMPhone(e.target.value)} placeholder="+91 9876543210" className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" required />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label htmlFor="m-role" className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select id="m-role" value={mRole} onChange={(e) => setMRole(e.target.value as UserRole)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="employee">Employee</option>
                <option value="freelancer">Freelancer</option>
                <option value="field_staff">Field Staff</option>
                <option value="ops_manager">Operations Manager</option>
                <option value="hr_manager">HR Manager</option>
                <option value="marketing_manager">Marketing Manager</option>
              </select>
            </div>
            <div>
              <label htmlFor="m-eng" className="block text-xs font-medium text-slate-700 mb-1">Engagement</label>
              <select id="m-eng" value={mEngagement} onChange={(e) => setMEngagement(e.target.value as EngagementType)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="full_time">Full-Time</option>
                <option value="part_time">Part-Time</option>
                <option value="freelancer">Freelancer</option>
                <option value="field_contractor">Field Contractor</option>
              </select>
            </div>
            <div>
              <label htmlFor="m-dept" className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input id="m-dept" type="text" value={mDept} onChange={(e) => setMDept(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label htmlFor="m-rate" className="block text-xs font-medium text-slate-700 mb-1">Rate / Salary</label>
              <input id="m-rate" type="text" value={mRate} onChange={(e) => setMRate(e.target.value)} placeholder="$30 / hr" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <input
              type="text"
              aria-label="Skills"
              value={mSkills}
              onChange={(e) => setMSkills(e.target.value)}
              placeholder="Skills (e.g. Site Audits, Video Editing, LinkedIn Outreach)"
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <button type="submit" className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap">
              Save Member
            </button>
          </div>
        </form>
      )}

      {/* Team Roster & Role-Based Access Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Team Directory & Access Control ({filteredMembers.length})
            </h3>
            <p className="text-xs text-slate-500">
              Admin controls role permissions, WhatsApp numbers, rates, and portal access
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="hr-member-search" className="sr-only">
              Search team members
            </label>
            <input
              id="hr-member-search"
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search name, role, or skill..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                <th className="py-2.5 px-5">Member & Skills</th>
                <th className="py-2.5 px-4">WhatsApp & Contact</th>
                <th className="py-2.5 px-4">Access Role</th>
                <th className="py-2.5 px-4">Rate</th>
                <th className="py-2.5 px-5 text-right">Status &amp; Edit</th>
              </tr>
            </thead>
            <tbody
              key={buildFilterTransitionKey(
                'hr-members',
                filteredMembers.map((m) => m.id)
              )}
              className="divide-y divide-slate-100 text-sm"
            >
              {filteredMembers.map((member, idx) => (
                <tr
                  key={member.id}
                  className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50/80 transition-colors`}
                >
                  <td className="py-3 px-5">
                    <div className="font-medium text-slate-900">
                      {member.fullName}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        · {ENGAGEMENT_LABELS[member.engagementType]} · {member.department}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {member.skills || 'General Operations'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div className="font-mono">{member.whatsappPhone}</div>
                    <div className="text-slate-500">{member.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <label htmlFor={`role-${member.id}`} className="sr-only">
                      Role for {member.fullName}
                    </label>
                    <select
                      id={`role-${member.id}`}
                      value={member.role}
                      disabled={member.role === 'admin'}
                      onChange={(e) =>
                        onUpdateMemberRole(member.id, { role: e.target.value as UserRole })
                      }
                      className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800 disabled:bg-slate-100"
                    >
                      <option value="admin">Admin</option>
                      <option value="ops_manager">Operations Manager</option>
                      <option value="hr_manager">HR Manager</option>
                      <option value="marketing_manager">Marketing Manager</option>
                      <option value="employee">Employee</option>
                      <option value="freelancer">Freelancer</option>
                      <option value="field_staff">Field Staff</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">
                    {member.rateLabel || '—'}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <label htmlFor={`status-${member.id}`} className="sr-only">
                        Status for {member.fullName}
                      </label>
                      <select
                        id={`status-${member.id}`}
                        value={member.status}
                        onChange={(e) =>
                          onUpdateMemberRole(member.id, {
                            status: e.target.value as TeamMemberItem['status'],
                          })
                        }
                        className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                      >
                        <option value="active">Active</option>
                        <option value="onboarding">Onboarding</option>
                        <option value="paused">Paused</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => openEditMember(member)}
                        aria-label={`Edit member ${member.fullName}`}
                        className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Team Member Modal */}
      {editingMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-member-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveMemberEdit}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="edit-member-modal-title" className="text-base font-bold text-slate-900">
                Edit Team Member Profile
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="Close edit member dialog"
                className="p-1 text-slate-400 hover:text-slate-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-mem-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  id="edit-mem-name"
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-mem-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  WhatsApp Phone *
                </label>
                <input
                  id="edit-mem-phone"
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-mem-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  id="edit-mem-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-mem-rate" className="block text-xs font-medium text-slate-700 mb-1">
                  Rate / Compensation
                </label>
                <input
                  id="edit-mem-rate"
                  type="text"
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-mem-dept" className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <input
                  id="edit-mem-dept"
                  type="text"
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-mem-eng" className="block text-xs font-medium text-slate-700 mb-1">
                  Engagement
                </label>
                <select
                  id="edit-mem-eng"
                  value={editEngagement}
                  onChange={(e) => setEditEngagement(e.target.value as EngagementType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="full_time">Full-Time</option>
                  <option value="part_time">Part-Time</option>
                  <option value="freelancer">Freelancer</option>
                  <option value="field_contractor">Field Contractor</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="edit-mem-skills" className="block text-xs font-medium text-slate-700 mb-1">
                Skills
              </label>
              <input
                id="edit-mem-skills"
                type="text"
                value={editSkills}
                onChange={(e) => setEditSkills(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
              >
                {editSaving ? 'Saving...' : 'Save Member'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
