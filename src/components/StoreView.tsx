import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Check, Crown, Gem, Palette, ShieldCheck, X } from 'lucide-react';
import { StoreCatalogItem, UnlockedItem, UserProfile } from '../types';
import { REWARD_STORE_ITEMS } from '../data/catalog';
import { calculateStoreItemCost } from '../utils/habitMath';

interface StoreViewProps {
  profile: UserProfile;
  unlockedItems: UnlockedItem[];
  isGuest: boolean;
  onRequireAuth: () => void;
  onUnlockItem: (item: StoreCatalogItem) => Promise<void>;
  onEquipTheme: (themeId: string) => Promise<void>;
  onEquipBadge: (badgeId: string) => Promise<void>;
}

export const StoreView: React.FC<StoreViewProps> = ({
  profile,
  unlockedItems,
  isGuest,
  onRequireAuth,
  onUnlockItem,
  onEquipTheme,
  onEquipBadge,
}) => {
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [openPlaybook, setOpenPlaybook] = useState<StoreCatalogItem | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const unlockedSet = new Set(unlockedItems.map((u) => u.itemId));

  useEffect(() => {
    if (!openPlaybook) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPlaybook(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openPlaybook]);

  const renderBadgeIcon = (iconName?: string) => {
    if (iconName === 'Crown') return <Crown className="w-6 h-6 text-[#F59E0B]" />;
    if (iconName === 'ShieldCheck') return <ShieldCheck className="w-6 h-6 text-[#10B981]" />;
    return <Gem className="w-6 h-6 text-[#8B5CF6]" />;
  };

  const handleAction = async (item: StoreCatalogItem) => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setErrorMsg('');
    const isUnlocked = unlockedSet.has(item.id);

    if (isUnlocked) {
      if (item.itemType === 'PLAYBOOK') {
        setOpenPlaybook(item);
        return;
      }
      if (item.itemType === 'THEME' && item.themeId) {
        await onEquipTheme(item.themeId);
        return;
      }
      if (item.itemType === 'BADGE') {
        await onEquipBadge(item.id);
        return;
      }
    }

    setBusyItemId(item.id);
    try {
      await onUnlockItem(item);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unlock item.');
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#151922] border border-white/[0.08] rounded-xl p-5">
        <div>
          <h2 className="text-xl font-semibold text-[#F1F5F9] font-display">Reward Store</h2>
          <p className="text-xs text-slate-400 mt-1">
            Unlock habit playbooks, luxury app themes, and leaderboard badges with gift card credits.
            {profile.premiumActive ? ' Pro 30% discount applied.' : ''} Receipts sent to{' '}
            <span className="text-slate-200 font-medium">
              {profile.linkedPrimaryEmail || profile.email}
            </span>
            .
          </p>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-xs text-slate-400">Available Credits</div>
          <div className="text-xl font-semibold text-[#10B981] font-mono">
            ${profile.creditsBalance.toFixed(2)}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs rounded-lg p-3">
          {errorMsg}
        </div>
      )}

      {/* Playbooks */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-[#F1F5F9] font-display">Habit Playbooks</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {REWARD_STORE_ITEMS.filter((i) => i.itemType === 'PLAYBOOK').map((item) => {
            const cost = calculateStoreItemCost(item.creditsCost, profile.premiumActive);
            const isUnlocked = unlockedSet.has(item.id);
            return (
              <motion.div
                key={item.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16 }}
                className="bg-[#151922] border border-white/[0.08] hover:border-white/[0.16] rounded-xl overflow-hidden flex flex-col transition-colors"
              >
                <div className="aspect-[4/3] bg-[#0B0D11] relative overflow-hidden">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#8B5CF6]">
                      <BookOpen className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-[#F1F5F9]">{item.title}</div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{item.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] tabular-nums">
                    <span className="text-xs font-mono text-[#F59E0B]">
                      {isUnlocked
                        ? `Unlocked${unlockedItems.find((u) => u.itemId === item.id)?.deliveredToEmail ? ` · Sent to ${unlockedItems.find((u) => u.itemId === item.id)?.deliveredToEmail}` : ''}`
                        : `$${cost.toFixed(2)} credits`}
                    </span>
                    <button
                      type="button"
                      disabled={busyItemId === item.id}
                      onClick={() => handleAction(item)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        isUnlocked
                          ? 'bg-[#10B981]/20 text-[#10B981] hover:bg-[#10B981]/30'
                          : 'bg-[#8B5CF6] hover:bg-[#7C3AED] text-white'
                      }`}
                    >
                      {isUnlocked ? 'Read Playbook' : busyItemId === item.id ? 'Unlocking...' : 'Unlock'}
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Themes & Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#F1F5F9] font-display">App Themes</h3>
            {profile.equippedThemeId && profile.equippedThemeId !== 'obsidian-default' && (
              <button
                type="button"
                onClick={() => onEquipTheme('obsidian-default')}
                className="text-xs text-slate-400 hover:text-[#F1F5F9]"
              >
                Reset to Obsidian Default
              </button>
            )}
          </div>
          <div className="space-y-3">
            {REWARD_STORE_ITEMS.filter((i) => i.itemType === 'THEME').map((item) => {
              const cost = calculateStoreItemCost(item.creditsCost, profile.premiumActive);
              const isUnlocked = unlockedSet.has(item.id);
              const isEquipped = profile.equippedThemeId === item.themeId;

              return (
                <motion.div
                  key={item.id}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.16 }}
                  className="bg-[#151922] border border-white/[0.08] hover:border-white/[0.16] rounded-xl p-4 flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-[#0B0D11] border border-white/10 flex items-center justify-center shrink-0">
                      <Palette className="w-5 h-5 text-[#8B5CF6]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F1F5F9] truncate">{item.title}</div>
                      <div className="text-xs text-slate-400 truncate">{item.description}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyItemId === item.id || isEquipped}
                    onClick={() => handleAction(item)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium shrink-0 tabular-nums ${
                      isEquipped
                        ? 'bg-[#10B981]/20 text-[#10B981]'
                        : isUnlocked
                          ? 'bg-white/10 hover:bg-white/15 text-[#F1F5F9]'
                          : 'bg-[#8B5CF6] hover:bg-[#7C3AED] text-white'
                    }`}
                  >
                    {isEquipped ? (
                      <span className="inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Equipped
                      </span>
                    ) : isUnlocked ? (
                      'Equip Theme'
                    ) : (
                      `$${cost.toFixed(2)}`
                    )}
                  </button>
                </motion.div>
              );
            })}
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-base font-semibold text-[#F1F5F9] font-display">Profile Badges</h3>
          <div className="space-y-3">
            {REWARD_STORE_ITEMS.filter((i) => i.itemType === 'BADGE').map((item) => {
              const cost = calculateStoreItemCost(item.creditsCost, profile.premiumActive);
              const isUnlocked = unlockedSet.has(item.id);
              const isEquipped = profile.equippedBadgeId === item.id;

              return (
                <motion.div
                  key={item.id}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.16 }}
                  className="bg-[#151922] border border-white/[0.08] hover:border-white/[0.16] rounded-xl p-4 flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-[#0B0D11] border border-white/10 flex items-center justify-center shrink-0">
                      {renderBadgeIcon(item.badgeIcon)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F1F5F9] truncate">{item.title}</div>
                      <div className="text-xs text-slate-400 truncate">{item.description}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyItemId === item.id || isEquipped}
                    onClick={() => handleAction(item)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium shrink-0 tabular-nums ${
                      isEquipped
                        ? 'bg-[#F59E0B]/20 text-[#F59E0B]'
                        : isUnlocked
                          ? 'bg-white/10 hover:bg-white/15 text-[#F1F5F9]'
                          : 'bg-[#8B5CF6] hover:bg-[#7C3AED] text-white'
                    }`}
                  >
                    {isEquipped ? (
                      <span className="inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Equipped
                      </span>
                    ) : isUnlocked ? (
                      'Equip Badge'
                    ) : (
                      `$${cost.toFixed(2)}`
                    )}
                  </button>
                </motion.div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Playbook Reader Modal */}
      <AnimatePresence>
        {openPlaybook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setOpenPlaybook(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#151922] border border-white/10 rounded-xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[#F1F5F9] font-display">
                  {openPlaybook.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setOpenPlaybook(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-[#F1F5F9]"
                  aria-label="Close playbook"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-300">{openPlaybook.description}</p>
              <div className="space-y-2.5 pt-2">
                {(openPlaybook.playbookSteps || []).map((step, index) => (
                  <div
                    key={step}
                    className="bg-[#0B0D11] border border-white/[0.07] rounded-lg p-3 text-xs text-slate-200 flex gap-3"
                  >
                    <span className="font-mono text-[#10B981] font-semibold">0{index + 1}</span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
