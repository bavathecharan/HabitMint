import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Edit3,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
  ArrowUpRight,
} from 'lucide-react';
import { DailyLog, Habit, PrimaryHabitCategory, UserProfile } from '../types';
import {
  PRIMARY_CATEGORIES,
  calculateHabitReward,
  getCategoryLabel,
  getTodayDateKey,
  normalizeCategory,
} from '../utils/habitMath';
import { AnalyticsCharts } from './AnalyticsCharts';
import { HabitModal } from './HabitModal';

interface DashboardViewProps {
  profile: UserProfile;
  habits: Habit[];
  dailyLogs: DailyLog[];
  isGuest: boolean;
  onRequireAuth: () => void;
  onCreateHabit: (data: {
    title: string;
    category: PrimaryHabitCategory;
    tags: string[];
    pointsReward: number;
  }) => Promise<void>;
  onUpdateHabit: (
    habitId: string,
    data: {
      title: string;
      category: PrimaryHabitCategory;
      tags: string[];
      pointsReward: number;
    }
  ) => Promise<void>;
  onDeleteHabit: (habitId: string) => Promise<void>;
  onToggleHabit: (habit: Habit) => Promise<void>;
  onOpenAnalytics: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  habits,
  dailyLogs,
  isGuest,
  onRequireAuth,
  onCreateHabit,
  onUpdateHabit,
  onDeleteHabit,
  onToggleHabit,
  onOpenAnalytics,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'completed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | PrimaryHabitCategory>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [busyHabitId, setBusyHabitId] = useState<string | null>(null);

  const todayKey = getTodayDateKey();

