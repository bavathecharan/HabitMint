import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Crown, Gift, GraduationCap, Plus, Send, Shield, Sparkles } from 'lucide-react';
import { AiSuggestedHabit, Habit, PrimaryHabitCategory, UserProfile } from '../types';
import { BRAND_CATALOG } from '../data/catalog';
import { getCategoryLabel } from '../utils/habitMath';
import { MintLogo } from './MintLogo';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  habits?: AiSuggestedHabit[];
}

interface PlannerViewProps {
  profile: UserProfile;
  habits: Habit[];
  isGuest: boolean;
  pendingReferralCode?: string;
  onRequireAuth: () => void;
  onTogglePro: (active: boolean) => Promise<void>;
  onClaimStudentPro: (studentEmail: string) => Promise<{
    studentEmail: string;
    proExpiresAt: string;
    linkedToExisting?: boolean;
    linkedPrimaryEmail?: string;
  }>;
  onApplyReferralCode: (code: string) => Promise<{ referrerName: string; referralCode: string }>;
  onSelectHalfPriceBrand: (brandId: string) => Promise<void>;
  onSendPlannerMessage: (
    messages: Array<{ role: 'user' | 'assistant'; content: string }>
  ) => Promise<{ reply: string; habits: AiSuggestedHabit[] }>;
  onApplyHabits: (
    items: Array<{
      title: string;
      category: PrimaryHabitCategory;
      tags: string[];
      pointsReward: number;
    }>
  ) => Promise<void>;
}

const STARTER_PROMPTS = [
  'Build a morning energy & deep work routine for a software engineer',
  'Design a 4-habit recovery & athletic endurance plan',
  'Create a balanced study, mindfulness, and sleep habit stack',
];

