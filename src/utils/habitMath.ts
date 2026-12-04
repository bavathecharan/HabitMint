import { HabitCategory, PrimaryHabitCategory } from '../types';

export const POINTS_PER_DOLLAR = 100;

export const PRIMARY_CATEGORIES: { id: PrimaryHabitCategory; label: string; color: string }[] = [
  { id: 'HEALTH', label: 'Health', color: '#10B981' },
  { id: 'WORK', label: 'Work', color: '#8B5CF6' },
  { id: 'STUDY', label: 'Study', color: '#38BDF8' },
  { id: 'MINDFULNESS', label: 'Mindfulness', color: '#A78BFA' },
  { id: 'FITNESS', label: 'Fitness', color: '#34D399' },
  { id: 'PERSONAL', label: 'Personal', color: '#F59E0B' },
];

export function normalizeCategory(cat: HabitCategory): PrimaryHabitCategory {
  if (cat === 'WELLNESS') return 'MINDFULNESS';
  if (cat === 'FINANCE') return 'WORK';
  if (cat === 'SOCIAL') return 'PERSONAL';
  return cat;
}

export function getCategoryLabel(cat: HabitCategory): string {
  const norm = normalizeCategory(cat);
  return PRIMARY_CATEGORIES.find((c) => c.id === norm)?.label ?? 'Personal';
}

export function getTodayDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayDateKey(date = new Date()): string {
  const d = new Date(date);
  d.setDate(d.getDate() - 1);
  return getTodayDateKey(d);
}

export function getDateKeyOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getTodayDateKey(d);
}

/**
 * Award streak bonus points equal to 0.1x per consecutive streak day on top of base reward
 * (e.g., Day 2 = +0.2x bonus => 1.2x multiplier).
 * HabitMint Pro applies an additional 2x multiplier stacked on top.
 */
export function calculateHabitReward(
  basePoints: number,
  consecutiveStreakDays: number,
  premiumActive: boolean
): {
  totalPoints: number;
  streakMultiplier: number;
  proMultiplier: number;
  streakBonusPoints: number;
} {
  const effectiveStreak = Math.max(0, consecutiveStreakDays);
  const streakMultiplier = Number((1 + effectiveStreak * 0.1).toFixed(2));
  const proMultiplier = premiumActive ? 2 : 1;
  const withStreak = Math.round(basePoints * streakMultiplier);
  const totalPoints = Math.round(basePoints * streakMultiplier * proMultiplier);
  const streakBonusPoints = Math.max(0, withStreak - basePoints);
  return {
    totalPoints,
    streakMultiplier,
    proMultiplier,
    streakBonusPoints,
  };
}

export function calculateLevel(xp: number): number {
  return Math.floor(Math.max(0, xp) / 200) + 1;
}

export function calculateLevelProgress(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  const safeXp = Math.max(0, xp);
  const level = calculateLevel(safeXp);
  const currentLevelXp = safeXp % 200;
  return {
    level,
    currentLevelXp,
    nextLevelXp: 200,
    progressPercent: Math.min(100, Math.round((currentLevelXp / 200) * 100)),
  };
}

export function calculateBrandPointsCost(
  dollarValue: number,
  brandId: string,
  premiumActive: boolean,
  halfPriceBrandId?: string | null
): number {
  const baseCost = Math.round(dollarValue * POINTS_PER_DOLLAR);
  if (premiumActive && halfPriceBrandId === brandId) {
    return Math.round(baseCost * 0.5);
  }
  return baseCost;
}

export function calculateGiftCardCreditsAwarded(
  dollarValue: number,
  premiumActive: boolean,
  isCharity = false
): number {
  if (isCharity) {
    // Charities return 20% of donation value as credits back
    return Number((dollarValue * 0.2).toFixed(2));
  }
  // Standard gift card adds dollarValue credits, plus +5% bonus credits for HabitMint Pro
  const bonus = premiumActive ? dollarValue * 0.05 : 0;
  return Number((dollarValue + bonus).toFixed(2));
}

export function calculateStoreItemCost(baseCredits: number, premiumActive: boolean): number {
  if (premiumActive) {
    return Number((baseCredits * 0.7).toFixed(2)); // 30% Pro discount
  }
  return baseCredits;
}

export function generateFriendCode(seedUid?: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  if (seedUid && seedUid.length >= 6) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      const charCode = seedUid.charCodeAt((i * 3) % seedUid.length);
      code += chars[charCode % chars.length];
    }
    return `HM-${code}`;
  }
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `HM-${code}`;
}