  const completedTodayCount = useMemo(
    () => habits.filter((h) => h.lastCompletedDate === todayKey).length,
    [habits, todayKey]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<PrimaryHabitCategory, number> = {
      HEALTH: 0,
      WORK: 0,
      STUDY: 0,
      MINDFULNESS: 0,
      FITNESS: 0,
      PERSONAL: 0,
    };
    for (const h of habits) {
      counts[normalizeCategory(h.category)] += 1;
    }
    return counts;
  }, [habits]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const h of habits) {
      for (const t of h.tags || []) {
        tagSet.add(t);
      }
    }
    return Array.from(tagSet).sort();
  }, [habits]);

  const filteredHabits = useMemo(() => {
    return habits.filter((h) => {
      const isDone = h.lastCompletedDate === todayKey;
      if (statusFilter === 'todo' && isDone) return false;
      if (statusFilter === 'completed' && !isDone) return false;
      if (categoryFilter !== 'ALL' && normalizeCategory(h.category) !== categoryFilter) {
        return false;
      }
      if (tagFilter !== 'ALL' && !(h.tags || []).includes(tagFilter)) {
        return false;
      }
      return true;
    });
  }, [habits, todayKey, statusFilter, categoryFilter, tagFilter]);

  const streakMultiplierText = `1.${profile.consecutiveStreakDays}x`;
  const effectiveMultiplier = Number(
    ((1 + profile.consecutiveStreakDays * 0.1) * (profile.premiumActive ? 2 : 1)).toFixed(2)
  );

  const handleToggle = async (habit: Habit) => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setBusyHabitId(habit.id);
    try {
      await onToggleHabit(habit);
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleOpenCreate = () => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setEditingHabit(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (habit: Habit) => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    setEditingHabit(habit);
    setModalOpen(true);
  };

  const handleDelete = async (habitId: string) => {
    if (isGuest) {
      onRequireAuth();
      return;
    }
    await onDeleteHabit(habitId);
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.16 }}
          className="bg-[#151922] border border-white/[0.08] hover:border-white/[0.15] rounded-xl p-5 transition-colors"
        >
          <div className="text-xs text-slate-400">Points Balance</div>
          <div className="text-2xl font-semibold text-[#F59E0B] font-mono tabular-nums mt-1.5">
            {profile.pointsBalance.toLocaleString()} pts
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            Lifetime XP: {profile.lifetimePoints.toLocaleString()}
          </div>
        </motion.div>

        {/* Streak Counter Widget (Neon Emerald) */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.16 }}
          className="bg-[#151922] border border-[#10B981]/30 hover:border-[#10B981]/60 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Active Streak</span>
            <Flame
              className={`w-4 h-4 ${
                profile.consecutiveStreakDays > 0 ? 'text-[#10B981]' : 'text-slate-500'
              }`}
            />
          </div>
          <div className="text-2xl font-semibold text-[#10B981] font-mono tabular-nums mt-1.5">
            {profile.consecutiveStreakDays} {profile.consecutiveStreakDays === 1 ? 'Day' : 'Days'}
          </div>
          <div className="text-xs text-slate-300 mt-1 tabular-nums">
            {streakMultiplierText} streak ({effectiveMultiplier}x total)
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.16 }}
          className="bg-[#151922] border border-white/[0.08] hover:border-white/[0.15] rounded-xl p-5 transition-colors"
        >
          <div className="text-xs text-slate-400">Today&apos;s Progress</div>
          <div className="text-2xl font-semibold text-[#F1F5F9] font-mono tabular-nums mt-1.5">
            {completedTodayCount} / {habits.length}
          </div>
          <div className="w-full h-1.5 bg-[#0B0D11] rounded-full overflow-hidden mt-2.5">
            <div
              className="h-full bg-[#10B981] transition-all duration-300"
              style={{
                width: `${habits.length > 0 ? Math.round((completedTodayCount / habits.length) * 100) : 0}%`,
              }}
            />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.16 }}
          className="bg-[#151922] border border-white/[0.08] hover:border-white/[0.15] rounded-xl p-5 transition-colors"
        >
          <div className="text-xs text-slate-400">Gift Card Credits</div>
          <div className="text-2xl font-semibold text-[#F59E0B] font-mono tabular-nums mt-1.5">
            ${profile.creditsBalance.toFixed(2)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {profile.premiumActive ? 'Pro +5% Vault Credits Active' : 'Redeem points in Vault'}
          </div>
        </motion.div>
      </div>

      {/* Main Workspace Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Habits Checklist & Filters */}
        <div className="xl:col-span-7 bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#F1F5F9] font-display">Daily Habits</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Streak bonus adds +0.1x per consecutive day
                {profile.premiumActive ? ' · Pro 2x active' : ''}.
              </p>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Habit
            </motion.button>
          </div>

          {/* Filter Toolbar */}
          <div className="space-y-3 pb-3 border-b border-white/[0.06]">
            {/* Completion Status Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-white/[0.07] rounded-lg">
                {(['all', 'todo', 'completed'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === status
                        ? 'bg-[#8B5CF6] text-white'
                        : 'text-slate-400 hover:text-[#F1F5F9]'
                    }`}
                  >
                    {status === 'all' ? 'All' : status === 'todo' ? 'To Do' : 'Completed'}
                  </button>
                ))}
              </div>

              {(categoryFilter !== 'ALL' || tagFilter !== 'ALL' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setCategoryFilter('ALL');
                    setTagFilter('ALL');
                  }}
                  className="text-xs text-slate-400 hover:text-[#F1F5F9] transition-colors"
                >
                  Clear filters
                </button>
              )}
            </div>

            {/* Category Filter with Live Habit Counts */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === 'ALL'
                    ? 'bg-white/10 text-[#F1F5F9]'
                    : 'text-slate-400 hover:text-[#F1F5F9] hover:bg-white/[0.04]'
                }`}
              >
                All Categories ({habits.length})
              </button>
              {PRIMARY_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === cat.id
                      ? 'bg-[#8B5CF6]/20 text-[#F1F5F9] border border-[#8B5CF6]/50'
                      : 'text-slate-400 hover:text-[#F1F5F9] hover:bg-white/[0.04]'
                  }`}
                >
                  {cat.label} ({categoryCounts[cat.id]})
                </button>
              ))}
            </div>

            {/* #Tag Filter Row */}
            {availableTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs text-slate-500">Tags:</span>
                <button
                  type="button"
                  onClick={() => setTagFilter('ALL')}
                  className={`px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap ${
                    tagFilter === 'ALL'
                      ? 'bg-white/10 text-[#F1F5F9]'
                      : 'text-slate-400 hover:text-[#F1F5F9]'
                  }`}
                >
                  All
                </button>
                {availableTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter(tagFilter === tag ? 'ALL' : tag)}
                    className={`px-2.5 py-1 rounded-md text-xs transition-colors whitespace-nowrap ${
                      tagFilter === tag
                        ? 'bg-[#10B981]/20 text-[#10B981]'
                        : 'text-slate-400 hover:text-[#F1F5F9]'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Habits List */}
          {habits.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-300">
                Your habit slate is ready. Create your first daily habit to start earning points.
              </p>
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-medium transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create First Habit
              </button>
            </div>
          ) : filteredHabits.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              No habits match your current filter selection.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              <AnimatePresence initial={false}>
                {filteredHabits.map((habit) => {
                  const isDoneToday = habit.lastCompletedDate === todayKey;
                  const reward = calculateHabitReward(
                    habit.pointsReward,
                    profile.consecutiveStreakDays,
                    profile.premiumActive
                  );
                  const isBusy = busyHabitId === habit.id;

                  return (
                    <motion.div
                      key={habit.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="py-3.5 flex items-start justify-between gap-3 group"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.88 }}
                          disabled={isBusy}
                          onClick={() => handleToggle(habit)}
                          aria-label={isDoneToday ? `Undo ${habit.title}` : `Complete ${habit.title}`}
                          className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isDoneToday
                              ? 'bg-[#10B981] border-[#10B981] text-[#0B0D11]'
                              : 'bg-[#0B0D11] border-white/20 hover:border-[#8B5CF6]'
                          }`}
                        >
                          {isDoneToday && <Check className="w-4 h-4 stroke-[2.5]" />}
                        </motion.button>

                        <div className="min-w-0">
                          <div
                            className={`text-sm font-medium leading-snug transition-colors ${
                              isDoneToday ? 'line-through text-slate-400' : 'text-[#F1F5F9]'
                            }`}
                          >
                            {habit.title}
                          </div>

                          {/* Unboxed Metadata with Typographic Separators */}
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs text-slate-400 tabular-nums">
                            <span className="text-slate-300">{getCategoryLabel(habit.category)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#F59E0B] font-mono">+{reward.totalPoints} pts</span>
                            {habit.streakCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#10B981]">{habit.streakCount}d streak</span>
                              </>
                            )}
                            {(habit.tags || []).map((tag) => (
                              <React.Fragment key={tag}>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() => setTagFilter(tag)}
                                  className="text-slate-400 hover:text-[#8B5CF6] transition-colors"
                                >
                                  #{tag}
                                </button>
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isDoneToday && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggle(habit)}
                            className="p-2 rounded-lg text-slate-400 hover:text-[#F59E0B] hover:bg-white/[0.04] transition-colors"
                            title="Undo completion"
                            aria-label="Undo completion"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(habit)}
                          className="p-2 rounded-lg text-slate-400 hover:text-[#F1F5F9] hover:bg-white/[0.04] transition-colors"
                          title="Edit habit"
                          aria-label="Edit habit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(habit.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/[0.04] transition-colors"
                          title="Delete habit"
                          aria-label="Delete habit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Right: 7-Day Momentum Preview */}
        <div className="xl:col-span-5 space-y-4">
          <AnalyticsCharts
            dailyLogs={dailyLogs}
            totalHabitsCount={habits.length}
            compact
          />
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            onClick={onOpenAnalytics}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#151922] border border-white/[0.08] hover:border-[#8B5CF6]/50 text-sm text-[#F1F5F9] transition-colors"
          >
            <span>Open 30-Day History &amp; Calendar Heatmap</span>
            <ArrowUpRight className="w-4 h-4 text-[#8B5CF6]" />
          </motion.button>
        </div>
      </div>

      <AnimatePresence>
        {modalOpen && (
          <HabitModal
            initialHabit={editingHabit}
            onClose={() => {
              setModalOpen(false);
              setEditingHabit(null);
            }}
            onSave={async (data) => {
              if (editingHabit) {
                await onUpdateHabit(editingHabit.id, data);
              } else {
                await onCreateHabit(data);
              }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
