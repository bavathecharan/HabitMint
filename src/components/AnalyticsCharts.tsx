import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DailyLog } from '../types';
import { getDateKeyOffset } from '../utils/habitMath';
import { BarChart3, CalendarDays } from 'lucide-react';

interface AnalyticsChartsProps {
  dailyLogs: DailyLog[];
  totalHabitsCount: number;
  compact?: boolean;
}

interface DayMetric {
  date: string;
  shortLabel: string;
  dayNumber: string;
  weekday: string;
  completedCount: number;
  totalCount: number;
  completionRate: number;
  pointsEarned: number;
}

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({
  dailyLogs,
  totalHabitsCount,
  compact = false,
}) => {
  const [selectedDay, setSelectedDay] = useState<DayMetric | null>(null);
  const [monthlyView, setMonthlyView] = useState<'timeline' | 'heatmap'>('timeline');
  const [hoveredHeatmapDay, setHoveredHeatmapDay] = useState<DayMetric | null>(null);

  const logsByDate = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const log of dailyLogs) {
      map.set(log.date, log);
    }
    return map;
  }, [dailyLogs]);

  const last30Days = useMemo<DayMetric[]>(() => {
    const result: DayMetric[] = [];
    for (let i = 29; i >= 0; i--) {
      const dateKey = getDateKeyOffset(i);
      const [y, m, d] = dateKey.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const log = logsByDate.get(dateKey);
      const denom = Math.max(1, log?.totalHabitsCount || totalHabitsCount || 1);
      const completed = log ? log.completedHabitIds.length : 0;
      const rate = Math.min(100, Math.round((completed / denom) * 100));
      result.push({
        date: dateKey,
        shortLabel: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        dayNumber: String(d),
        weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        completedCount: completed,
        totalCount: log?.totalHabitsCount || totalHabitsCount,
        completionRate: rate,
        pointsEarned: log?.pointsEarned || 0,
      });
    }
    return result;
  }, [logsByDate, totalHabitsCount]);

  const last7Days = useMemo(() => last30Days.slice(-7), [last30Days]);

  const summary30d = useMemo(() => {
    const activeDays = last30Days.filter((d) => d.completedCount > 0).length;
    const avgRate = Math.round(d3.mean(last30Days, (d) => d.completionRate) ?? 0);
    const totalPoints = Math.round(d3.sum(last30Days, (d) => d.pointsEarned));
    const bestDay = d3.greatest(last30Days, (d) => d.pointsEarned);
    return { activeDays, avgRate, totalPoints, bestDay };
  }, [last30Days]);

  const heatmapColorScale = useMemo(() => {
    return d3
      .scaleQuantize<string>()
      .domain([0, 100])
      .range([
        'rgba(241, 245, 249, 0.04)',
        'rgba(139, 92, 246, 0.28)',
        'rgba(139, 92, 246, 0.65)',
        'rgba(16, 185, 129, 0.55)',
        '#10B981',
      ]);
  }, []);

  const activeInspection = selectedDay ?? last7Days[last7Days.length - 1];

  return (
    <div className={compact ? 'space-y-4' : 'space-y-6'}>
      {/* Weekly Habit Momentum (7-Day) */}
      <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
              Weekly Habit Momentum
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              7-day completed habits and completion rate trend. Click a day to inspect.
            </p>
          </div>
          {activeInspection && (
            <div className="flex items-center gap-4 text-xs tabular-nums bg-[#0B0D11] border border-white/[0.07] rounded-lg px-3 py-2">
              <span className="text-slate-300 font-medium">{activeInspection.shortLabel}</span>
              <span className="text-slate-600">·</span>
              <span className="text-[#8B5CF6] font-mono">
                {activeInspection.completedCount} done
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-[#10B981] font-mono">{activeInspection.completionRate}%</span>
              <span className="text-slate-600">·</span>
              <span className="text-[#F59E0B] font-mono">
                +{activeInspection.pointsEarned.toLocaleString()} pts
              </span>
            </div>
          )}
        </div>

        <div className={compact ? 'h-52 w-full' : 'h-64 w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={last7Days}
              margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              onClick={(state) => {
                const payload = (state as { activePayload?: Array<{ payload: DayMetric }> })
                  ?.activePayload;
                if (payload && payload[0]?.payload) {
                  setSelectedDay(payload[0].payload);
                }
              }}
            >
              <CartesianGrid stroke="rgba(241,245,249,0.06)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="weekday"
                tick={{ fill: '#94A3B8', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                hide
              />
              <Tooltip
                cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                contentStyle={{
                  backgroundColor: '#0B0D11',
                  borderColor: 'rgba(241,245,249,0.12)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#F1F5F9',
                }}
                formatter={(value, name) => {
                  if (name === 'completedCount') return [`${value} habits`, 'Completed'];
                  if (name === 'completionRate') return [`${value}%`, 'Completion Rate'];
                  return [String(value), String(name)];
                }}
                labelFormatter={(_, payload) =>
                  payload?.[0]?.payload
                    ? `${(payload[0].payload as DayMetric).shortLabel} (+${(payload[0].payload as DayMetric).pointsEarned} pts)`
                    : ''
                }
              />
              <Bar
                yAxisId="left"
                dataKey="completedCount"
                fill="#8B5CF6"
                radius={[6, 6, 0, 0]}
                maxBarSize={36}
                className="cursor-pointer"
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="completionRate"
                stroke="#10B981"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#10B981', stroke: '#0B0D11', strokeWidth: 1.5 }}
                activeDot={{ r: 5, fill: '#10B981' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly Habit Completion History (Past 30 Days) */}
      {!compact && (
        <div className="bg-[#151922] border border-white/[0.08] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#F1F5F9] font-display">
                Monthly Habit Completion History (Past 30 Days)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Daily completion percentage, points minted, and 30-day calendar intensity grid.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-white/[0.08] rounded-lg">
              <button
                type="button"
                onClick={() => setMonthlyView('timeline')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  monthlyView === 'timeline'
                    ? 'bg-[#8B5CF6] text-white'
                    : 'text-slate-400 hover:text-[#F1F5F9]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Timeline
              </button>
              <button
                type="button"
                onClick={() => setMonthlyView('heatmap')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  monthlyView === 'heatmap'
                    ? 'bg-[#10B981] text-[#0B0D11]'
                    : 'text-slate-400 hover:text-[#F1F5F9]'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                30-Day Heatmap
              </button>
            </div>
          </div>

          {/* 30-Day Summary Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">30d Avg Completion</div>
              <div className="text-xl font-semibold text-[#10B981] font-mono tabular-nums mt-1">
                {summary30d.avgRate}%
              </div>
            </div>
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">30d Points Minted</div>
              <div className="text-xl font-semibold text-[#F59E0B] font-mono tabular-nums mt-1">
                {summary30d.totalPoints.toLocaleString()} pts
              </div>
            </div>
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Active Days</div>
              <div className="text-xl font-semibold text-[#F1F5F9] font-mono tabular-nums mt-1">
                {summary30d.activeDays} / 30
              </div>
            </div>
            <div className="bg-[#0B0D11] border border-white/[0.06] rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Best Single Day</div>
              <div className="text-xl font-semibold text-[#8B5CF6] font-mono tabular-nums mt-1">
                {summary30d.bestDay ? `${summary30d.bestDay.pointsEarned} pts` : '0 pts'}
              </div>
            </div>
          </div>

          {monthlyView === 'timeline' ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={last30Days} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="rateGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(241,245,249,0.06)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    interval={4}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="rate"
                    domain={[0, 100]}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <YAxis yAxisId="pts" orientation="right" hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0D11',
                      borderColor: 'rgba(241,245,249,0.12)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#F1F5F9',
                    }}
                    formatter={(value, name) => {
                      if (name === 'completionRate') return [`${value}%`, 'Completion Rate'];
                      if (name === 'pointsEarned') return [`+${value} pts`, 'Points Earned'];
                      return [String(value), String(name)];
                    }}
                  />
                  <Bar
                    yAxisId="pts"
                    dataKey="pointsEarned"
                    fill="rgba(139, 92, 246, 0.45)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={14}
                  />
                  <Area
                    yAxisId="rate"
                    type="monotone"
                    dataKey="completionRate"
                    stroke="#10B981"
                    strokeWidth={2}
                    fill="url(#rateGradient)"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-6 sm:grid-cols-10 gap-2.5">
                {last30Days.map((day) => {
                  const bg =
                    day.completedCount === 0
                      ? 'rgba(241, 245, 249, 0.04)'
                      : heatmapColorScale(day.completionRate);
                  const isFocused = hoveredHeatmapDay?.date === day.date;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onMouseEnter={() => setHoveredHeatmapDay(day)}
                      onClick={() => setHoveredHeatmapDay(day)}
                      style={{ backgroundColor: bg }}
                      className={`h-14 rounded-lg border transition-transform duration-150 flex flex-col items-center justify-center tabular-nums ${
                        isFocused
                          ? 'border-[#F1F5F9] scale-[1.03]'
                          : 'border-white/[0.08] hover:border-white/25'
                      }`}
                    >
                      <span className="text-[11px] text-slate-200 font-medium">{day.dayNumber}</span>
                      <span className="text-[10px] font-mono text-slate-300/90">
                        {day.completionRate}%
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.06] text-xs">
                <div className="text-slate-300 tabular-nums">
                  {hoveredHeatmapDay ? (
                    <span>
                      <strong className="text-[#F1F5F9]">{hoveredHeatmapDay.shortLabel}</strong>
                      {' · '}
                      {hoveredHeatmapDay.completedCount}/{hoveredHeatmapDay.totalCount} habits (
                      {hoveredHeatmapDay.completionRate}%) ·{' '}
                      <span className="text-[#F59E0B] font-mono">
                        +{hoveredHeatmapDay.pointsEarned} pts
                      </span>
                    </span>
                  ) : (
                    <span>Hover or select any day tile to inspect completion metrics.</span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-slate-400">
                  <span>0%</span>
                  <span className="w-3.5 h-3.5 rounded-sm bg-white/[0.04] border border-white/10" />
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#8B5CF6]/30" />
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#8B5CF6]/65" />
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#10B981]/55" />
                  <span className="w-3.5 h-3.5 rounded-sm bg-[#10B981]" />
                  <span>100%</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
