import {
  DailyLog,
  FriendRecord,
  GiftCard,
  Habit,
  LeaderboardEntry,
  TransactionRecord,
  UserProfile,
} from '../types';
import { getDateKeyOffset, getTodayDateKey } from '../utils/habitMath';

export const GUEST_PROFILE: UserProfile = {
  userId: 'guest-preview',
  displayName: 'Alex Mercer (Demo)',
  email: 'preview@habitmint.app',
  photoUrl: null,
  pointsBalance: 3420,
  lifetimePoints: 4860,
  creditsBalance: 65,
  consecutiveStreakDays: 9,
  lastActiveStreakDate: getTodayDateKey(),
  premiumActive: true,
  halfPriceBrandId: 'uber-eats',
  equippedBadgeId: 'badge-obsidian-crown',
  equippedThemeId: 'obsidian-default',
  friendCode: 'HM-DEMO99',
  reminderTime: '20:00',
  remindersEnabled: false,
  streakFreezeCount: 2,
  phoneNumber: '+14155550199',
  studentEmail: 'alex.mercer@stanford.edu',
  studentTrialClaimed: true,
  linkedPrimaryEmail: 'preview@habitmint.app',
  referralCount: 2,
};

export const GUEST_HABITS: Habit[] = [
  {
    id: 'demo-h1',
    userId: 'guest-preview',
    title: 'Morning Zone 2 Run (30m)',
    category: 'FITNESS',
    tags: ['cardio', 'morning', 'endurance'],
    pointsReward: 35,
    streakCount: 9,
    totalCompletions: 28,
    lastCompletedDate: getTodayDateKey(),
  },
  {
    id: 'demo-h2',
    userId: 'guest-preview',
    title: '90-Min Deep Work Sprint',
    category: 'WORK',
    tags: ['focus', 'no-slack'],
    pointsReward: 40,
    streakCount: 7,
    totalCompletions: 22,
    lastCompletedDate: getTodayDateKey(),
  },
  {
    id: 'demo-h3',
    userId: 'guest-preview',
    title: 'Hydrate 2.5L + Electrolytes',
    category: 'HEALTH',
    tags: ['hydration', 'recovery'],
    pointsReward: 20,
    streakCount: 12,
    totalCompletions: 34,
    lastCompletedDate: getTodayDateKey(),
  },
  {
    id: 'demo-h4',
    userId: 'guest-preview',
    title: 'System Design Reading (25 pages)',
    category: 'STUDY',
    tags: ['reading', 'engineering'],
    pointsReward: 30,
    streakCount: 4,
    totalCompletions: 16,
    lastCompletedDate: getDateKeyOffset(1),
  },
  {
    id: 'demo-h5',
    userId: 'guest-preview',
    title: '12-Min Breathwork & Box Breathing',
    category: 'MINDFULNESS',
    tags: ['calm', 'evening'],
    pointsReward: 25,
    streakCount: 6,
    totalCompletions: 19,
    lastCompletedDate: getDateKeyOffset(1),
  },
  {
    id: 'demo-h6',
    userId: 'guest-preview',
    title: 'Zero Screens 45m Before Sleep',
    category: 'PERSONAL',
    tags: ['sleep', 'wind-down'],
    pointsReward: 30,
    streakCount: 5,
    totalCompletions: 15,
    lastCompletedDate: getDateKeyOffset(1),
  },
];

export const GUEST_DAILY_LOGS: DailyLog[] = Array.from({ length: 30 }, (_, idx) => {
  const daysAgo = 29 - idx;
  const date = getDateKeyOffset(daysAgo);
  const pattern = [4, 5, 3, 6, 5, 4, 2, 5, 6, 6, 4, 5, 3, 5, 6, 6, 4, 5, 5, 6, 4, 3, 5, 6, 6, 5, 4, 6, 5, 3];
  const completedCount = pattern[idx % pattern.length];
  const completedHabitIds = GUEST_HABITS.slice(0, completedCount).map((h) => h.id);
  const pointsEarned = completedCount * 68;
  return {
    id: date,
    userId: 'guest-preview',
    date,
    completedHabitIds,
    totalHabitsCount: GUEST_HABITS.length,
    pointsEarned,
  };
});

