import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, Plus } from 'lucide-react';
import { Habit, PrimaryHabitCategory } from '../types';
import { PRIMARY_CATEGORIES, normalizeCategory } from '../utils/habitMath';

interface HabitModalProps {
  initialHabit?: Habit | null;
  onClose: () => void;
  onSave: (data: {
    title: string;
    category: PrimaryHabitCategory;
    tags: string[];
    pointsReward: number;
  }) => Promise<void>;
}

export const HabitModal: React.FC<HabitModalProps> = ({ initialHabit, onClose, onSave }) => {
  const [title, setTitle] = useState(initialHabit?.title ?? '');
  const [category, setCategory] = useState<PrimaryHabitCategory>(
    initialHabit ? normalizeCategory(initialHabit.category) : 'HEALTH'
  );
  const [tags, setTags] = useState<string[]>(initialHabit?.tags ?? []);
  const [tagInput, setTagInput] = useState('');
  const [pointsReward, setPointsReward] = useState<number>(initialHabit?.pointsReward ?? 25);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const addTag = () => {
    const cleaned = tagInput.replace(/^#/, '').trim().slice(0, 24);
    if (!cleaned) return;
    if (tags.length >= 5) {
      setError('Maximum 5 tags allowed per habit.');
      return;
    }
    if (tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTagInput('');
      return;
    }
    setError('');
    setTags([...tags, cleaned]);
    setTagInput('');
  };

  const removeTag = (target: string) => {
    setTags(tags.filter((t) => t !== target));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a habit title.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        title: cleanTitle.slice(0, 120),
        category,
        tags: tags.slice(0, 5),
        pointsReward: Math.min(100, Math.max(10, Math.round(pointsReward))),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save habit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg bg-[#151922] border border-white/10 rounded-xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#F1F5F9] font-display">
            {initialHabit ? 'Edit Daily Habit' : 'Create Daily Habit'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-[#F1F5F9] hover:bg-white/5 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Habit Title
            </label>
            <input
              type="text"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., 30-Minute Morning Zone 2 Run"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#8B5CF6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Category</label>
            <div className="grid grid-cols-3 gap-2">
              {PRIMARY_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    category === cat.id
                      ? 'bg-[#8B5CF6]/20 border-[#8B5CF6] text-[#F1F5F9]'
                      : 'bg-[#0B0D11] border-white/[0.08] text-slate-400 hover:text-[#F1F5F9]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Custom #Tags (up to 5, max 24 chars)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                maxLength={24}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder="morning, focus, cardio..."
                className="flex-1 px-3.5 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:outline-none focus:border-[#8B5CF6]"
              />
              <button
                type="button"
                onClick={addTag}
                disabled={tags.length >= 5}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#F1F5F9] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Tag
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 mt-2.5 text-xs text-slate-300">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => removeTag(tag)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-rose-400 transition-colors"
                  >
                    <span>#{tag}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5">
              <span>Base Point Reward</span>
              <span className="font-mono text-[#F59E0B] tabular-nums">{pointsReward} pts</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={pointsReward}
              onChange={(e) => setPointsReward(Number(e.target.value))}
              className="w-full accent-[#8B5CF6]"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:text-[#F1F5F9] hover:bg-white/5 transition-colors"
            >
              Cancel
            </button>
            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-medium transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : initialHabit ? 'Save Changes' : 'Create Habit'}
            </motion.button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};