export const PlannerView: React.FC<PlannerViewProps> = ({
  profile,
  habits,
  isGuest,
  pendingReferralCode,
  onRequireAuth,
  onTogglePro,
  onClaimStudentPro,
  onApplyReferralCode,
  onSelectHalfPriceBrand,
  onSendPlannerMessage,
  onApplyHabits,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hi, I'm Minty! Describe your schedule, fitness goals, or focus bottlenecks and I will craft a structured daily habit stack you can apply to your tracker in one click.",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [appliedKeys, setAppliedKeys] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState('');
  const [proBusy, setProBusy] = useState(false);

  const [studentEmail, setStudentEmail] = useState('');
  const [studentBusy, setStudentBusy] = useState(false);
  const [studentFeedback, setStudentFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [referralInput, setReferralInput] = useState(pendingReferralCode || '');
  const [referralBusy, setReferralBusy] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [referralFeedback, setReferralFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (pendingReferralCode && !referralInput) {
      setReferralInput(pendingReferralCode);
    }
  }, [pendingReferralCode, referralInput]);

  const giftBrands = BRAND_CATALOG.filter((b) => !b.isBankTransfer && !b.isCharity);

  const handleTogglePro = async () => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setProBusy(true);
    try {
      await onTogglePro(!profile.premiumActive);
    } finally {
      setProBusy(false);
    }
  };

  const handleClaimStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    const clean = studentEmail.trim().toLowerCase();
    if (!clean) {
      setStudentFeedback({ ok: false, text: 'Enter your university email address.' });
      return;
    }
    setStudentBusy(true);
    setStudentFeedback(null);
    try {
      const res = await onClaimStudentPro(clean);
      const expiryFormatted = new Date(res.proExpiresAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      setStudentFeedback({
        ok: true,
        text: res.linkedToExisting && res.linkedPrimaryEmail
          ? `Verified ${res.studentEmail}! Matched your phone number and student email — linked with primary personal email ${res.linkedPrimaryEmail}.`
          : `Verified ${res.studentEmail}! 1 month of HabitMint Pro is active through ${expiryFormatted}.`,
      });
      setStudentEmail('');
    } catch (err) {
      setStudentFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not verify university email.',
      });
    } finally {
      setStudentBusy(false);
    }
  };

  const handleCopyReferralLink = async () => {
    const shareUrl = `${window.location.origin}/?ref=${profile.friendCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSubmitReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    const clean = referralInput.trim().toUpperCase();
    if (!clean) return;
    setReferralBusy(true);
    setReferralFeedback(null);
    try {
      const res = await onApplyReferralCode(clean);
      setReferralFeedback({
        ok: true,
        text: `Referral code ${res.referralCode} linked! ${res.referrerName} received 60 days of HabitMint Pro free.`,
      });
      setReferralInput('');
    } catch (err) {
      setReferralFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not apply referral code.',
      });
    } finally {
      setReferralBusy(false);
    }
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text) return;
    if (isGuest) {
      onRequireAuth();
      return;
    }
    if (!profile.premiumActive) {
      setErrorMsg('Activate HabitMint Pro ($19.99/mo or 1-Month Student Trial) to unlock Minty.');
      return;
    }

    setErrorMsg('');
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', content: text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!promptOverride) setInput('');
    setLoading(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, content: m.content }));
      const result = await onSendPlannerMessage(apiMessages);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: result.reply,
          habits: result.habits,
        },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Minty right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyAll = async (msgId: string, suggested: AiSuggestedHabit[]) => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setApplyingId(msgId);
    try {
      await onApplyHabits(
        suggested.map((h) => ({
          title: h.title,
          category: h.category,
          tags: h.tags,
          pointsReward: h.pointsReward,
        }))
      );
      setAppliedKeys((prev) => {
        const next = new Set(prev);
        next.add(msgId);
        suggested.forEach((_, idx) => next.add(`${msgId}-${idx}`));
        return next;
      });
    } finally {
      setApplyingId(null);
    }
  };

  const handleApplySingle = async (key: string, item: AiSuggestedHabit) => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setApplyingId(key);
    try {
      await onApplyHabits([
        {
          title: item.title,
          category: item.category,
          tags: item.tags,
          pointsReward: item.pointsReward,
        },
      ]);
      setAppliedKeys((prev) => new Set(prev).add(key));
    } finally {
      setApplyingId(null);
    }
  };

  const formattedExpiry = profile.proExpiresAt
    ? new Date(profile.proExpiresAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <div className="space-y-6">
      {/* HabitMint Pro Banner Card */}
      <div className="bg-[#151922] border border-[#F59E0B]/30 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative min-h-[200px] bg-[#0B0D11]">
          <img
            src="/src/assets/images/habitmint_pro_banner_1796257847595.jpg"
            alt="HabitMint Pro obsidian and emerald geometric sculpture"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11]/90 via-[#0B0D11]/30 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-[#F59E0B] font-medium">Membership Tier</div>
              <div className="text-xl font-bold text-[#F1F5F9] font-display">HabitMint Pro</div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-lg font-mono font-semibold text-[#F1F5F9]">$19.99</div>
              <div className="text-xs text-slate-400">per month</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3">
              <div className="font-semibold text-[#F59E0B]">2x Habit Points Multiplier</div>
              <div className="text-slate-400 mt-0.5">Stacks with your daily streak bonus.</div>
            </div>
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3">
              <div className="font-semibold text-[#8B5CF6]">50% Off Chosen Brand</div>
              <div className="text-slate-400 mt-0.5">Half points required for 1 vault brand.</div>
            </div>
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3">
              <div className="font-semibold text-[#10B981]">30% Store Discount &amp; +5% Credits</div>
              <div className="text-slate-400 mt-0.5">Save on playbooks, themes, and redemptions.</div>
            </div>
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3">
              <div className="font-semibold text-[#F1F5F9]">Streak Protection + Minty AI</div>
              <div className="text-slate-400 mt-0.5">
                {profile.streakFreezeCount ?? 0} streak shields ready · Minty planner unlocked.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.06]">
            {profile.premiumActive ? (
              <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                <label className="text-xs text-slate-400 whitespace-nowrap">50% Off Brand:</label>
                <select
                  value={profile.halfPriceBrandId || ''}
                  onChange={(e) => onSelectHalfPriceBrand(e.target.value)}
                  className="flex-1 max-w-xs px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-[#F1F5F9] focus:outline-none focus:border-[#8B5CF6]"
                >
                  <option value="">Choose a gift card brand...</option>
                  {giftBrands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Shield className="w-4 h-4 text-[#10B981]" />
                <span>Includes instant Streak Protection &amp; Minty AI Planner.</span>
              </div>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={proBusy}
              onClick={handleTogglePro}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                profile.premiumActive
                  ? 'bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/40 hover:bg-[#10B981]/30'
                  : 'bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D11]'
              }`}
            >
              <Crown className="w-4 h-4" />
              {proBusy
                ? 'Updating...'
                : profile.premiumActive
                  ? 'Pro Active (Manage)'
                  : 'Activate HabitMint Pro'}
            </motion.button>
          </div>
        </div>
      </div>

      {/* University Student 1-Month Free Pro Card */}
      <div className="bg-[#151922] border border-[#8B5CF6]/30 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-3.5 max-w-xl">
          <div className="w-10 h-10 rounded-lg bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5 text-[#8B5CF6]" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
              Students: 1 Month of HabitMint Pro Free
            </h3>
            {profile.studentTrialClaimed ? (
              <p className="text-xs text-[#10B981] mt-1">
                University email linked ({profile.studentEmail})
                {formattedExpiry ? ` · Free Pro month active through ${formattedExpiry}` : ''}.
              </p>
            ) : (
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Link your verified university student email (<span className="font-mono text-slate-300">.edu</span>,{' '}
                <span className="font-mono text-slate-300">.edu.au</span>,{' '}
                <span className="font-mono text-slate-300">.ac.uk</span>, etc.) to unlock 30 days of HabitMint Pro at $0.
              </p>
            )}
          </div>
        </div>

        {!profile.studentTrialClaimed && !profile.studentEmail && (
          <form onSubmit={handleClaimStudent} className="flex flex-col sm:flex-row gap-2.5 lg:min-w-[400px]">
            <input
              type="email"
              value={studentEmail}
              onChange={(e) => setStudentEmail(e.target.value)}
              placeholder="name@university.edu"
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#8B5CF6]"
            />
            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              disabled={studentBusy}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <GraduationCap className="w-4 h-4" />
              {studentBusy ? 'Verifying...' : 'Claim 1 Month Free'}
            </motion.button>
          </form>
        )}
      </div>

      {studentFeedback && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-lg px-4 py-2.5 text-xs ${
            studentFeedback.ok
              ? 'bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981]'
              : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
          }`}
        >
          {studentFeedback.text}
        </motion.div>
      )}

      {/* Referral Program: 60 Days Pro Free */}
      <div className="bg-[#151922] border border-[#10B981]/30 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 text-[#10B981]" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
                Refer Friends · Earn 60 Days of Pro Free
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Every friend who joins HabitMint with your referral link earns you{' '}
                <span className="text-[#10B981] font-semibold">60 days of HabitMint Pro free</span>.
                {typeof profile.referralCount === 'number' && profile.referralCount > 0
                  ? ` You have ${profile.referralCount} referral${profile.referralCount > 1 ? 's' : ''} (${profile.referralCount * 60} free days earned).`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs font-mono text-[#F59E0B]">
              {profile.friendCode}
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleCopyReferralLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D11] text-xs font-semibold transition-colors"
            >
              {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedRef ? 'Link Copied' : 'Copy Referral Link'}
            </motion.button>
          </div>
        </div>

        {profile.referredByCode ? (
          <div className="text-xs text-[#10B981] bg-[#0B0D11] border border-white/[0.06] rounded-lg px-3.5 py-2">
            Referred by code <span className="font-mono font-semibold">{profile.referredByCode}</span> · 60-day Pro reward credited to your referrer.
          </div>
        ) : (
          <form onSubmit={handleSubmitReferral} className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/[0.06]">
            <input
              type="text"
              maxLength={12}
              value={referralInput}
              onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
              placeholder="Have a friend's referral code? (HM-XXXXXX)"
              className="flex-1 px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs font-mono text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#10B981]"
            />
            <button
              type="submit"
              disabled={referralBusy || !referralInput.trim()}
              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-[#F1F5F9] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {referralBusy ? 'Applying...' : 'Apply Referral Code'}
            </button>
          </form>
        )}

        {referralFeedback && (
          <div
            className={`rounded-lg px-3.5 py-2 text-xs ${
              referralFeedback.ok
                ? 'bg-[#10B981]/15 border border-[#10B981]/40 text-[#10B981]'
                : 'bg-rose-500/15 border border-rose-500/40 text-rose-300'
            }`}
          >
            {referralFeedback.text}
          </div>
        )}
      </div>

      {/* Minty AI Habit Tracker Planner Chatbot */}
      <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            <MintLogo variant="minty" size="md" />
            <div>
              <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
                Minty — AI Habit Planner
              </h3>
              <p className="text-xs text-slate-400">
                Currently tracking {habits.length} habits · Generates structured plans ready to import.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {STARTER_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleSend(p)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] hover:border-[#8B5CF6]/50 text-xs text-slate-300 transition-colors"
              >
                {p.slice(0, 34)}...
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Feed */}
        <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              {msg.role === 'assistant' ? (
                <div className="flex items-start gap-2.5 max-w-2xl">
                  <MintLogo variant="minty" size="xs" className="mt-1" />
                  <div className="rounded-xl px-4 py-3 text-sm leading-relaxed bg-[#0B0D11] border border-white/[0.08] text-slate-200">
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div className="max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed bg-[#8B5CF6] text-white">
                  {msg.content}
                </div>
              )}

              {msg.habits && msg.habits.length > 0 && (
                <div className="w-full max-w-2xl mt-3 bg-[#0B0D11] border border-[#8B5CF6]/30 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#8B5CF6] inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Suggested Habit Plan ({msg.habits.length} habits)
                    </span>
                    <button
                      type="button"
                      disabled={applyingId === msg.id || appliedKeys.has(msg.id)}
                      onClick={() => handleApplyAll(msg.id, msg.habits!)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D11] text-xs font-semibold transition-colors disabled:opacity-60"
                    >
                      {appliedKeys.has(msg.id) ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> Applied All
                        </>
                      ) : applyingId === msg.id ? (
                        'Applying...'
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" /> Apply All to Tracker
                        </>
                      )}
                    </button>
                  </div>

                  <div className="divide-y divide-white/[0.06]">
                    {msg.habits.map((h, idx) => {
                      const itemKey = `${msg.id}-${idx}`;
                      const isAdded = appliedKeys.has(itemKey);
                      return (
                        <div key={itemKey} className="py-2.5 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#F1F5F9]">{h.title}</div>
                            <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                              {getCategoryLabel(h.category)} · +{h.pointsReward} pts
                              {h.tags.map((t) => ` · #${t}`).join('')}
                            </div>
                            <p className="text-xs text-slate-500 mt-1">{h.rationale}</p>
                          </div>
                          <button
                            type="button"
                            disabled={isAdded || applyingId === itemKey}
                            onClick={() => handleApplySingle(itemKey, h)}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium shrink-0 ${
                              isAdded
                                ? 'bg-[#10B981]/20 text-[#10B981]'
                                : 'bg-white/5 hover:bg-white/10 text-[#F1F5F9]'
                            }`}
                          >
                            {isAdded ? 'Added' : 'Add'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          ))}

          {loading && (
            <div className="text-xs text-[#10B981] animate-pulse flex items-center gap-2">
              <MintLogo variant="minty" size="xs" />
              <span>Minty is crafting your structured habit plan...</span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex gap-2 pt-2 border-t border-white/[0.06]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Minty to build or refine your daily habit stack..."
            className="flex-1 px-4 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#8B5CF6]"
          />
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            Send
          </motion.button>
        </form>
      </div>
    </div>
  );
};