export const GUEST_GIFT_CARDS: GiftCard[] = [
  {
    id: 'demo-gc-1',
    userId: 'guest-preview',
    templateId: 'nike',
    brandName: 'Nike',
    brandCategory: 'Sport & Sneakers',
    dollarValue: 50,
    title: '$50 Nike Digital Card',
    code: 'NKE-9482-HM71-X402',
    tier: 'PRO +5%',
    initialCredits: 52.5,
    remainingCredits: 52.5,
    pointsSpent: 5000,
    status: 'ACTIVE',
  },
  {
    id: 'demo-gc-2',
    userId: 'guest-preview',
    templateId: 'spotify',
    brandName: 'Spotify',
    brandCategory: 'Apps & Streaming',
    dollarValue: 25,
    title: '$25 Spotify Premium Card',
    code: 'SPT-2219-HM04-8821',
    tier: 'STANDARD',
    initialCredits: 25,
    remainingCredits: 12.5,
    pointsSpent: 2500,
    status: 'ACTIVE',
  },
];

export const GUEST_TRANSACTIONS: TransactionRecord[] = [
  {
    id: 'demo-tx-1',
    userId: 'guest-preview',
    type: 'EARN',
    amount: 152,
    description: 'Completed 90-Min Deep Work Sprint (9d streak + Pro 2x)',
  },
  {
    id: 'demo-tx-2',
    userId: 'guest-preview',
    type: 'DONATION',
    amount: -2500,
    description: 'Donated $25 to OzHarvest (+5.00 credits back)',
  },
  {
    id: 'demo-tx-3',
    userId: 'guest-preview',
    type: 'REDEEM_CARD',
    amount: -5000,
    description: 'Minted $50 Nike Gift Card (+2.50 Pro bonus credits)',
  },
  {
    id: 'demo-tx-4',
    userId: 'guest-preview',
    type: 'BANK_TRANSFER',
    amount: -5000,
    description: 'Instant Cash Payout ••••4821 ($50)',
    receiptRef: 'HM-PAY-8F29A1C0',
  },
];

export const GUEST_FRIENDS: FriendRecord[] = [
  {
    id: 'demo-f1',
    userId: 'guest-preview',
    friendUid: 'demo-f1',
    displayName: 'Maya Lin',
    friendCode: 'HM-K94P2X',
  },
  {
    id: 'demo-f2',
    userId: 'guest-preview',
    friendUid: 'demo-f2',
    displayName: 'Jordan Vance',
    friendCode: 'HM-R71M8Q',
  },
];

export const GUEST_LEADERBOARD: LeaderboardEntry[] = [
  {
    userId: 'demo-f1',
    displayName: 'Maya Lin',
    xp: 6420,
    level: 33,
    consecutiveStreakDays: 21,
    equippedBadgeId: 'badge-molten-sovereign',
    premiumActive: true,
    friendCode: 'HM-K94P2X',
  },
  {
    userId: 'guest-preview',
    displayName: 'Alex Mercer (Demo)',
    xp: 4860,
    level: 25,
    consecutiveStreakDays: 9,
    equippedBadgeId: 'badge-obsidian-crown',
    premiumActive: true,
    friendCode: 'HM-DEMO99',
  },
  {
    userId: 'demo-f2',
    displayName: 'Jordan Vance',
    xp: 3910,
    level: 20,
    consecutiveStreakDays: 14,
    equippedBadgeId: 'badge-emerald-vanguard',
    premiumActive: false,
    friendCode: 'HM-R71M8Q',
  },
  {
    userId: 'demo-f3',
    displayName: 'Sora Takahashi',
    xp: 2740,
    level: 14,
    consecutiveStreakDays: 6,
    equippedBadgeId: null,
    premiumActive: false,
    friendCode: 'HM-T52W9N',
  },
];
