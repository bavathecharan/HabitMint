import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  BarChart3,
  CheckCircle2,
  CheckSquare,
  Crown,
  Gift,
  Leaf,
  LogIn,
  Settings,
  ShoppingBag,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  AppView,
  DailyLog,
  FriendRecord,
  GiftCard,
  Habit,
  IdentityLink,
  LeaderboardEntry,
  PrimaryHabitCategory,
  ReferralClaim,
  TransactionRecord,
  UnlockedItem,
  UserProfile,
} from './types';
import {
  GUEST_DAILY_LOGS,
  GUEST_FRIENDS,
  GUEST_GIFT_CARDS,
  GUEST_HABITS,
  GUEST_LEADERBOARD,
  GUEST_PROFILE,
  GUEST_TRANSACTIONS,
} from './data/guestDemo';
import {
  addFriendByCode,
  applyReferralCode,
  callAiHabitPlanner,
  claimReferralProReward,
  claimStudentProTrial,
  createHabit,
  createHabitsBatch,
  deleteHabit,
  ensureUserProfile,
  equipBadge,
  equipTheme,
  linkPhoneNumber,
  processEphemeralBankPayout,
  redeemBrandOrCharity,
  removeFriend,
  saveReminderSchedule,
  saveUserDisplayName,
  setHalfPriceBrand,
  setProMembership,
  toggleHabitCompletion,
  unlockRewardStoreItem,
  updateHabit,
} from './services/habitService';
import { calculateHabitReward, getTodayDateKey } from './utils/habitMath';
import { DashboardView } from './components/DashboardView';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { MintLogo } from './components/MintLogo';

