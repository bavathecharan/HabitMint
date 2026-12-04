import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AiSuggestedHabit,
  BrandCatalogItem,
  DailyLog,
  GiftCard,
  Habit,
  PrimaryHabitCategory,
  StoreCatalogItem,
  UserProfile,
} from '../types';
import {
  calculateBrandPointsCost,
  calculateGiftCardCreditsAwarded,
  calculateHabitReward,
  calculateLevel,
  calculateStoreItemCost,
  generateFriendCode,
  getTodayDateKey,
  getYesterdayDateKey,
} from '../utils/habitMath';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function ensureUserProfile(firebaseUser: FirebaseUser): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      const expiryMs = existing.proExpiresAt ? Date.parse(existing.proExpiresAt) : NaN;
      if (existing.premiumActive && Number.isFinite(expiryMs) && expiryMs <= Date.now()) {
        const expireBatch = writeBatch(db);
        expireBatch.update(userRef, {
          premiumActive: false,
          streakFreezeCount: 0,
          updatedAt: serverTimestamp(),
        });
        expireBatch.update(lbRef, {
          premiumActive: false,
          updatedAt: serverTimestamp(),
        });
        await expireBatch.commit();
        return {
          ...existing,
          premiumActive: false,
          streakFreezeCount: 0,
        };
      }
      return existing;
    }

    const friendCode = generateFriendCode(uid);
    const displayName = (firebaseUser.displayName || 'HabitMint Member').slice(0, 80);
    const email = (firebaseUser.email || '').slice(0, 160);
    const photoUrl = firebaseUser.photoURL ? firebaseUser.photoURL.slice(0, 512) : null;

    const newProfilePayload = {
      userId: uid,
      displayName,
      email,
      photoUrl,
      pointsBalance: 0,
      lifetimePoints: 0,
      creditsBalance: 0,
      consecutiveStreakDays: 0,
      lastActiveStreakDate: null,
      premiumActive: false,
      halfPriceBrandId: null,
      equippedBadgeId: null,
      equippedThemeId: 'obsidian-default',
      friendCode,
      reminderTime: '20:00',
      remindersEnabled: false,
      streakFreezeCount: 0,
      studentEmail: null,
      studentTrialClaimed: false,
      proExpiresAt: null,
      phoneNumber: null,
      linkedPrimaryEmail: null,
      linkedPrimaryUid: null,
      identityLinkHash: null,
      referralCount: 0,
      referredByCode: null,
      lastClaimedReferralId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const newLeaderboardPayload = {
      userId: uid,
      displayName,
      photoUrl,
      xp: 0,
      level: 1,
      consecutiveStreakDays: 0,
      equippedBadgeId: null,
      premiumActive: false,
      friendCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(userRef, newProfilePayload);
    batch.set(lbRef, newLeaderboardPayload);
    await batch.commit();

    return {
      ...newProfilePayload,
      pointsBalance: 0,
      lifetimePoints: 0,
      creditsBalance: 0,
      consecutiveStreakDays: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

async function dispatchPurchaseEmailReceipt(payload: {
  recipientEmail: string;
  purchaseType: 'GIFT_CARD' | 'DONATION' | 'STORE_ITEM';
  itemTitle: string;
  amountLabel: string;
  codeOrRef?: string;
}): Promise<{ emailReceiptId: string; deliveredToEmail: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token || !payload.recipientEmail) {
    return {
      emailReceiptId: `HM-EML-${Date.now().toString(36).toUpperCase()}`,
      deliveredToEmail: payload.recipientEmail,
    };
  }

  try {
    const resp = await fetch('/api/purchases/email-receipt', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      emailReceiptId?: string;
      deliveredToEmail?: string;
    };
    if (resp.ok && data.ok && data.emailReceiptId && data.deliveredToEmail) {
      return {
        emailReceiptId: data.emailReceiptId,
        deliveredToEmail: data.deliveredToEmail,
      };
    }
  } catch {
    // Non-fatal fallback after confirmed Firestore commit
  }

  return {
    emailReceiptId: `HM-EML-${Date.now().toString(36).toUpperCase()}`,
    deliveredToEmail: payload.recipientEmail,
  };
}

export async function createHabit(
  uid: string,
  data: {
    title: string;
    category: PrimaryHabitCategory;
    tags: string[];
    pointsReward: number;
  }
): Promise<string> {
  const habitId = makeId('hab');
  const path = `users/${uid}/habits/${habitId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'habits', habitId), {
      userId: uid,
      title: data.title.trim().slice(0, 120),
      category: data.category,
      tags: data.tags.slice(0, 5).map((t) => t.trim().slice(0, 24)).filter(Boolean),
      pointsReward: Math.min(1000, Math.max(5, Math.round(data.pointsReward))),
      streakCount: 0,
      totalCompletions: 0,
      lastCompletedDate: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return habitId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createHabitsBatch(
  uid: string,
  items: Array<{
    title: string;
    category: PrimaryHabitCategory;
    tags: string[];
    pointsReward: number;
  }>
): Promise<void> {
  const path = `users/${uid}/habits`;
  try {
    const batch = writeBatch(db);
    for (const item of items.slice(0, 10)) {
      const habitId = makeId('hab');
      batch.set(doc(db, 'users', uid, 'habits', habitId), {
        userId: uid,
        title: item.title.trim().slice(0, 120),
        category: item.category,
        tags: item.tags.slice(0, 5).map((t) => t.trim().slice(0, 24)).filter(Boolean),
        pointsReward: Math.min(1000, Math.max(5, Math.round(item.pointsReward))),
        streakCount: 0,
        totalCompletions: 0,
        lastCompletedDate: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateHabit(
  uid: string,
  habitId: string,
  data: {
    title: string;
    category: PrimaryHabitCategory;
    tags: string[];
    pointsReward: number;
  }
): Promise<void> {
  const path = `users/${uid}/habits/${habitId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'habits', habitId), {
      title: data.title.trim().slice(0, 120),
      category: data.category,
      tags: data.tags.slice(0, 5).map((t) => t.trim().slice(0, 24)).filter(Boolean),
      pointsReward: Math.min(1000, Math.max(5, Math.round(data.pointsReward))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHabit(uid: string, habitId: string): Promise<void> {
  const path = `users/${uid}/habits/${habitId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'habits', habitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleHabitCompletion(
  uid: string,
  habit: Habit,
  totalHabitsCount: number
): Promise<void> {
  const todayKey = getTodayDateKey();
  const yesterdayKey = getYesterdayDateKey();
  const userRef = doc(db, 'users', uid);
  const habitRef = doc(db, 'users', uid, 'habits', habit.id);
  const logRef = doc(db, 'users', uid, 'dailyLogs', todayKey);
  const lbRef = doc(db, 'leaderboard', uid);
  const txId = makeId('tx');
  const txRef = doc(db, 'users', uid, 'transactions', txId);

  try {
    await runTransaction(db, async (tx) => {
      const [userSnap, habitSnap, logSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(habitRef),
        tx.get(logRef),
      ]);

      if (!userSnap.exists() || !habitSnap.exists()) {
        throw new Error('Habit or user profile not found.');
      }

      const userData = userSnap.data() as UserProfile;
      const habitData = habitSnap.data() as Omit<Habit, 'id'>;
      const existingLog = logSnap.exists() ? (logSnap.data() as DailyLog) : null;
      const completedIds = new Set<string>(existingLog?.completedHabitIds || []);
      const isUndoing = habitData.lastCompletedDate === todayKey;

      if (isUndoing) {
        const reward = calculateHabitReward(
          habitData.pointsReward,
          userData.consecutiveStreakDays,
          userData.premiumActive
        );
        const deduct = Math.min(userData.pointsBalance, reward.totalPoints);
        const newPoints = Math.max(0, userData.pointsBalance - deduct);
        const newLifetime = Math.max(0, userData.lifetimePoints - deduct);
        completedIds.delete(habit.id);

        const remainingToday = completedIds.size;
        const newStreak =
          remainingToday === 0 && userData.lastActiveStreakDate === todayKey
            ? Math.max(0, userData.consecutiveStreakDays - 1)
            : userData.consecutiveStreakDays;

        tx.update(habitRef, {
          streakCount: Math.max(0, habitData.streakCount - 1),
          totalCompletions: Math.max(0, habitData.totalCompletions - 1),
          lastCompletedDate: null,
          updatedAt: serverTimestamp(),
        });

        tx.update(userRef, {
          pointsBalance: newPoints,
          lifetimePoints: newLifetime,
          consecutiveStreakDays: newStreak,
          lastActiveStreakDate: remainingToday === 0 ? null : userData.lastActiveStreakDate || todayKey,
          updatedAt: serverTimestamp(),
        });

        tx.update(lbRef, {
          xp: newLifetime,
          level: calculateLevel(newLifetime),
          consecutiveStreakDays: newStreak,
          updatedAt: serverTimestamp(),
        });

        if (logSnap.exists()) {
          tx.update(logRef, {
            completedHabitIds: Array.from(completedIds),
            totalHabitsCount: Math.max(1, totalHabitsCount),
            pointsEarned: Math.max(0, (existingLog?.pointsEarned || 0) - reward.totalPoints),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(txRef, {
          userId: uid,
          type: 'REVERSAL',
          amount: -deduct,
          description: `Undid ${habitData.title}`.slice(0, 240),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        let newStreak = userData.consecutiveStreakDays;
        if (userData.lastActiveStreakDate === todayKey) {
          newStreak = Math.max(1, userData.consecutiveStreakDays);
        } else if (userData.lastActiveStreakDate === yesterdayKey) {
          newStreak = userData.consecutiveStreakDays + 1;
        } else if (
          userData.consecutiveStreakDays > 0 &&
          userData.premiumActive &&
          (userData.streakFreezeCount ?? 0) > 0
        ) {
          newStreak = userData.consecutiveStreakDays + 1;
        } else {
          newStreak = 1;
        }

        const reward = calculateHabitReward(
          habitData.pointsReward,
          newStreak,
          userData.premiumActive
        );
        const newPoints = userData.pointsBalance + reward.totalPoints;
        const newLifetime = userData.lifetimePoints + reward.totalPoints;
        completedIds.add(habit.id);

        tx.update(habitRef, {
          streakCount: habitData.streakCount + 1,
          totalCompletions: habitData.totalCompletions + 1,
          lastCompletedDate: todayKey,
          updatedAt: serverTimestamp(),
        });

        tx.update(userRef, {
          pointsBalance: newPoints,
          lifetimePoints: newLifetime,
          consecutiveStreakDays: newStreak,
          lastActiveStreakDate: todayKey,
          updatedAt: serverTimestamp(),
        });

        tx.update(lbRef, {
          xp: newLifetime,
          level: calculateLevel(newLifetime),
          consecutiveStreakDays: newStreak,
          updatedAt: serverTimestamp(),
        });

        if (logSnap.exists()) {
          tx.update(logRef, {
            completedHabitIds: Array.from(completedIds),
            totalHabitsCount: Math.max(1, totalHabitsCount),
            pointsEarned: (existingLog?.pointsEarned || 0) + reward.totalPoints,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(logRef, {
            userId: uid,
            date: todayKey,
            completedHabitIds: Array.from(completedIds),
            totalHabitsCount: Math.max(1, totalHabitsCount),
            pointsEarned: reward.totalPoints,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(txRef, {
          userId: uid,
          type: 'EARN',
          amount: reward.totalPoints,
          description: `Completed ${habitData.title} (${reward.streakMultiplier}x${
            reward.proMultiplier > 1 ? ' · Pro 2x' : ''
          })`.slice(0, 240),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/habits/${habit.id}`);
  }
}

export async function redeemBrandOrCharity(
  uid: string,
  brand: BrandCatalogItem,
  dollarValue: number
): Promise<GiftCard> {
  const userRef = doc(db, 'users', uid);
  const cardId = makeId(brand.isCharity ? 'don' : 'gc');
  const cardRef = doc(db, 'users', uid, 'giftCards', cardId);
  const txId = makeId('tx');
  const txRef = doc(db, 'users', uid, 'transactions', txId);

  try {
    let createdCard!: GiftCard;
    let personalEmail = '';

    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const userData = userSnap.data() as UserProfile;
      personalEmail = (userData.linkedPrimaryEmail || userData.email || '').trim().toLowerCase();

      const pointsCost = calculateBrandPointsCost(
        dollarValue,
        brand.id,
        userData.premiumActive,
        userData.halfPriceBrandId
      );

      if (userData.pointsBalance < pointsCost) {
        throw new Error(
          `Insufficient points. Need ${pointsCost.toLocaleString()} pts, have ${userData.pointsBalance.toLocaleString()} pts.`
        );
      }

      const creditsAwarded = calculateGiftCardCreditsAwarded(
        dollarValue,
        userData.premiumActive,
        Boolean(brand.isCharity)
      );

      const code = `${brand.monogram}-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

      const tier = brand.isCharity
        ? '20% CREDITS BACK'
        : userData.premiumActive && userData.halfPriceBrandId === brand.id
          ? 'PRO 50% OFF'
          : userData.premiumActive
            ? 'PRO +5%'
            : 'STANDARD';

      const cardDoc = {
        userId: uid,
        templateId: brand.id,
        brandName: brand.name.slice(0, 80),
        brandCategory: brand.category.slice(0, 64),
        dollarValue,
        title: brand.isCharity
          ? `$${dollarValue} ${brand.name} Impact Receipt`
          : `$${dollarValue} ${brand.name} Digital Card`,
        code,
        tier,
        initialCredits: creditsAwarded,
        remainingCredits: creditsAwarded,
        pointsSpent: pointsCost,
        status: 'ACTIVE' as const,
        deliveredToEmail: personalEmail || null,
        emailReceiptId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.update(userRef, {
        pointsBalance: userData.pointsBalance - pointsCost,
        creditsBalance: Number((userData.creditsBalance + creditsAwarded).toFixed(2)),
        updatedAt: serverTimestamp(),
      });

      tx.set(cardRef, cardDoc);

      tx.set(txRef, {
        userId: uid,
        type: brand.isCharity ? 'DONATION' : 'REDEEM_CARD',
        amount: -pointsCost,
        description: brand.isCharity
          ? `Donated $${dollarValue} to ${brand.name} → ${personalEmail}`.slice(0, 240)
          : `Minted $${dollarValue} ${brand.name} Card → ${personalEmail}`.slice(0, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      createdCard = {
        ...cardDoc,
        id: cardId,
      };
    });

    if (personalEmail) {
      const receipt = await dispatchPurchaseEmailReceipt({
        recipientEmail: personalEmail,
        purchaseType: brand.isCharity ? 'DONATION' : 'GIFT_CARD',
        itemTitle: createdCard.title,
        amountLabel: `${createdCard.pointsSpent.toLocaleString()} pts ($${dollarValue})`,
        codeOrRef: createdCard.code,
      });
      createdCard.emailReceiptId = receipt.emailReceiptId;
      createdCard.deliveredToEmail = receipt.deliveredToEmail;
    }

    return createdCard;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Insufficient points') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/giftCards/${cardId}`);
  }
}

export async function processEphemeralBankPayout(
  uid: string,
  payload: {
    accountHolder: string;
    routingOrBsb: string;
    accountNumber: string;
    amountDollars: number;
  },
  availablePoints: number
): Promise<{ receiptRef: string; maskedAccount: string; amountDollars: number }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Please sign in with Google to send a cash payout.');

  const resp = await fetch('/api/bank-payout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      ...payload,
      availablePoints,
    }),
  });

  const data = (await resp.json()) as {
    ok?: boolean;
    error?: string;
    receiptRef?: string;
    maskedAccount?: string;
    amountDollars?: number;
    pointsCost?: number;
  };

  if (!resp.ok || !data.ok || !data.receiptRef || !data.pointsCost) {
    throw new Error(data.error || 'Cash payout failed.');
  }

  const userRef = doc(db, 'users', uid);
  const txId = makeId('pay');
  const txRef = doc(db, 'users', uid, 'transactions', txId);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const userData = userSnap.data() as UserProfile;
      if (userData.pointsBalance < data.pointsCost!) {
        throw new Error('Insufficient points balance.');
      }

      tx.update(userRef, {
        pointsBalance: userData.pointsBalance - data.pointsCost!,
        creditsBalance: userData.creditsBalance,
        updatedAt: serverTimestamp(),
      });

      // Only write redacted BANK_TRANSFER receipt — zero bank account details ever stored
      tx.set(txRef, {
        userId: uid,
        type: 'BANK_TRANSFER',
        amount: -data.pointsCost!,
        description: `Instant Cash Payout ${data.maskedAccount} ($${data.amountDollars})`.slice(0, 240),
        receiptRef: data.receiptRef,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    return {
      receiptRef: data.receiptRef,
      maskedAccount: data.maskedAccount || '••••',
      amountDollars: data.amountDollars || payload.amountDollars,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Insufficient')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/transactions/${txId}`);
  }
}

export async function unlockRewardStoreItem(
  uid: string,
  item: StoreCatalogItem
): Promise<{ deliveredToEmail: string; emailReceiptId: string }> {
  const userRef = doc(db, 'users', uid);
  const unlockRef = doc(db, 'users', uid, 'unlockedItems', item.id);
  const lbRef = doc(db, 'leaderboard', uid);
  const txId = makeId('store');
  const txRef = doc(db, 'users', uid, 'transactions', txId);

  try {
    let personalEmail = '';
    let spentCost = 0;

    await runTransaction(db, async (tx) => {
      const [userSnap, existingUnlock] = await Promise.all([tx.get(userRef), tx.get(unlockRef)]);
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const userData = userSnap.data() as UserProfile;
      personalEmail = (userData.linkedPrimaryEmail || userData.email || '').trim().toLowerCase();
      if (existingUnlock.exists()) return;

      const cost = calculateStoreItemCost(item.creditsCost, userData.premiumActive);
      spentCost = cost;
      if (userData.creditsBalance < cost) {
        throw new Error(
          `Insufficient credits. Need $${cost.toFixed(2)}, have $${userData.creditsBalance.toFixed(2)}.`
        );
      }

      const nextCredits = Number((userData.creditsBalance - cost).toFixed(2));
      const userUpdates: Record<string, unknown> = {
        creditsBalance: nextCredits,
        updatedAt: serverTimestamp(),
      };

      if (item.itemType === 'THEME' && item.themeId) {
        userUpdates.equippedThemeId = item.themeId;
      }
      if (item.itemType === 'BADGE') {
        userUpdates.equippedBadgeId = item.id;
        tx.update(lbRef, {
          equippedBadgeId: item.id,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(userRef, userUpdates);
      tx.set(unlockRef, {
        userId: uid,
        itemId: item.id,
        title: item.title.slice(0, 120),
        itemType: item.itemType,
        creditsSpent: cost,
        giftCardId: null,
        deliveredToEmail: personalEmail || null,
        emailReceiptId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: uid,
        type: 'SPEND_CARD',
        amount: 0,
        description: `Unlocked ${item.title} ($${cost.toFixed(2)} credits) → ${personalEmail}`.slice(0, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const receipt = await dispatchPurchaseEmailReceipt({
      recipientEmail: personalEmail,
      purchaseType: 'STORE_ITEM',
      itemTitle: item.title,
      amountLabel: `$${spentCost.toFixed(2)} credits`,
      codeOrRef: item.id,
    });

    return receipt;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Insufficient')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/unlockedItems/${item.id}`);
  }
}

export async function equipTheme(uid: string, themeId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      equippedThemeId: themeId.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function equipBadge(uid: string, badgeId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      equippedBadgeId: badgeId.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', uid), {
      equippedBadgeId: badgeId.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function setProMembership(uid: string, active: boolean): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      premiumActive: active,
      streakFreezeCount: active ? 3 : 0,
      proExpiresAt: null,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', uid), {
      premiumActive: active,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

async function computeIdentityHashFromServer(
  token: string,
  phoneNumber: string,
  studentEmail: string
): Promise<{ linkHash: string; normalizedPhone: string; studentEmail: string }> {
  const resp = await fetch('/api/identity/compute-link-hash', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ phoneNumber, studentEmail }),
  });
  const data = (await resp.json()) as {
    ok?: boolean;
    error?: string;
    linkHash?: string;
    normalizedPhone?: string;
    studentEmail?: string;
  };
  if (!resp.ok || !data.ok || !data.linkHash || !data.normalizedPhone || !data.studentEmail) {
    throw new Error(data.error || 'Unable to compute identity link.');
  }
  return {
    linkHash: data.linkHash,
    normalizedPhone: data.normalizedPhone,
    studentEmail: data.studentEmail,
  };
}

export async function linkPhoneNumber(
  uid: string,
  rawPhone: string
): Promise<{
  normalizedPhone: string;
  linkedToExisting: boolean;
  linkedPrimaryEmail: string | null;
  linkedEmailsCount: number;
}> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Please sign in with Google to link your phone number.');

  const userRef = doc(db, 'users', uid);
  const currentSnap = await getDoc(userRef);
  if (!currentSnap.exists()) throw new Error('User profile not found.');
  const currentProfile = currentSnap.data() as UserProfile;

  if (currentProfile.phoneNumber) {
    throw new Error('Maximum of 1 phone number allowed per account.');
  }

  const validateResp = await fetch('/api/identity/validate-phone', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ phoneNumber: rawPhone }),
  });
  const validateData = (await validateResp.json()) as {
    ok?: boolean;
    error?: string;
    normalizedPhone?: string;
  };
  if (!validateResp.ok || !validateData.ok || !validateData.normalizedPhone) {
    throw new Error(validateData.error || 'Invalid phone number.');
  }

  const normalizedPhone = validateData.normalizedPhone;

  if (!currentProfile.studentEmail) {
    try {
      await updateDoc(userRef, {
        phoneNumber: normalizedPhone,
        updatedAt: serverTimestamp(),
      });
      return {
        normalizedPhone,
        linkedToExisting: false,
        linkedPrimaryEmail: currentProfile.email,
        linkedEmailsCount: 1,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }

  const hashInfo = await computeIdentityHashFromServer(
    token,
    normalizedPhone,
    currentProfile.studentEmail
  );
  const linkRef = doc(db, 'identityLinks', hashInfo.linkHash);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    let linkedToExisting = false;
    let linkedPrimaryEmail = currentProfile.email;
    let linkedEmailsCount = 1;

    await runTransaction(db, async (tx) => {
      const [userSnap, linkSnap] = await Promise.all([tx.get(userRef), tx.get(linkRef)]);
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const u = userSnap.data() as UserProfile;
      if (u.phoneNumber) throw new Error('Maximum of 1 phone number allowed per account.');

      const userUpdates: Record<string, unknown> = {
        phoneNumber: normalizedPhone,
        identityLinkHash: hashInfo.linkHash,
        updatedAt: serverTimestamp(),
      };

      if (linkSnap.exists()) {
        const linkData = linkSnap.data() as {
          primaryUid: string;
          primaryEmail: string;
          linkedUids: string[];
          linkedEmails: string[];
          studentTrialClaimed: boolean;
          proExpiresAt?: string | null;
        };
        const nextUids = Array.from(new Set([...(linkData.linkedUids || []), uid])).slice(0, 10);
        const nextEmails = Array.from(
          new Set([...(linkData.linkedEmails || []), u.email].filter(Boolean))
        ).slice(0, 10);

        linkedToExisting = linkData.primaryUid !== uid;
        linkedPrimaryEmail = linkData.primaryEmail;
        linkedEmailsCount = nextEmails.length;

        tx.update(linkRef, {
          linkedUids: nextUids,
          linkedEmails: nextEmails,
          studentTrialClaimed: Boolean(linkData.studentTrialClaimed || u.studentTrialClaimed),
          proExpiresAt: linkData.proExpiresAt || u.proExpiresAt || null,
          updatedAt: serverTimestamp(),
        });

        userUpdates.linkedPrimaryEmail = linkData.primaryEmail;
        userUpdates.linkedPrimaryUid = linkData.primaryUid;

        if (linkData.proExpiresAt && new Date(linkData.proExpiresAt).getTime() > Date.now()) {
          userUpdates.premiumActive = true;
          userUpdates.proExpiresAt = linkData.proExpiresAt;
          userUpdates.streakFreezeCount = Math.max(3, u.streakFreezeCount || 0);
          tx.update(lbRef, {
            premiumActive: true,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        linkedToExisting = false;
        linkedPrimaryEmail = u.email;
        linkedEmailsCount = 1;

        tx.set(linkRef, {
          linkHash: hashInfo.linkHash,
          primaryUid: uid,
          primaryEmail: u.email,
          linkedUids: [uid],
          linkedEmails: [u.email],
          studentTrialClaimed: Boolean(u.studentTrialClaimed),
          proExpiresAt: u.proExpiresAt || null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        userUpdates.linkedPrimaryEmail = u.email;
        userUpdates.linkedPrimaryUid = uid;
      }

      tx.update(userRef, userUpdates);
    });

    return {
      normalizedPhone,
      linkedToExisting,
      linkedPrimaryEmail,
      linkedEmailsCount,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Maximum of 1')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function claimStudentProTrial(
  uid: string,
  studentEmail: string
): Promise<{
  studentEmail: string;
  proExpiresAt: string;
  linkedToExisting?: boolean;
  linkedPrimaryEmail?: string;
}> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Please sign in with Google to link your university email.');

  const userRef = doc(db, 'users', uid);
  const currentSnap = await getDoc(userRef);
  if (!currentSnap.exists()) throw new Error('User profile not found.');
  const currentProfile = currentSnap.data() as UserProfile;

  if (currentProfile.studentEmail) {
    throw new Error('Maximum of 1 student email allowed per account.');
  }

  const resp = await fetch('/api/student/claim-pro', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ studentEmail }),
  });

  const data = (await resp.json()) as {
    ok?: boolean;
    error?: string;
    studentEmail?: string;
    proExpiresAt?: string;
  };

  if (!resp.ok || !data.ok || !data.studentEmail || !data.proExpiresAt) {
    throw new Error(data.error || 'Unable to verify university student email.');
  }

  const verifiedStudentEmail = data.studentEmail;
  const candidateProExpiry = data.proExpiresAt;

  if (!currentProfile.phoneNumber) {
    try {
      const batch = writeBatch(db);
      batch.update(userRef, {
        premiumActive: true,
        streakFreezeCount: Math.max(3, currentProfile.streakFreezeCount || 0),
        studentEmail: verifiedStudentEmail,
        studentTrialClaimed: true,
        proExpiresAt: candidateProExpiry,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'leaderboard', uid), {
        premiumActive: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        studentEmail: verifiedStudentEmail,
        proExpiresAt: candidateProExpiry,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }

  const hashInfo = await computeIdentityHashFromServer(
    token,
    currentProfile.phoneNumber,
    verifiedStudentEmail
  );
  const linkRef = doc(db, 'identityLinks', hashInfo.linkHash);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    let linkedToExisting = false;
    let linkedPrimaryEmail = currentProfile.email;
    let finalExpiry = candidateProExpiry;

    await runTransaction(db, async (tx) => {
      const [userSnap, linkSnap] = await Promise.all([tx.get(userRef), tx.get(linkRef)]);
      if (!userSnap.exists()) throw new Error('User profile not found.');
      const u = userSnap.data() as UserProfile;
      if (u.studentEmail) throw new Error('Maximum of 1 student email allowed per account.');

      const userUpdates: Record<string, unknown> = {
        studentEmail: verifiedStudentEmail,
        identityLinkHash: hashInfo.linkHash,
        updatedAt: serverTimestamp(),
      };

      if (linkSnap.exists()) {
        const linkData = linkSnap.data() as {
          primaryUid: string;
          primaryEmail: string;
          linkedUids: string[];
          linkedEmails: string[];
          studentTrialClaimed: boolean;
          proExpiresAt?: string | null;
        };
        const nextUids = Array.from(new Set([...(linkData.linkedUids || []), uid])).slice(0, 10);
        const nextEmails = Array.from(
          new Set([...(linkData.linkedEmails || []), u.email].filter(Boolean))
        ).slice(0, 10);

        linkedToExisting = linkData.primaryUid !== uid;
        linkedPrimaryEmail = linkData.primaryEmail;

        const alreadyClaimed = Boolean(linkData.studentTrialClaimed && linkData.primaryUid !== uid);
        finalExpiry = alreadyClaimed
          ? linkData.proExpiresAt || candidateProExpiry
          : candidateProExpiry;

        const isProStillValid = new Date(finalExpiry).getTime() > Date.now();

        tx.update(linkRef, {
          linkedUids: nextUids,
          linkedEmails: nextEmails,
          studentTrialClaimed: true,
          proExpiresAt: finalExpiry,
          updatedAt: serverTimestamp(),
        });

        userUpdates.linkedPrimaryEmail = linkData.primaryEmail;
        userUpdates.linkedPrimaryUid = linkData.primaryUid;
        userUpdates.studentTrialClaimed = true;
        userUpdates.proExpiresAt = finalExpiry;
        userUpdates.premiumActive = isProStillValid || u.premiumActive;
        if (isProStillValid) {
          userUpdates.streakFreezeCount = Math.max(3, u.streakFreezeCount || 0);
        }
      } else {
        linkedToExisting = false;
        linkedPrimaryEmail = u.email;
        finalExpiry = candidateProExpiry;

        tx.set(linkRef, {
          linkHash: hashInfo.linkHash,
          primaryUid: uid,
          primaryEmail: u.email,
          linkedUids: [uid],
          linkedEmails: [u.email],
          studentTrialClaimed: true,
          proExpiresAt: candidateProExpiry,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        userUpdates.linkedPrimaryEmail = u.email;
        userUpdates.linkedPrimaryUid = uid;
        userUpdates.studentTrialClaimed = true;
        userUpdates.proExpiresAt = candidateProExpiry;
        userUpdates.premiumActive = true;
        userUpdates.streakFreezeCount = Math.max(3, u.streakFreezeCount || 0);
      }

      tx.update(userRef, userUpdates);
      if (userUpdates.premiumActive) {
        tx.update(lbRef, {
          premiumActive: true,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return {
      studentEmail: verifiedStudentEmail,
      proExpiresAt: finalExpiry,
      linkedToExisting,
      linkedPrimaryEmail,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Maximum of 1')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function applyReferralCode(
  uid: string,
  rawCode: string,
  refereeDisplayName: string
): Promise<{ referrerName: string; referralCode: string }> {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!/^HM-[A-Z0-9]{6}$/.test(cleanCode)) {
    throw new Error('Enter a valid referral code (e.g., HM-K94P2X).');
  }

  const userRef = doc(db, 'users', uid);
  const referralRef = doc(db, 'referrals', uid);

  try {
    const [userSnap, existingRefSnap, lbSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(referralRef),
      getDocs(query(collection(db, 'leaderboard'), where('friendCode', '==', cleanCode), limit(1))),
    ]);

    if (!userSnap.exists()) throw new Error('User profile not found.');
    const userData = userSnap.data() as UserProfile;

    if (userData.referredByCode || existingRefSnap.exists()) {
      throw new Error('You have already applied a referral code to this account.');
    }
    if (lbSnap.empty) {
      throw new Error(`No HabitMint member found with referral code ${cleanCode}.`);
    }

    const target = lbSnap.docs[0].data() as { userId: string; displayName?: string };
    if (target.userId === uid) {
      throw new Error('You cannot apply your own referral code.');
    }

    const batch = writeBatch(db);
    batch.set(referralRef, {
      refereeUid: uid,
      refereeDisplayName: (refereeDisplayName || userData.displayName || 'New Member').slice(0, 80),
      referrerUid: target.userId,
      referralCode: cleanCode,
      rewardDays: 60,
      claimedByReferrer: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      referredByCode: cleanCode,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      referrerName: String(target.displayName || 'Your referrer'),
      referralCode: cleanCode,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already applied') ||
        error.message.includes('No HabitMint') ||
        error.message.includes('own referral') ||
        error.message.includes('valid referral'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `referrals/${uid}`);
  }
}

export async function claimReferralProReward(
  uid: string,
  refereeUid: string,
  refereeDisplayName: string
): Promise<{ claimed: boolean; proExpiresAt?: string }> {
  const refDoc = doc(db, 'referrals', refereeUid);
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);
  const txId = makeId('ref');
  const txRef = doc(db, 'users', uid, 'transactions', txId);

  try {
    let result: { claimed: boolean; proExpiresAt?: string } = { claimed: false };

    await runTransaction(db, async (tx) => {
      const [refSnap, userSnap] = await Promise.all([tx.get(refDoc), tx.get(userRef)]);
      if (!refSnap.exists() || !userSnap.exists()) return;
      const refData = refSnap.data() as { referrerUid: string; claimedByReferrer: boolean };
      if (refData.referrerUid !== uid || refData.claimedByReferrer) return;

      const u = userSnap.data() as UserProfile;
      const existingExpiryMs = u.proExpiresAt ? new Date(u.proExpiresAt).getTime() : 0;
      const baseMs = Math.max(Date.now(), Number.isFinite(existingExpiryMs) ? existingExpiryMs : 0);
      const nextExpiry = new Date(baseMs + 60 * 24 * 60 * 60 * 1000).toISOString();

      tx.update(refDoc, {
        claimedByReferrer: true,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        premiumActive: true,
        proExpiresAt: nextExpiry,
        streakFreezeCount: Math.max(3, u.streakFreezeCount || 0),
        referralCount: (u.referralCount || 0) + 1,
        lastClaimedReferralId: refereeUid,
        updatedAt: serverTimestamp(),
      });

      tx.update(lbRef, {
        premiumActive: true,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: uid,
        type: 'EARN',
        amount: 0,
        description: `Referral Bonus: +60 days HabitMint Pro free (${refereeDisplayName} joined)`.slice(0, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      result = { claimed: true, proExpiresAt: nextExpiry };
    });

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `referrals/${refereeUid}`);
  }
}

export async function setHalfPriceBrand(uid: string, brandId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      halfPriceBrandId: brandId || null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function addFriendByCode(uid: string, friendCode: string): Promise<void> {
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('friendCode', '==', friendCode),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error(`No HabitMint member found with code ${friendCode}.`);
    }
    const target = snap.docs[0].data();
    if (target.userId === uid) {
      throw new Error('You cannot add your own friend code.');
    }

    await setDoc(doc(db, 'users', uid, 'friends', target.userId), {
      userId: uid,
      friendUid: target.userId,
      displayName: String(target.displayName || 'Friend').slice(0, 80),
      friendCode: String(target.friendCode),
      photoUrl: target.photoUrl || null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('No HabitMint') || error.message.includes('own friend code'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/friends`);
  }
}

export async function removeFriend(uid: string, friendUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'friends', friendUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/friends/${friendUid}`);
  }
}

export async function saveUserDisplayName(uid: string, displayName: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: displayName.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', uid), {
      displayName: displayName.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveReminderSchedule(
  uid: string,
  reminderTime: string,
  enabled: boolean
): Promise<void> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Authentication required.');

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const resp = await fetch('/api/reminders/subscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ reminderTime, enabled, timezone }),
  });

  if (!resp.ok) {
    const err = (await resp.json()) as { error?: string };
    throw new Error(err.error || 'Failed to update reminder schedule.');
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      reminderTime,
      remindersEnabled: enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function callAiHabitPlanner(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  currentHabits: Habit[],
  isPro: boolean
): Promise<{ reply: string; habits: AiSuggestedHabit[] }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Please sign in with Google to chat with Minty.');

  const resp = await fetch('/api/ai-planner', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messages,
      isPro,
      currentHabits: currentHabits.map((h) => ({ title: h.title, category: h.category })),
    }),
  });

  const data = (await resp.json()) as {
    reply?: string;
    habits?: AiSuggestedHabit[];
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Minty request failed.');
  }
  return {
    reply: data.reply || 'Here is your suggested habit plan from Minty.',
    habits: Array.isArray(data.habits) ? data.habits : [],
  };
}
