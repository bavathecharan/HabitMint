import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Copy,
  Gift,
  GraduationCap,
  Link2,
  Lock,
  LogOut,
  Mail,
  Phone,
  User,
} from 'lucide-react';
import { Habit, IdentityLink, UserProfile } from '../types';
import { getTodayDateKey } from '../utils/habitMath';

interface SettingsViewProps {
  profile: UserProfile;
  habits: Habit[];
  identityLink: IdentityLink | null;
  isGuest: boolean;
  pendingReferralCode?: string;
  onRequireAuth: () => void;
  onSaveReminders: (reminderTime: string, enabled: boolean) => Promise<void>;
  onUpdateDisplayName: (name: string) => Promise<void>;
  onLinkPhoneNumber: (phoneNumber: string) => Promise<{
    normalizedPhone: string;
    linkedToExisting: boolean;
    linkedPrimaryEmail: string | null;
    linkedEmailsCount: number;
  }>;
  onApplyReferralCode: (code: string) => Promise<{ referrerName: string; referralCode: string }>;
  onOpenStudentPro: () => void;
  onSignOut: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  habits,
  identityLink,
  isGuest,
  pendingReferralCode,
  onRequireAuth,
  onSaveReminders,
  onUpdateDisplayName,
  onLinkPhoneNumber,
  onApplyReferralCode,
  onOpenStudentPro,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [reminderTime, setReminderTime] = useState(profile.reminderTime || '20:00');
  const [remindersEnabled, setRemindersEnabled] = useState(Boolean(profile.remindersEnabled));
  const [permissionState, setPermissionState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const [phoneInput, setPhoneInput] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [identityFeedback, setIdentityFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [referralInput, setReferralInput] = useState(pendingReferralCode || '');
  const [referralBusy, setReferralBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [referralFeedback, setReferralFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
  }, [profile.displayName]);

  useEffect(() => {
    if (pendingReferralCode && !referralInput) {
      setReferralInput(pendingReferralCode);
    }
  }, [pendingReferralCode, referralInput]);

  const todayKey = getTodayDateKey();
  const incompleteHabits = habits.filter((h) => h.lastCompletedDate !== todayKey);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await onUpdateDisplayName(displayName.trim().slice(0, 80));
      setMessage('Display name updated.');
    } finally {
      setSaving(false);
    }
  };

