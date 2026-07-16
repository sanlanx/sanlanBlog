"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, GitGraph, RefreshCw } from 'lucide-react';

type ContributionDay = {
  date: string;
  count: number;
  level: number;
};

type ContributionResponse = {
  username: string;
  from: string;
  to: string;
  total: number;
  contributions: ContributionDay[];
  includesPrivate: boolean;
};

type CalendarDay = ContributionDay | null;

function getGitHubUsername(profileUrl: string) {
  try {
    return new URL(profileUrl).pathname.split('/').filter(Boolean)[0] ?? '';
  } catch {
    return '';
  }
}

function buildWeeks(contributions: ContributionDay[]): CalendarDay[][] {
  if (contributions.length === 0) return [];

  const sortedDays = [...contributions].sort((a, b) => a.date.localeCompare(b.date));
  const weeks: CalendarDay[][] = [];
  let currentWeek: CalendarDay[] = Array(new Date(`${sortedDays[0].date}T00:00:00Z`).getUTCDay()).fill(null);

  sortedDays.forEach(day => {
    currentWeek.push(day);
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  });

  if (currentWeek.length > 0) {
    weeks.push([...currentWeek, ...Array(7 - currentWeek.length).fill(null)]);
  }

  return weeks;
}

const levelClasses = [
  'bg-slate-100 dark:bg-slate-800/70',
  'bg-emerald-200 dark:bg-emerald-950',
  'bg-emerald-400 dark:bg-emerald-800',
  'bg-emerald-500 dark:bg-emerald-600',
  'bg-emerald-700 dark:bg-emerald-400',
];

export default function GitHubContributions({ profileUrl }: { profileUrl: string }) {
  const username = useMemo(() => getGitHubUsername(profileUrl), [profileUrl]);
  const [data, setData] = useState<ContributionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requestVersion, setRequestVersion] = useState(0);
  const heatmapScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!username) return;

    const controller = new AbortController();

    fetch(`/api/github-contributions?username=${encodeURIComponent(username)}`, {
      signal: controller.signal,
    })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'GitHub 数据加载失败');
        return result as ContributionResponse;
      })
      .then(result => setData(result))
      .catch(fetchError => {
        if (fetchError.name !== 'AbortError') {
          setData(null);
          setError('暂时无法获取 GitHub 贡献记录');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [requestVersion, username]);

  const weeks = useMemo(() => buildWeeks(data?.contributions ?? []), [data]);
  const visibleError = username ? error : '请先在站点设置中填写 GitHub 主页地址';
  const isLoading = Boolean(username) && loading;

  useEffect(() => {
    if (isLoading || visibleError || weeks.length === 0) return;

    const frame = requestAnimationFrame(() => {
      const scrollContainer = heatmapScrollRef.current;
      if (scrollContainer) scrollContainer.scrollLeft = scrollContainer.scrollWidth;
    });

    return () => cancelAnimationFrame(frame);
  }, [isLoading, visibleError, weeks]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setRequestVersion(version => version + 1);
  };

  return (
    <section className="mb-8 p-5 md:p-8 bg-slate-50/70 dark:bg-slate-900/40 rounded-3xl border border-slate-200/60 dark:border-white/5 shadow-inner" aria-labelledby="github-contributions-title">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h3 id="github-contributions-title" className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
            <GitGraph size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            GitHub Contributions
          </h3>
          <div className="mt-1 text-xs md:text-sm text-slate-500 dark:text-slate-400">
            {isLoading ? '正在同步贡献记录...' : visibleError ? '贡献记录暂不可用' : `${data?.total ?? 0} contributions in the last year`}
          </div>
        </div>

        <div className="flex items-center gap-2 self-start">
          {username && (
            <a
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`打开 ${username} 的 GitHub 主页`}
              aria-label={`打开 ${username} 的 GitHub 主页`}
              className="w-8 h-8 grid place-items-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
            >
              <ExternalLink size={16} />
            </a>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="h-[132px] rounded-lg bg-slate-200/60 dark:bg-slate-800/60 animate-pulse" aria-hidden="true" />
      )}

      {!isLoading && visibleError && (
        <div className="h-[132px] flex flex-col items-center justify-center gap-3 text-sm font-bold text-slate-500 dark:text-slate-400">
          <span>{visibleError}</span>
          {username && (
            <button
              type="button"
              onClick={handleRetry}
              className="w-8 h-8 grid place-items-center text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 transition-colors"
              title="重新加载"
              aria-label="重新加载 GitHub 贡献记录"
            >
              <RefreshCw size={17} />
            </button>
          )}
        </div>
      )}

      {!isLoading && !visibleError && (
        <>
          <div className="flex gap-2">
            <div className="flex flex-col shrink-0">
              <div className="h-4 mb-1" />
              <div className="flex flex-col gap-[4px] text-[10px] text-slate-400">
                <div className="h-[11px] md:h-[13px]" />
                <div className="h-[11px] md:h-[13px] leading-none flex items-center">Mon</div>
                <div className="h-[11px] md:h-[13px]" />
                <div className="h-[11px] md:h-[13px] leading-none flex items-center">Wed</div>
                <div className="h-[11px] md:h-[13px]" />
                <div className="h-[11px] md:h-[13px] leading-none flex items-center">Fri</div>
                <div className="h-[11px] md:h-[13px]" />
              </div>
            </div>

            <div ref={heatmapScrollRef} className="flex-1 overflow-x-auto pb-4 custom-scrollbar">
              <div className="min-w-[700px]">
                <div className="flex gap-[4px] text-[10px] text-slate-400 mb-1 h-4">
                  {weeks.map((week, index) => {
                    const firstDay = week.find((day): day is ContributionDay => day !== null);
                    const dayOfMonth = firstDay ? Number(firstDay.date.slice(8, 10)) : 99;
                    return (
                      <div key={index} className="w-[11px] md:w-[13px] shrink-0 relative">
                        {firstDay && dayOfMonth <= 7 && (
                          <span className="absolute left-0 whitespace-nowrap">
                            {new Date(`${firstDay.date}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex gap-[4px]">
                  {weeks.map((week, weekIndex) => (
                    <div key={weekIndex} className="flex flex-col gap-[4px]">
                      {week.map((day, dayIndex) => day ? (
                        <div
                          key={day.date}
                          title={`${day.date}: ${day.count} contributions`}
                          className={`w-[11px] h-[11px] md:w-[13px] md:h-[13px] rounded-[3px] transition-colors hover:ring-2 hover:ring-emerald-500/50 ${levelClasses[day.level] ?? levelClasses[0]}`}
                        />
                      ) : (
                        <div key={`empty-${dayIndex}`} className="w-[11px] h-[11px] md:w-[13px] md:h-[13px]" />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 mt-2 text-[10px] md:text-xs font-bold text-slate-500">
            Less
            {levelClasses.map((className, level) => (
              <div key={level} className={`w-[11px] h-[11px] rounded-[3px] ${className}`} />
            ))}
            More
          </div>
        </>
      )}
    </section>
  );
}