const VaultView = lazy(() =>
  import('./components/VaultView').then((m) => ({ default: m.VaultView }))
);
const StoreView = lazy(() =>
  import('./components/StoreView').then((m) => ({ default: m.StoreView }))
);
const LeaderboardView = lazy(() =>
  import('./components/LeaderboardView').then((m) => ({ default: m.LeaderboardView }))
);
const PlannerView = lazy(() =>
  import('./components/PlannerView').then((m) => ({ default: m.PlannerView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const NAV_ITEMS: { id: AppView; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Habits', shortLabel: 'Habits', icon: CheckSquare },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Charts', icon: BarChart3 },
  { id: 'vault', label: 'Gift Card Vault', shortLabel: 'Vault', icon: Gift },
  { id: 'store', label: 'Reward Store', shortLabel: 'Store', icon: ShoppingBag },
  { id: 'leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Trophy },
  { id: 'planner', label: 'Minty & Pro', shortLabel: 'Minty', icon: Leaf },
  { id: 'settings', label: 'Reminders & Profile', shortLabel: 'Settings', icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [unlockedItems, setUnlockedItems] = useState<UnlockedItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [identityLink, setIdentityLink] = useState<IdentityLink | null>(null);
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    const raw = new URLSearchParams(window.location.search).get('ref');
    return raw && /^HM-[A-Z0-9]{6}$/i.test(raw.trim()) ? raw.trim().toUpperCase() : '';
  });

  const lastNotifiedDateRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const claimingRefsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Register Service Worker for Web Notifications
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setGuestMode(false);
        setAuthModalOpen(false);
        setProfileReadyUid(null);
        try {
          const ensured = await ensureUserProfile(user);
          setProfile(ensured);
          setProfileReadyUid(user.uid);
        } catch (err) {
          console.error('Failed to ensure user profile:', err);
        }
      } else {
        setProfileReadyUid(null);
        setProfile(null);
        setHabits([]);
        setDailyLogs([]);
        setGiftCards([]);
        setUnlockedItems([]);
        setTransactions([]);
        setFriends([]);
        setLeaderboard([]);
        setIdentityLink(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Firestore real-time listeners (strictly gated on authenticated user & initialized profile)
  useEffect(() => {
    if (!authReady || !firebaseUser || profileReadyUid !== firebaseUser.uid) return;
    const uid = firebaseUser.uid;

    const toMillis = (val: unknown): number => {
      if (!val) return 0;
      if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
        return (val as { toMillis: () => number }).toMillis();
      }
      if (typeof (val as { seconds?: number }).seconds === 'number') {
        return (val as { seconds: number }).seconds * 1000;
      }
      if (typeof val === 'string') {
        const ms = Date.parse(val);
        return Number.isFinite(ms) ? ms : 0;
      }
      return 0;
    };

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubHabits = onSnapshot(
      query(collection(db, 'users', uid, 'habits'), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Habit, 'id'>), id: d.id }));
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setHabits(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/habits`)
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'users', uid, 'dailyLogs'), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<DailyLog, 'id'>), id: d.id }));
        list.sort((a, b) => b.date.localeCompare(a.date));
        setDailyLogs(list.slice(0, 35));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/dailyLogs`)
    );

    const unsubCards = onSnapshot(
      query(collection(db, 'users', uid, 'giftCards'), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as Omit<GiftCard, 'id'>), id: d.id }));
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setGiftCards(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/giftCards`)
    );

    const unsubUnlocked = onSnapshot(
      query(collection(db, 'users', uid, 'unlockedItems'), where('userId', '==', uid)),
      (snap) => {
        setUnlockedItems(
          snap.docs.map((d) => ({ ...(d.data() as Omit<UnlockedItem, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/unlockedItems`)
    );

    const unsubTx = onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), where('userId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<TransactionRecord, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setTransactions(list.slice(0, 30));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`)
    );

    const unsubFriends = onSnapshot(
      query(collection(db, 'users', uid, 'friends'), where('userId', '==', uid)),
      (snap) => {
        setFriends(
          snap.docs.map((d) => ({ ...(d.data() as Omit<FriendRecord, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/friends`)
    );

    const unsubLeaderboard = onSnapshot(
      query(collection(db, 'leaderboard'), orderBy('xp', 'desc'), limit(50)),
      (snap) => {
        setLeaderboard(snap.docs.map((d) => d.data() as LeaderboardEntry));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'leaderboard')
    );

    const unsubReferrals = onSnapshot(
      query(collection(db, 'referrals'), where('referrerUid', '==', uid)),
      (snap) => {
        snap.docs.forEach((d) => {
          const refData = d.data() as Omit<ReferralClaim, 'id'>;
          if (refData.claimedByReferrer) return;
          if (claimingRefsRef.current.has(d.id)) return;
          claimingRefsRef.current.add(d.id);
          void claimReferralProReward(uid, refData.refereeUid, refData.refereeDisplayName)
            .then((res) => {
              if (res.claimed) {
                showToast(
                  `Referral bonus! +60 days of HabitMint Pro free for referring ${refData.refereeDisplayName}.`
                );
              }
            })
            .catch((err) => {
              claimingRefsRef.current.delete(d.id);
              console.error('Referral claim skipped:', err);
            });
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'referrals')
    );

    return () => {
      unsubUser();
      unsubHabits();
      unsubLogs();
      unsubCards();
      unsubUnlocked();
      unsubTx();
      unsubFriends();
      unsubLeaderboard();
      unsubReferrals();
    };
  }, [authReady, firebaseUser, profileReadyUid, showToast]);

  // Listen to linked multi-email identity doc when present
  useEffect(() => {
    if (!firebaseUser || !profile?.identityLinkHash) {
      setIdentityLink(null);
      return;
    }
    const linkHash = profile.identityLinkHash;
    const unsubLink = onSnapshot(
      doc(db, 'identityLinks', linkHash),
      (snap) => {
        setIdentityLink(snap.exists() ? (snap.data() as IdentityLink) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `identityLinks/${linkHash}`)
    );
    return () => unsubLink();
  }, [firebaseUser, profile?.identityLinkHash]);

  // Apply equipped theme to root element
  const activeProfile = useMemo(() => {
    if (firebaseUser && profile) return profile;
    return GUEST_PROFILE;
  }, [firebaseUser, profile]);

  useEffect(() => {
    const theme = activeProfile.equippedThemeId || 'obsidian-default';
    document.documentElement.setAttribute('data-theme', theme);
  }, [activeProfile.equippedThemeId]);

  // Escape key closes sign-in prompt modal
  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen]);

  // Daily reminder checker while app is open
  useEffect(() => {
    if (!firebaseUser || !profile?.remindersEnabled || !profile?.reminderTime) return;
    const interval = setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const today = getTodayDateKey(now);
      if (hhmm === profile.reminderTime && lastNotifiedDateRef.current !== today) {
        const remaining = habits.filter((h) => h.lastCompletedDate !== today);
        if (remaining.length > 0 && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          lastNotifiedDateRef.current = today;
          const body = `You have ${remaining.length} incomplete habit${remaining.length > 1 ? 's' : ''} left today.`;
          if ('serviceWorker' in navigator) {
            navigator.serviceWorker.ready
              .then((reg) => {
                reg.active?.postMessage({
                  type: 'SHOW_HABIT_REMINDER',
                  title: 'HabitMint Daily Reminder',
                  body,
                });
              })
              .catch(() => {
                new Notification('HabitMint Daily Reminder', { body });
              });
          } else {
            new Notification('HabitMint Daily Reminder', { body });
          }
        }
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [firebaseUser, profile, habits]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setGuestMode(false);
    setActiveView('dashboard');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0D11] text-[#F1F5F9] flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-sm text-slate-400 font-display"
        >
          Loading HabitMint...
        </motion.div>
      </div>
    );
  }

  // Gate screen when neither signed in nor in Guest Preview
  if (!firebaseUser && !guestMode) {
    return (
      <div className="min-h-screen bg-[#0B0D11] text-[#F1F5F9] flex items-center justify-center p-6 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full bg-[#8B5CF6]/10 blur-3xl"
        />
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative max-w-3xl w-full bg-[#151922] border border-white/[0.08] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch shadow-2xl"
        >
          <div className="md:col-span-5 relative min-h-[220px] bg-[#0B0D11]">
            <img
              src="/src/assets/images/habitmint_pro_banner_1796257847595.jpg"
              alt="HabitMint obsidian and emerald emblem"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11]/90 via-[#0B0D11]/30 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5">
              <div className="flex items-center gap-2.5">
                <MintLogo size="md" />
                <div className="text-2xl font-bold font-display text-[#F1F5F9]">HabitMint</div>
              </div>
              <p className="text-xs text-slate-300 mt-1.5">
                Turn daily discipline into real gift cards, charity impact, and cash payouts.
              </p>
            </div>
          </div>

          <div className="md:col-span-7 p-7 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <h1 className="text-2xl font-bold font-display text-[#F1F5F9] leading-tight">
                Precision Habit Tracking &amp; Rewards Vault
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                Sign in with Google to initialize your zero-balance account, build streaks with
                +0.1x daily multipliers, and redeem across 88 global brands or instant cash payouts.
                University students get 1 month of Pro free.
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs text-slate-300">
                <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3">
                  <div className="text-[#10B981] font-semibold">Streak Multipliers</div>
                  <div className="text-slate-400 mt-0.5">+0.1x per consecutive day</div>
                </div>
                <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3">
                  <div className="text-[#F59E0B] font-semibold">$5–$500 Vault</div>
                  <div className="text-slate-400 mt-0.5">Gift cards, charities &amp; cash</div>
                </div>
              </div>
            </div>

            {authError && (
              <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg p-3">
                {authError}
              </div>
            )}

            <div className="space-y-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={signingIn}
                onClick={handleGoogleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {signingIn ? 'Signing in...' : 'Sign in with Google'}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setGuestMode(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B0D11] border border-white/10 hover:border-white/25 text-slate-200 text-sm font-medium transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#10B981]" />
                Enter Guest Preview (Read-Only Demo)
              </motion.button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  const isGuest = !firebaseUser;
  const displayedHabits = isGuest ? GUEST_HABITS : habits;
  const displayedLogs = isGuest ? GUEST_DAILY_LOGS : dailyLogs;
  const displayedCards = isGuest ? GUEST_GIFT_CARDS : giftCards;
  const displayedTransactions = isGuest ? GUEST_TRANSACTIONS : transactions;
  const displayedFriends = isGuest ? GUEST_FRIENDS : friends;
  const displayedLeaderboard = isGuest ? GUEST_LEADERBOARD : leaderboard;

  return (
    <div className="min-h-screen bg-[var(--hm-bg)] text-[#F1F5F9] flex relative">
      {/* Subtle Ambient Background Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-[900px] h-[340px] rounded-full bg-[#8B5CF6]/[0.05] blur-3xl z-0"
      />

      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[var(--hm-surface)] border-r border-[var(--hm-border)] p-4 justify-between z-30">
        <div className="space-y-6">
          <div className="px-2 pt-1 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <MintLogo size="sm" />
              <span className="text-xl font-bold font-display tracking-tight text-[#F1F5F9]">
                HabitMint
              </span>
            </div>
            {activeProfile.premiumActive && (
              <Crown className="w-4 h-4 text-[#F59E0B]" aria-label="HabitMint Pro" />
            )}
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#F1F5F9]'
                      : 'text-slate-400 hover:text-[#F1F5F9] hover:bg-white/[0.04]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#8B5CF6]/20 border border-[#8B5CF6]/40"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#8B5CF6]' : ''
                    }`}
                  />
                  <span className="relative z-10 truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--hm-border)]">
          <div className="px-2">
            <div className="text-xs font-medium text-[#F1F5F9] truncate">
              {activeProfile.displayName}
            </div>
            <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
              {activeProfile.pointsBalance.toLocaleString()} pts · ${activeProfile.creditsBalance.toFixed(2)}
            </div>
          </div>

          {isGuest ? (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-semibold transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="w-full text-left px-2 py-1.5 text-xs text-slate-400 hover:text-[#F1F5F9] font-mono"
            >
              Code: {activeProfile.friendCode}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-8">
        {/* Top Bar (3-zone clean contract) */}
        <header className="sticky top-0 z-20 bg-[var(--hm-bg)]/90 backdrop-blur-md border-b border-[var(--hm-border)] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <MintLogo size="xs" className="lg:hidden" />
            <span className="lg:hidden text-base font-bold font-display text-[#F1F5F9] whitespace-nowrap">
              HabitMint
            </span>
            <span className="hidden lg:inline text-sm font-medium text-slate-300 whitespace-nowrap">
              {NAV_ITEMS.find((n) => n.id === activeView)?.label}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs tabular-nums whitespace-nowrap shrink-0">
            {isGuest && (
              <span className="text-slate-400 hidden sm:inline">Guest Preview (Read-Only)</span>
            )}
            <span className="font-mono text-[#10B981]">
              {activeProfile.consecutiveStreakDays}d streak
            </span>
            <span className="font-mono text-[#F59E0B]">
              {activeProfile.pointsBalance.toLocaleString()} pts
            </span>
            {isGuest && (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="px-3 py-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-medium transition-colors"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1360px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              <Suspense
                fallback={
                  <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-8 text-sm text-slate-400">
                    Loading view...
                  </div>
                }
              >
              {activeView === 'dashboard' && (
                <DashboardView
                  profile={activeProfile}
                  habits={displayedHabits}
                  dailyLogs={displayedLogs}
                  isGuest={isGuest}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onCreateHabit={async (data) => {
                    if (!firebaseUser) return;
                    await createHabit(firebaseUser.uid, data);
                    showToast(`Created habit "${data.title}"`);
                  }}
                  onUpdateHabit={async (habitId, data) => {
                    if (!firebaseUser) return;
                    await updateHabit(firebaseUser.uid, habitId, data);
                    showToast('Habit updated');
                  }}
                  onDeleteHabit={async (habitId) => {
                    if (!firebaseUser) return;
                    await deleteHabit(firebaseUser.uid, habitId);
                    showToast('Habit removed');
                  }}
                  onToggleHabit={async (habit) => {
                    if (!firebaseUser) return;
                    const todayKey = getTodayDateKey();
                    const wasDone = habit.lastCompletedDate === todayKey;
                    await toggleHabitCompletion(firebaseUser.uid, habit, habits.length);
                    if (wasDone) {
                      showToast(`Undid "${habit.title}"`);
                    } else {
                      const reward = calculateHabitReward(
                        habit.pointsReward,
                        Math.max(1, activeProfile.consecutiveStreakDays),
                        activeProfile.premiumActive
                      );
                      showToast(`+${reward.totalPoints} pts minted for "${habit.title}"`);
                    }
                  }}
                  onOpenAnalytics={() => setActiveView('analytics')}
                />
              )}

              {activeView === 'analytics' && (
                <AnalyticsCharts
                  dailyLogs={displayedLogs}
                  totalHabitsCount={displayedHabits.length}
                />
              )}

              {activeView === 'vault' && (
                <VaultView
                  profile={activeProfile}
                  giftCards={displayedCards}
                  transactions={displayedTransactions}
                  isGuest={isGuest}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onRedeemBrand={async (brand, dollarValue) => {
                    if (!firebaseUser) throw new Error('Sign in required.');
                    const card = await redeemBrandOrCharity(firebaseUser.uid, brand, dollarValue);
                    const sentEmail = card.deliveredToEmail || activeProfile.linkedPrimaryEmail || activeProfile.email;
                    showToast(
                      brand.isCharity
                        ? `Donated $${dollarValue} to ${brand.name} · Receipt sent to ${sentEmail}`
                        : `Minted $${dollarValue} ${brand.name} card · Sent to ${sentEmail}`
                    );
                    return card;
                  }}
                  onDirectBankPayout={async (payload) => {
                    if (!firebaseUser) throw new Error('Sign in required.');
                    const res = await processEphemeralBankPayout(
                      firebaseUser.uid,
                      payload,
                      activeProfile.pointsBalance
                    );
                    showToast(`Dispatched $${res.amountDollars} cash payout (${res.receiptRef})`);
                    return res;
                  }}
                />
              )}

              {activeView === 'store' && (
                <StoreView
                  profile={activeProfile}
                  unlockedItems={unlockedItems}
                  isGuest={isGuest}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onUnlockItem={async (item) => {
                    if (!firebaseUser) return;
                    const receipt = await unlockRewardStoreItem(firebaseUser.uid, item);
                    showToast(`Unlocked ${item.title} · Sent to ${receipt.deliveredToEmail}`);
                  }}
                  onEquipTheme={async (themeId) => {
                    if (!firebaseUser) return;
                    await equipTheme(firebaseUser.uid, themeId);
                    showToast('App theme applied');
                  }}
                  onEquipBadge={async (badgeId) => {
                    if (!firebaseUser) return;
                    await equipBadge(firebaseUser.uid, badgeId);
                    showToast('Profile badge equipped');
                  }}
                />
              )}

              {activeView === 'leaderboard' && (
                <LeaderboardView
                  profile={activeProfile}
                  entries={displayedLeaderboard}
                  friends={displayedFriends}
                  isGuest={isGuest}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onAddFriendByCode={async (code) => {
                    if (!firebaseUser) return;
                    await addFriendByCode(firebaseUser.uid, code);
                    showToast(`Added friend ${code}`);
                  }}
                  onRemoveFriend={async (friendUid) => {
                    if (!firebaseUser) return;
                    await removeFriend(firebaseUser.uid, friendUid);
                    showToast('Removed friend');
                  }}
                />
              )}

              {activeView === 'planner' && (
                <PlannerView
                  profile={activeProfile}
                  habits={displayedHabits}
                  isGuest={isGuest}
                  pendingReferralCode={pendingReferralCode}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onTogglePro={async (active) => {
                    if (!firebaseUser) return;
                    await setProMembership(firebaseUser.uid, active);
                    showToast(active ? 'HabitMint Pro activated' : 'HabitMint Pro paused');
                  }}
                  onClaimStudentPro={async (email) => {
                    if (!firebaseUser) throw new Error('Sign in required.');
                    const res = await claimStudentProTrial(firebaseUser.uid, email);
                    showToast(
                      res.linkedToExisting && res.linkedPrimaryEmail
                        ? `Linked with ${res.linkedPrimaryEmail}`
                        : '1-Month Student Pro activated!'
                    );
                    return res;
                  }}
                  onApplyReferralCode={async (code) => {
                    if (!firebaseUser) throw new Error('Sign in required.');
                    const res = await applyReferralCode(
                      firebaseUser.uid,
                      code,
                      activeProfile.displayName
                    );
                    setPendingReferralCode('');
                    showToast(`Referral ${res.referralCode} linked! ${res.referrerName} earned 60 days Pro.`);
                    return res;
                  }}
                  onSelectHalfPriceBrand={async (brandId) => {
                    if (!firebaseUser) return;
                    await setHalfPriceBrand(firebaseUser.uid, brandId);
                    showToast('Updated 50% off Pro brand');
                  }}
                  onSendPlannerMessage={async (msgs) => {
                    return callAiHabitPlanner(msgs, displayedHabits, activeProfile.premiumActive);
                  }}
                  onApplyHabits={async (items: Array<{
                    title: string;
                    category: PrimaryHabitCategory;
                    tags: string[];
                    pointsReward: number;
                  }>) => {
                    if (!firebaseUser) return;
                    await createHabitsBatch(firebaseUser.uid, items);
                    showToast(`Added ${items.length} habit${items.length > 1 ? 's' : ''} to your tracker`);
                  }}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  profile={activeProfile}
                  habits={displayedHabits}
                  identityLink={identityLink}
                  isGuest={isGuest}
                  pendingReferralCode={pendingReferralCode}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onSaveReminders={async (time, enabled) => {
                    if (!firebaseUser) return;
                    await saveReminderSchedule(firebaseUser.uid, time, enabled);
                    showToast(enabled ? `Reminders set for ${time}` : 'Reminders paused');
                  }}
                  onUpdateDisplayName={async (name) => {
                    if (!firebaseUser) return;
                    await saveUserDisplayName(firebaseUser.uid, name);
                    showToast('Display name saved');
                  }}
                  onLinkPhoneNumber={async (phone) => {
                    if (!firebaseUser) throw new Error('Sign in required.');
                    const res = await linkPhoneNumber(firebaseUser.uid, phone);
                    showToast(
                      res.linkedToExisting && res.linkedPrimaryEmail
                        ? `Phone linked · Unified with ${res.linkedPrimaryEmail}`
                        : `Linked phone ${res.normalizedPhone}`
                    );
                    return res;
                  }}
                  onApplyReferralCode={async (code) => {
                    if (!firebaseUser) throw new Error('Sign in required.');
                    const res = await applyReferralCode(
                      firebaseUser.uid,
                      code,
                      activeProfile.displayName
                    );
                    setPendingReferralCode('');
                    showToast(`Referral ${res.referralCode} linked! ${res.referrerName} earned 60 days Pro.`);
                    return res;
                  }}
                  onOpenStudentPro={() => setActiveView('planner')}
                  onSignOut={handleSignOut}
                />
              )}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--hm-surface)]/95 backdrop-blur-md border-t border-[var(--hm-border)] flex items-center justify-around px-1 py-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`relative flex flex-col items-center justify-center min-w-[44px] py-1 px-1.5 rounded-lg text-[10px] font-medium transition-colors ${
                isActive ? 'text-[#8B5CF6]' : 'text-slate-400'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-active-indicator"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute top-0 inset-x-2 h-0.5 rounded-full bg-[#8B5CF6]"
                />
              )}
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-[52px]">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 bg-[#151922] border border-[#10B981]/40 text-[#F1F5F9] text-xs font-medium px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sign-In Prompt Modal (triggered from Guest Preview writes) */}
      <AnimatePresence>
        {authModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setAuthModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md bg-[#151922] border border-white/10 rounded-xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#F1F5F9] font-display">
                  Sign in to Save Progress
                </h3>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#F1F5F9]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Guest Preview is read-only. Sign in with Google to start with a clean account (0 points,
                0 XP, 0 credits, 0 streak) and sync your habits, vault cards, and leaderboard rank.
              </p>
              {authError && (
                <p className="text-xs text-rose-400">{authError}</p>
              )}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:text-[#F1F5F9]"
                >
                  Continue Preview
                </button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={signingIn}
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-semibold transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  {signingIn ? 'Signing in...' : 'Sign in with Google'}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