  const handleLinkPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    if (!phoneInput.trim()) {
      setIdentityFeedback({ ok: false, text: 'Enter your phone number with country code.' });
      return;
    }
    setPhoneBusy(true);
    setIdentityFeedback(null);
    try {
      const res = await onLinkPhoneNumber(phoneInput.trim());
      setPhoneInput('');
      setIdentityFeedback({
        ok: true,
        text: res.linkedToExisting && res.linkedPrimaryEmail
          ? `Linked ${res.normalizedPhone}. Matched your student email — unified under primary personal email ${res.linkedPrimaryEmail} (${res.linkedEmailsCount} linked emails).`
          : `Linked ${res.normalizedPhone} (maximum of 1 phone number per account).`,
      });
    } catch (err) {
      setIdentityFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to link phone number.',
      });
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleCopyReferralLink = async () => {
    const url = `${window.location.origin}/?ref=${profile.friendCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleApplyReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    if (!referralInput.trim()) return;
    setReferralBusy(true);
    setReferralFeedback(null);
    try {
      const res = await onApplyReferralCode(referralInput.trim());
      setReferralInput('');
      setReferralFeedback({
        ok: true,
        text: `Referral ${res.referralCode} verified! ${res.referrerName} earned 60 days of HabitMint Pro free.`,
      });
    } catch (err) {
      setReferralFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to apply referral code.',
      });
    } finally {
      setReferralBusy(false);
    }
  };

  const handleEnableReminders = async () => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    if (typeof Notification === 'undefined') {
      setMessage('Browser notifications are not supported in this browser.');
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
      setPermissionState(perm);
    }
    if (perm !== 'granted') {
      setMessage('Notification permission was declined. Enable notifications in browser settings.');
      return;
    }
    setSaving(true);
    try {
      await onSaveReminders(reminderTime, true);
      setRemindersEnabled(true);
      setMessage(`Daily reminder scheduled for ${reminderTime} (${incompleteHabits.length} incomplete habits today).`);
    } finally {
      setSaving(false);
    }
  };

  const handleDisableReminders = async () => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    try {
      await onSaveReminders(reminderTime, false);
      setRemindersEnabled(false);
      setMessage('Daily reminders paused.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestNotification = async () => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      setMessage('Enable notifications first to preview a reminder.');
      return;
    }
    const bodyText =
      incompleteHabits.length > 0
        ? `You have ${incompleteHabits.length} incomplete habit${incompleteHabits.length > 1 ? 's' : ''} left today (${incompleteHabits[0].title}).`
        : 'All daily habits completed! Your streak is protected.';

    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg.active) {
        reg.active.postMessage({
          type: 'SHOW_HABIT_REMINDER',
          title: 'HabitMint Daily Reminder',
          body: bodyText,
        });
        setMessage('Test notification dispatched via Service Worker.');
        return;
      }
    }
    new Notification('HabitMint Daily Reminder', { body: bodyText });
    setMessage('Test notification displayed.');
  };

  const primaryPersonalEmail = profile.linkedPrimaryEmail || profile.email;

  return (
    <div className="max-w-3xl space-y-6">
      {/* Daily Reminders Card */}
      <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center">
              <Bell className="w-5 h-5 text-[#10B981]" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#F1F5F9] font-display">
                Daily Web Reminders
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pick a daily check-in time to receive a Web Notification for incomplete habits.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Permission: {permissionState}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Reminder Time (Local)</label>
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm font-mono text-[#F1F5F9] focus:outline-none focus:border-[#10B981]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleEnableReminders}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#0B0D11] text-xs font-semibold transition-colors"
            >
              <Check className="w-4 h-4" />
              {remindersEnabled ? 'Update Schedule' : 'Enable Reminders'}
            </button>

            {remindersEnabled && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDisableReminders}
                className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300"
              >
                Pause
              </button>
            )}

            <button
              type="button"
              onClick={handleSendTestNotification}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 hover:border-white/25 text-xs text-[#F1F5F9]"
            >
              <BellRing className="w-3.5 h-3.5 text-[#8B5CF6]" />
              Test Alert
            </button>
          </div>
        </div>

        {message && (
          <p className="text-xs text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30 rounded-lg px-3.5 py-2">
            {message}
          </p>
        )}
      </div>

      {/* Identity Linking (Max 1 Phone + Max 1 Student Email) */}
      <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center">
              <Link2 className="w-5 h-5 text-[#8B5CF6]" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
                Linked Phone, Student Email &amp; Purchase Delivery
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Maximum 1 phone number and 1 student email per account. Accounts with matching phone and
                student email automatically link to the same primary personal email.
              </p>
            </div>
          </div>
        </div>

        {/* Personal Email Delivery Target */}
        <div className="bg-[#0B0D11] border border-white/[0.07] rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
              <Mail className="w-3.5 h-3.5 text-[#10B981]" />
              Personal Email for Gift Cards &amp; Store Purchases
            </span>
            <span className="text-xs font-mono text-[#10B981]">{primaryPersonalEmail}</span>
          </div>
          {identityLink && identityLink.linkedEmails.length > 1 && (
            <div className="text-xs text-slate-400 pt-1 border-t border-white/[0.06]">
              Unified emails sharing this phone &amp; student email:{' '}
              <span className="text-slate-200 font-mono">
                {identityLink.linkedEmails.join(' · ')}
              </span>
            </div>
          )}
        </div>

        {/* Phone Number (Max 1) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
              <Phone className="w-3.5 h-3.5 text-[#8B5CF6]" />
              Phone Number (Max 1)
            </span>
            {profile.phoneNumber && (
              <span className="inline-flex items-center gap-1 text-[#10B981] font-mono">
                <Lock className="w-3 h-3" /> {profile.phoneNumber}
              </span>
            )}
          </div>

          {!profile.phoneNumber && (
            <form onSubmit={handleLinkPhone} className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+14155551234"
                className="flex-1 px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-sm font-mono text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#8B5CF6]"
              />
              <button
                type="submit"
                disabled={phoneBusy}
                className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {phoneBusy ? 'Linking...' : 'Link Phone Number'}
              </button>
            </form>
          )}
        </div>

        {/* Student Email (Max 1) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center">
              <GraduationCap className="w-4 h-4 text-[#8B5CF6]" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#F1F5F9]">
                University Student Email (Max 1 · 1-Month Pro Free)
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {profile.studentEmail
                  ? `Linked ${profile.studentEmail} · Locked (1 max per account).`
                  : 'Link your university student email for 1 month of HabitMint Pro free.'}
              </div>
            </div>
          </div>
          {!profile.studentEmail && (
            <button
              type="button"
              onClick={onOpenStudentPro}
              className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-medium transition-colors"
            >
              Link Student Email
            </button>
          )}
        </div>

        {identityFeedback && (
          <p
            className={`text-xs rounded-lg px-3.5 py-2 ${
              identityFeedback.ok
                ? 'text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30'
                : 'text-rose-300 bg-rose-500/15 border border-rose-500/30'
            }`}
          >
            {identityFeedback.text}
          </p>
        )}
      </div>

      {/* Referral Program (60 Days Pro Free) */}
      <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center">
              <Gift className="w-5 h-5 text-[#F59E0B]" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
                Refer Friends · Get 60 Days Pro Free
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Earn 60 days of HabitMint Pro free for every friend who signs up with your referral code.
                {typeof profile.referralCount === 'number' && profile.referralCount > 0
                  ? ` (${profile.referralCount} referred · ${profile.referralCount * 60} days earned)`
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyReferralLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 hover:border-[#F59E0B]/50 text-xs font-mono text-[#F59E0B]"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'Copied Link' : profile.friendCode}
          </button>
        </div>

        {profile.referredByCode ? (
          <div className="text-xs text-[#10B981] bg-[#0B0D11] border border-white/[0.06] rounded-lg px-3.5 py-2">
            Referred by <span className="font-mono font-semibold">{profile.referredByCode}</span>.
          </div>
        ) : (
          <form onSubmit={handleApplyReferral} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={12}
              value={referralInput}
              onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
              placeholder="Enter friend referral code (HM-XXXXXX)"
              className="flex-1 px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs font-mono text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#F59E0B]"
            />
            <button
              type="submit"
              disabled={referralBusy || !referralInput.trim()}
              className="px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D11] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {referralBusy ? 'Applying...' : 'Apply Referral'}
            </button>
          </form>
        )}

        {referralFeedback && (
          <p
            className={`text-xs rounded-lg px-3.5 py-2 ${
              referralFeedback.ok
                ? 'text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30'
                : 'text-rose-300 bg-rose-500/15 border border-rose-500/30'
            }`}
          >
            {referralFeedback.text}
          </p>
        )}
      </div>

      {/* Profile Settings */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-[#151922] border border-white/[0.08] rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <User className="w-5 h-5 text-[#8B5CF6]" />
          <h3 className="text-base font-semibold text-[#F1F5F9] font-display">Account Profile</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Display Name</label>
            <input
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Sign-In Email</label>
            <input
              type="text"
              disabled
              value={profile.email}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11]/60 border border-white/[0.06] text-sm text-slate-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-medium transition-colors"
          >
            Save Profile
          </button>

          {!isGuest && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs font-medium transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
