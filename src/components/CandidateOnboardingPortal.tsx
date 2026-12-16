import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { OnboardingInviteItem, TeamMemberItem } from '../types';
import { formatRoleLabel, generateSafeId, validateCandidateOnboarding } from '../utils/erpLogic';

interface CandidateOnboardingPortalProps {
  invite: OnboardingInviteItem;
  onCompleteOnboarding: (inviteId: string, member: TeamMemberItem) => Promise<void>;
  onCancel: () => void;
  onEnterEmployeePortal: (memberUserId: string) => void;
}

export function CandidateOnboardingPortal({
  invite,
  onCompleteOnboarding,
  onCancel,
  onEnterEmployeePortal,
}: CandidateOnboardingPortalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [skills, setSkills] = useState('');
  const [rateLabel, setRateLabel] = useState('');
  const [linkedinOrPortfolio, setLinkedinOrPortfolio] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [createdMember, setCreatedMember] = useState<TeamMemberItem | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateCandidateOnboarding({
      fullName,
      email,
      whatsappPhone,
      skills,
      rateLabel,
      linkedinOrPortfolio,
    });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const uid = generateSafeId('usr');
    const newMember: TeamMemberItem = {
      id: generateSafeId('tm'),
      userId: uid,
      fullName: fullName.trim().slice(0, 120),
      email: email.trim().slice(0, 160),
      whatsappPhone: whatsappPhone.trim().slice(0, 24),
      role: invite.role,
      department: invite.department,
      engagementType: invite.engagementType,
      skills: skills.trim().slice(0, 300),
      rateLabel: rateLabel.trim().slice(0, 60) || 'Agreed Rate',
      linkedinOrPortfolio: linkedinOrPortfolio.trim().slice(0, 260),
      status: 'active',
      inviteId: invite.id,
    };

    setSubmitting(true);
    try {
      await onCompleteOnboarding(invite.id, newMember);
      setCreatedMember(newMember);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="max-w-xl w-full space-y-4">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to BizMeals Workspace
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          {createdMember ? (
            <div className="space-y-4 py-4">
              <div className="flex items-center gap-2.5 text-emerald-700">
                <CheckCircle2 className="w-6 h-6" />
                <h1 className="text-xl font-bold text-slate-900">
                  Your Account Is Ready, {createdMember.fullName}
                </h1>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your profile has been automatically provisioned in BizMeals ERP under{' '}
                <strong className="text-slate-900">{createdMember.department}</strong> as{' '}
                <strong className="text-slate-900">{formatRoleLabel(createdMember.role)}</strong>.
                Your daily work assignments and field SOP checklists are now active.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onEnterEmployeePortal(createdMember.userId)}
                  className="px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  Open My Employee Portal
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Return to Admin View
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5 border-b border-slate-100 pb-4">
                <p className="text-xs font-mono text-slate-500">
                  BizMeals Onboarding · Invite {invite.token}
                </p>
                <h1 className="text-2xl font-bold text-slate-900">
                  Complete Your Team Profile
                </h1>
                <p className="text-sm text-slate-600">
                  Role: <strong className="text-slate-900">{formatRoleLabel(invite.role)}</strong>{' '}
                  <span aria-hidden="true">·</span> Department:{' '}
                  <strong className="text-slate-900">{invite.department}</strong>
                </p>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div>
                  <label htmlFor="cand-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="cand-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Kiran Patel"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  {errors.fullName && (
                    <p role="alert" className="mt-1 text-xs text-red-700">{errors.fullName}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cand-email" className="block text-xs font-medium text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      id="cand-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="kiran@domain.com"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                    {errors.email && (
                      <p role="alert" className="mt-1 text-xs text-red-700">{errors.email}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="cand-phone" className="block text-xs font-medium text-slate-700 mb-1">
                      WhatsApp Phone Number *
                    </label>
                    <input
                      id="cand-phone"
                      type="tel"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                    {errors.whatsappPhone && (
                      <p role="alert" className="mt-1 text-xs text-red-700">{errors.whatsappPhone}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cand-rate" className="block text-xs font-medium text-slate-700 mb-1">
                      Expected Hourly / Daily Rate
                    </label>
                    <input
                      id="cand-rate"
                      type="text"
                      value={rateLabel}
                      onChange={(e) => setRateLabel(e.target.value)}
                      placeholder="e.g. $30 / hr or $120 / day"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="cand-linkedin" className="block text-xs font-medium text-slate-700 mb-1">
                      LinkedIn or Portfolio URL
                    </label>
                    <input
                      id="cand-linkedin"
                      type="url"
                      value={linkedinOrPortfolio}
                      onChange={(e) => setLinkedinOrPortfolio(e.target.value)}
                      placeholder="https://linkedin.com/in/..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cand-skills" className="block text-xs font-medium text-slate-700 mb-1">
                    Primary Skills & Field Certifications
                  </label>
                  <textarea
                    id="cand-skills"
                    rows={3}
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="e.g. On-site signage audits, safety inspection, client reporting..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {submitting ? 'Creating Your Account...' : 'Submit & Create My Portal Account'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
