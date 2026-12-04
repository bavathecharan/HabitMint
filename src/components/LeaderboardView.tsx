import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Crown, Gem, ShieldCheck, Trophy, UserPlus, UserMinus } from 'lucide-react';
import { FriendRecord, LeaderboardEntry, UserProfile } from '../types';
import { calculateLevelProgress } from '../utils/habitMath';

interface LeaderboardViewProps {
  profile: UserProfile;
  entries: LeaderboardEntry[];
  friends: FriendRecord[];
  isGuest: boolean;
  onRequireAuth: () => void;
  onAddFriendByCode: (friendCode: string) => Promise<void>;
  onRemoveFriend: (friendUid: string) => Promise<void>;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  profile,
  entries,
  friends,
  isGuest,
  onRequireAuth,
  onAddFriendByCode,
  onRemoveFriend,
}) => {
  const [tab, setTab] = useState<'global' | 'friends'>('global');
  const [codeInput, setCodeInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const friendUids = useMemo(() => new Set(friends.map((f) => f.friendUid)), [friends]);

  const rankedEntries = useMemo(() => {
    const base =
      tab === 'global'
        ? entries
        : entries.filter((e) => e.userId === profile.userId || friendUids.has(e.userId));
    return [...base].sort((a, b) => b.xp - a.xp);
  }, [entries, tab, friendUids, profile.userId]);

  const myProgress = calculateLevelProgress(profile.lifetimePoints);

  const handleCopyMyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.friendCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      onRequireAuth();
      return;
    }
    const clean = codeInput.trim().toUpperCase();
    if (!/^HM-[A-Z0-9]{6}$/.test(clean)) {
      setStatusMessage({ ok: false, text: 'Enter a valid friend code (e.g., HM-K94P2X).' });
      return;
    }
    setAdding(true);
    setStatusMessage(null);
    try {
      await onAddFriendByCode(clean);
      setCodeInput('');
      setStatusMessage({ ok: true, text: `Added friend ${clean} to your circle.` });
    } catch (err) {
      setStatusMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to add friend.',
      });
    } finally {
      setAdding(false);
    }
  };

  const renderBadge = (badgeId?: string | null) => {
    if (badgeId === 'badge-obsidian-crown') return <Crown className="w-3.5 h-3.5 text-[#F59E0B]" />;
    if (badgeId === 'badge-emerald-vanguard') {
      return <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />;
    }
    if (badgeId === 'badge-molten-sovereign') return <Gem className="w-3.5 h-3.5 text-[#8B5CF6]" />;
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Level Progress & Friend Code Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">Your XP Standing</div>
              <div className="text-xl font-semibold text-[#F1F5F9] font-display mt-0.5 tabular-nums">
                Level {myProgress.level} · {profile.lifetimePoints.toLocaleString()} XP
              </div>
            </div>
            <Trophy className="w-5 h-5 text-[#F59E0B]" />
          </div>
          <div className="w-full h-2 bg-[#0B0D11] rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-[#8B5CF6]"
              initial={{ width: 0 }}
              animate={{ width: `${myProgress.progressPercent}%` }}
              transition={{ duration: 0.25 }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
            <span>{myProgress.currentLevelXp} / 200 XP to next level</span>
            <span>Level = floor(XP / 200) + 1</span>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Shareable Friend Code</span>
            <button
              type="button"
              onClick={handleCopyMyCode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B0D11] border border-white/10 text-xs font-mono text-[#F59E0B]"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
              {profile.friendCode}
            </button>
          </div>
          <form onSubmit={handleAddFriend} className="flex gap-2">
            <input
              type="text"
              value={codeInput}
              maxLength={12}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="HM-XXXXXX"
              className="flex-1 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs font-mono text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#8B5CF6]"
            />
            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-medium whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {adding ? 'Adding...' : 'Add Friend'}
            </button>
          </form>
          {statusMessage && (
            <p className={`text-xs ${statusMessage.ok ? 'text-[#10B981]' : 'text-rose-400'}`}>
              {statusMessage.text}
            </p>
          )}
        </div>
      </div>

      {/* Leaderboard Table */}
      <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-white/[0.08] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('global')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === 'global' ? 'bg-[#8B5CF6] text-white' : 'text-slate-400 hover:text-[#F1F5F9]'
              }`}
            >
              Global Top XP
            </button>
            <button
              type="button"
              onClick={() => setTab('friends')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                tab === 'friends' ? 'bg-[#8B5CF6] text-white' : 'text-slate-400 hover:text-[#F1F5F9]'
              }`}
            >
              Friends ({friends.length})
            </button>
          </div>
          <span className="text-xs text-slate-400">{rankedEntries.length} ranked members</span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {rankedEntries.map((entry, idx) => {
            const rank = idx + 1;
            const isTopGold = rank === 1;
            const isTopViolet = rank === 2 || rank === 3;
            const isMe = entry.userId === profile.userId;
            const isFriend = friendUids.has(entry.userId);

            return (
              <motion.div
                key={entry.userId}
                layout
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                className={`py-3 px-2 rounded-lg flex items-center justify-between gap-4 transition-colors ${
                  isMe ? 'bg-[#8B5CF6]/10' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-semibold tabular-nums shrink-0 ${
                      isTopGold
                        ? 'bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/50'
                        : isTopViolet
                          ? 'bg-[#8B5CF6]/20 text-[#8B5CF6] border border-[#8B5CF6]/50'
                          : 'bg-[#0B0D11] text-slate-400 border border-white/[0.06]'
                    }`}
                  >
                    #{rank}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#F1F5F9] truncate">
                        {entry.displayName}
                      </span>
                      {renderBadge(entry.equippedBadgeId)}
                    </div>
                    <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                      Level {entry.level} · {entry.consecutiveStreakDays}d streak · {entry.friendCode}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right tabular-nums">
                    <div
                      className={`text-sm font-mono font-semibold ${
                        isTopGold ? 'text-[#F59E0B]' : 'text-[#F1F5F9]'
                      }`}
                    >
                      {entry.xp.toLocaleString()} XP
                    </div>
                  </div>
                  {isFriend && !isGuest && (
                    <button
                      type="button"
                      onClick={() => onRemoveFriend(entry.userId)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-white/5"
                      title="Remove friend"
                      aria-label={`Remove ${entry.displayName}`}
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
