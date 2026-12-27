import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trophy, X } from 'lucide-react';
import { StandingsPayload } from '../types/betting';
import { TeamLogo } from './TeamLogo';
import { FormBoxes } from './FormBoxes';

export interface LeagueOption {
  slug: string;
  league: string;
  country: string;
  sport: string;
  sportLabel: string;
  hasDraw: boolean;
}

interface LeagueTableModalProps {
  isOpen: boolean;
  leagueSlug: string;
  leagues: LeagueOption[];
  onChangeLeague: (slug: string) => void;
  onClose: () => void;
}

export function LeagueTableModal({
  isOpen,
  leagueSlug,
  leagues,
  onChangeLeague,
  onClose,
}: LeagueTableModalProps) {
  const [data, setData] = useState<StandingsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [groupIndex, setGroupIndex] = useState(0);

  const loadStandings = useCallback(async (slug: string, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ leagueSlug: slug });
      if (force) qs.set('refresh', '1');
      const res = await fetch(`/api/standings?${qs.toString()}`);
      const json = (await res.json()) as StandingsPayload & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Table unavailable for this league.');
      }
      setData(json);
      setGroupIndex(0);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to load league table.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && leagueSlug) {
      loadStandings(leagueSlug, false);
    }
  }, [isOpen, leagueSlug, loadStandings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeGroup = data?.groups?.[groupIndex] || data?.groups?.[0];
  const hasAnyForm = Boolean(activeGroup?.rows?.some((r) => r.form.length > 0));
  const isUsSport =
    data?.sport === 'basketball' ||
    data?.sport === 'american_football' ||
    data?.sport === 'baseball';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="League table"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-4xl max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] shadow-2xl overflow-hidden animate-sheet-up sm:animate-fade-slide-up">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 border-b border-neutral-200 dark:border-[#23282D] flex flex-wrap items-center justify-between gap-3 bg-neutral-50 dark:bg-[#101316]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg text-neutral-900 dark:text-white truncate">
                {data?.league || leagues.find((l) => l.slug === leagueSlug)?.league || 'League Table'}
              </h2>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Real-time standings</span>
                {data?.country && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{data.country}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {leagues.length > 0 && (
              <select
                value={leagueSlug}
                onChange={(e) => onChangeLeague(e.target.value)}
                aria-label="Choose league table"
                className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] text-xs font-medium text-neutral-900 dark:text-neutral-100 max-w-[175px] cursor-pointer"
              >
                {leagues.map((lg) => (
                  <option key={lg.slug} value={lg.slug}>
                    {lg.league}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => loadStandings(leagueSlug, true)}
              aria-label="Refresh standings"
              className="min-h-[34px] min-w-[34px] rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-white dark:bg-[#1B2025] text-neutral-700 dark:text-neutral-300 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close league table"
              className="min-h-[34px] min-w-[34px] rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-white dark:bg-[#1B2025] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Conference / Group Tabs (NBA, NFL, NHL, MLB, etc.) */}
        {data && data.groups.length > 1 && (
          <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-neutral-200 dark:border-[#23282D] flex items-center gap-1.5 overflow-x-auto bg-white dark:bg-[#14171A]">
            {data.groups.map((grp, idx) => (
              <button
                key={grp.name}
                type="button"
                onClick={() => setGroupIndex(idx)}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  groupIndex === idx
                    ? 'bg-emerald-600 text-white'
                    : 'bg-neutral-100 dark:bg-[#1B2025] text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-[#23282D]'
                }`}
              >
                {grp.name}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-auto">
          {loading && !data ? (
            <div className="p-5 space-y-2.5">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="h-9 rounded-lg bg-neutral-100 dark:bg-[#1B2025] animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{error}</p>
              <button
                type="button"
                onClick={() => loadStandings(leagueSlug, true)}
                className="min-h-[38px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : activeGroup && activeGroup.rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-neutral-100 dark:bg-[#101316] text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-[#23282D]">
                  <tr>
                    <th className="py-2.5 pl-4 pr-2 w-10 text-center">#</th>
                    <th className="py-2.5 px-2 sticky left-0 bg-neutral-100 dark:bg-[#101316] min-w-[170px]">
                      Team
                    </th>
                    <th className="py-2.5 px-2 text-center tabular-nums">GP</th>
                    <th className="py-2.5 px-2 text-center tabular-nums">W</th>
                    {data?.hasDraw && <th className="py-2.5 px-2 text-center tabular-nums">D</th>}
                    <th className="py-2.5 px-2 text-center tabular-nums">L</th>
                    <th className="py-2.5 px-2 text-center tabular-nums hidden sm:table-cell">
                      {isUsSport ? 'PF' : 'GF'}
                    </th>
                    <th className="py-2.5 px-2 text-center tabular-nums hidden sm:table-cell">
                      {isUsSport ? 'PA' : 'GA'}
                    </th>
                    <th className="py-2.5 px-2 text-center tabular-nums">
                      {isUsSport ? 'DIFF' : 'GD'}
                    </th>
                    {hasAnyForm && (
                      <th className="py-2.5 px-2 text-center">Form</th>
                    )}
                    {isUsSport ? (
                      <>
                        <th className="py-2.5 px-2 text-center tabular-nums">PCT</th>
                        <th className="py-2.5 pl-2 pr-4 text-center tabular-nums">STRK</th>
                      </>
                    ) : (
                      <th className="py-2.5 pl-2 pr-4 text-center tabular-nums text-neutral-900 dark:text-white">
                        PTS
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200/80 dark:divide-[#1F2429]">
                  {activeGroup.rows.map((row) => {
                    const isTopZone = row.rank <= 4;
                    const isRelegation =
                      !isUsSport &&
                      activeGroup.rows.length >= 16 &&
                      row.rank >= activeGroup.rows.length - 2;
                    return (
                      <tr
                        key={`${row.rank}-${row.teamName}`}
                        className="hover:bg-neutral-50 dark:hover:bg-[#191D21] transition-colors"
                      >
                        <td
                          className={`py-2.5 pl-4 pr-2 text-center font-mono font-bold tabular-nums border-l-2 ${
                            isTopZone
                              ? 'border-l-emerald-500 text-emerald-700 dark:text-emerald-400'
                              : isRelegation
                                ? 'border-l-rose-500 text-rose-600 dark:text-rose-400'
                                : 'border-l-transparent text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {row.rank}
                        </td>
                        <td className="py-2.5 px-2 sticky left-0 bg-white dark:bg-[#14171A]">
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamLogo
                              src={row.logo}
                              name={row.teamName}
                              shortCode={row.shortName}
                              size="sm"
                            />
                            <span className="font-display font-semibold text-neutral-900 dark:text-neutral-100 truncate max-w-[165px] sm:max-w-[240px]">
                              {row.teamName}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                          {row.played}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                          {row.wins}
                        </td>
                        {data?.hasDraw && (
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                            {row.draws}
                          </td>
                        )}
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {row.losses}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-neutral-600 dark:text-neutral-400 hidden sm:table-cell">
                          {row.gf}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-neutral-600 dark:text-neutral-400 hidden sm:table-cell">
                          {row.ga}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums font-medium text-neutral-700 dark:text-neutral-300">
                          {row.diff}
                        </td>
                        {hasAnyForm && (
                          <td className="py-2.5 px-2 text-center">
                            <div className="inline-flex justify-center">
                              <FormBoxes form={row.form} size="sm" max={5} emptyLabel="—" />
                            </div>
                          </td>
                        )}
                        {isUsSport ? (
                          <>
                            <td className="py-2.5 px-2 text-center font-mono font-bold tabular-nums text-neutral-900 dark:text-white">
                              {row.pct || row.points}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-center font-mono font-semibold tabular-nums text-neutral-600 dark:text-neutral-300">
                              {row.streak || '—'}
                            </td>
                          </>
                        ) : (
                          <td className="py-2.5 pl-2 pr-4 text-center font-mono text-sm font-extrabold tabular-nums text-neutral-900 dark:text-white">
                            {row.points}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-neutral-500">
              No standings data available yet for this league.
            </div>
          )}
        </div>

        {/* Legend Footer */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-neutral-200 dark:border-[#23282D] bg-neutral-50 dark:bg-[#101316] flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-emerald-600 inline-block" /> Win
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-amber-500 inline-block" /> Draw
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-rose-600 inline-block" /> Loss
            </span>
          </div>
          <span>Green border: Top positions{!isUsSport ? ' · Red border: Drop zone' : ''}</span>
        </div>
      </div>
    </div>
  );
}
