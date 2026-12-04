export type HabitCategory =
  | 'HEALTH'
  | 'WORK'
  | 'STUDY'
  | 'MINDFULNESS'
  | 'FITNESS'
  | 'PERSONAL'
  | 'WELLNESS'
  | 'FINANCE'
  | 'SOCIAL';

export type PrimaryHabitCategory =
  | 'HEALTH'
  | 'WORK'
  | 'STUDY'
  | 'MINDFULNESS'
  | 'FITNESS'
  | 'PERSONAL';

export type TransactionType =
  | 'EARN'
  | 'REDEEM_CARD'
  | 'SPEND_CARD'
  | 'BANK_TRANSFER'
  | 'DONATION'
  | 'REVERSAL';

export type BrandCategory =
  | 'Prepaid Cards'
  | 'Gaming'
  | 'Apps & Streaming'
  | 'Entertainment & Fun'
  | 'Groceries'
  | 'Department Stores'
  | 'Sport & Sneakers'
  | 'Tech & Lifestyle'
  | 'Dining & Delivery'
  | 'Donations & Charities';

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  photoUrl?: string | null;
  pointsBalance: number;
  lifetimePoints: number;
  creditsBalance: number;
  consecutiveStreakDays: number;
  lastActiveStreakDate?: string | null;
  premiumActive: boolean;
  halfPriceBrandId?: string | null;
  equippedBadgeId?: string | null;
  equippedThemeId?: string | null;
  friendCode: string;
  reminderTime?: string | null;
  remindersEnabled?: boolean;
  streakFreezeCount?: number;
  studentEmail?: string | null;
  studentTrialClaimed?: boolean;
  proExpiresAt?: string | null;
  phoneNumber?: string | null;
  linkedPrimaryEmail?: string | null;
  linkedPrimaryUid?: string | null;
  identityLinkHash?: string | null;
  referralCount?: number;
  referredByCode?: string | null;
  lastClaimedReferralId?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Habit {
  id: string;
  userId: string;
  title: string;
  category: HabitCategory;
  tags: string[];
  pointsReward: number;
  streakCount: number;
  totalCompletions: number;
  lastCompletedDate?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  completedHabitIds: string[];
  totalHabitsCount: number;
  pointsEarned: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GiftCard {
  id: string;
  userId: string;
  templateId: string;
  brandName: string;
  brandCategory: string;
  dollarValue: number;
  title: string;
  code: string;
  tier: string;
  initialCredits: number;
  remainingCredits: number;
  pointsSpent: number;
  status: 'ACTIVE' | 'DEPLETED';
  deliveredToEmail?: string | null;
  emailReceiptId?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UnlockedItem {
  id: string;
  userId: string;
  itemId: string;
  title: string;
  itemType: 'PLAYBOOK' | 'THEME' | 'BADGE';
  creditsSpent: number;
  giftCardId?: string | null;
  deliveredToEmail?: string | null;
  emailReceiptId?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IdentityLink {
  linkHash: string;
  primaryUid: string;
  primaryEmail: string;
  linkedUids: string[];
  linkedEmails: string[];
  studentTrialClaimed: boolean;
  proExpiresAt?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReferralClaim {
  id: string;
  refereeUid: string;
  refereeDisplayName: string;
  referrerUid: string;
  referralCode: string;
  rewardDays: number;
  claimedByReferrer: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  description: string;
  receiptRef?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendRecord {
  id: string;
  userId: string;
  friendUid: string;
  displayName: string;
  friendCode: string;
  photoUrl?: string | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  photoUrl?: string | null;
  xp: number;
  level: number;
  consecutiveStreakDays: number;
  equippedBadgeId?: string | null;
  premiumActive: boolean;
  friendCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BrandCatalogItem {
  id: string;
  name: string;
  category: BrandCategory;
  logoUrl: string;
  secondaryLogoUrl?: string;
  monogram: string;
  accentHex: string;
  description: string;
  isBankTransfer?: boolean;
  isCharity?: boolean;
  cashbackRate?: number;
}

export interface StoreCatalogItem {
  id: string;
  title: string;
  itemType: 'PLAYBOOK' | 'THEME' | 'BADGE';
  creditsCost: number;
  description: string;
  imageUrl?: string;
  themeId?: string;
  badgeIcon?: string;
  playbookSteps?: string[];
}

export interface AiSuggestedHabit {
  title: string;
  category: PrimaryHabitCategory;
  tags: string[];
  pointsReward: number;
  rationale: string;
}

export type AppView =
  | 'dashboard'
  | 'analytics'
  | 'vault'
  | 'store'
  | 'leaderboard'
  | 'planner'
  | 'settings';
