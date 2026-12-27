import { useEffect, useState } from 'react';
import { BarChart3, Clock, Trophy, X } from 'lucide-react';
import { LiveMatch, MatchStatsPayload, RecentGameResult } from '../types/betting';
import { TeamLogo } from './TeamLogo';
import { FormBoxes, parseFormString, summarizeForm } from './FormBoxes';

interface MatchStatsModalProps {
  match: LiveMatch | null;
  onClose: () => void;
  onOpenLeagueTable: (leagueSlug: string) => void;
}

const RESULT_BADGE: Record<RecentGameResult['result'], string> = {
  W: 'bg-emerald-600 text-white',
  D: 'bg-amber-500 text-neutral-950',
  L: 'bg-rose-600 text-white',
};

function parseStatNumber(raw: string): number {
  const cleaned = raw.replace('%', '').trim();
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function MatchStatsModal({ match, onClose, onOpenLeagueTable }: MatchStatsModalProps) {
  const [payload, setPayload] = useState<MatchStatsPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!match) {
      setPayload(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setPayload(null);

    const params = new URLSearchParams({
      matchId: match.id,
      leagueSlug: match.leagueSlug,
      homeTeam: match.homeTeam,
      awayTeam: match.awayTeam,
      homeScore: match.homeScoreDisplay ?? String(match.homeScore),
      awayScore: match.awayScoreDisplay ?? String(match.awayScore),
      status: match.status,
      kickoff: match.kickoff,
      dateLabel: match.dateLabel,
    });
    if (match.homeTeamId) params.set('homeTeamId', match.homeTeamId);
    if (match.awayTeamId) params.set('awayTeamId', match.awayTeamId);
    if (match.homeLogo) params.set('homeLogo', match.homeLogo);
    if (match.awayLogo) params.set('awayLogo', match.awayLogo);
    if (match.homeForm) params.set('homeForm', match.homeForm);
    if (match.awayForm) params.set('awayForm', match.awayForm);
    if (match.homeRecord) params.set('homeRecord', match.homeRecord);
    if (match.awayRecord) params.set('awayRecord', match.awayRecord);

    fetch(`/api/match-stats?${params.toString()}`)
      .then((r) => r.json())
      .then((data: MatchStatsPayload) => {
        if (!cancelled) setPayload(data);
      })
      .catch(() => {
        // Keep immediate fallback from match object
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [match]);

  useEffect(() => {
    if (!match) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [match, onClose]);

  if (!match) return null;

  const homeLogo = payload?.homeLogo || match.homeLogo;
  const awayLogo = payload?.awayLogo || match.awayLogo;
  const homeScoreText = match.homeScoreDisplay ?? String(match.homeScore);
  const awayScoreText = match.awayScoreDisplay ?? String(match.awayScore);
  const homeForm = payload?.homeForm?.length ? payload.homeForm : parseFormString(match.homeForm);
  const awayForm = payload?.awayForm?.length ? payload.awayForm : parseFormString(match.awayForm);
  const homeGames = payload?.homeRecentGames ?? [];
  const awayGames = payload?.awayRecentGames ?? [];
  const stats = payload?.stats ?? [];
  const keyEvents = payload?.keyEvents?.length ? payload.keyEvents : match.events;
  const canOpenTable = match.sport !== 'mma' && match.sport !== 'tennis' && match.sport !== 'cricket';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Match stats and form history"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-3xl max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] shadow-2xl overflow-hidden animate-sheet-up sm:animate-fade-slide-up">
        {/* Top bar */}
        <div className="px-4 py-3 sm:px-6 border-b border-neutral-200 dark:border-[#23282D] bg-neutral-50 dark:bg-[#101316] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-display font-bold text-sm text-neutral-900 dark:text-white truncate">
              Match Stats · {match.league}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {canOpenTable && (
              <button
                type="button"
                onClick={() => onOpenLeagueTable(match.leagueSlug)}
                className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600/12 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5" />
                League Table
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close match stats"
              className="min-h-[32px] min-w-[32px] rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-white dark:bg-[#1B2025] text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Scoreboard Header with Team Logos */}
          <div className="rounded-xl bg-neutral-100/80 dark:bg-[#0F1215] border border-neutral-200 dark:border-[#23282D] p-4 sm:p-5">
            <div className="text-center text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mb-3 flex items-center justify-center gap-1.5">
              {match.status === 'live' ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE · {match.kickoff}
                </span>
              ) : (
                <>
                  <Clock className="w-3 h-3" />
                  <span>
                    {match.status === 'finished' || match.hasPassed
                      ? `Final · ${match.dateLabel}`
                      : match.kickoff}
                  </span>
                </>
              )}
            </div>

            {(() => {
              const isClosed = match.status === 'finished' || Boolean(match.hasPassed);
              const favoriteSide =
                !isClosed && match.odds.home !== match.odds.away
                  ? match.odds.home < match.odds.away
                    ? 'home'
                    : 'away'
                  : null;
              return (
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
                  <div className="flex flex-col items-center text-center gap-2 min-w-0">
                    <TeamLogo src={homeLogo} name={match.homeTeam} shortCode={match.shortHome} size="lg" />
                    <div className="font-display font-bold text-sm sm:text-base text-neutral-900 dark:text-white leading-tight line-clamp-2 inline-flex items-center justify-center gap-1">
                      <span>{match.homeTeam}</span>
                      {favoriteSide === 'home' && (
                        <span title="Most likely to win" aria-label="Most likely to win" className="text-sm shrink-0">
                          📌
                        </span>
                      )}
                    </div>
                    {(payload?.homeRecord || match.homeRecord) && (
                      <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {payload?.homeRecord || match.homeRecord}
                      </span>
                    )}
                  </div>

                  <div className="text-center">
                    <div className="font-mono font-extrabold text-2xl sm:text-3xl text-neutral-900 dark:text-white tabular-nums tracking-tight whitespace-nowrap">
                      {match.status === 'upcoming' ? 'VS' : `${homeScoreText} – ${awayScoreText}`}
                    </div>
                  </div>

                  <div className="flex flex-col items-center text-center gap-2 min-w-0">
                    <TeamLogo src={awayLogo} name={match.awayTeam} shortCode={match.shortAway} size="lg" />
                    <div className="font-display font-bold text-sm sm:text-base text-neutral-900 dark:text-white leading-tight line-clamp-2 inline-flex items-center justify-center gap-1">
                      <span>{match.awayTeam}</span>
                      {favoriteSide === 'away' && (
                        <span title="Most likely to win" aria-label="Most likely to win" className="text-sm shrink-0">
                          📌
                        </span>
                      )}
                    </div>
                    {(payload?.awayRecord || match.awayRecord) && (
                      <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {payload?.awayRecord || match.awayRecord}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Previous Games / Form Boxes */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-neutral-900 dark:text-white">
                Previous Games (Last 5)
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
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
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  team: match.homeTeam,
                  logo: homeLogo,
                  shortCode: match.shortHome,
                  form: homeForm,
                  games: homeGames,
                },
                {
                  team: match.awayTeam,
                  logo: awayLogo,
                  shortCode: match.shortAway,
                  form: awayForm,
                  games: awayGames,
                },
              ].map((side) => (
                <div
                  key={side.team}
                  className="rounded-xl border border-neutral-200 dark:border-[#23282D] bg-neutral-50/70 dark:bg-[#101316] p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamLogo src={side.logo} name={side.team} shortCode={side.shortCode} size="sm" />
                      <span className="font-display font-bold text-xs sm:text-sm text-neutral-900 dark:text-white truncate">
                        {side.team}
                      </span>
                    </div>
                  </div>

                  {/* Green / Amber / Red Boxes */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {loading && side.form.length === 0 ? (
                      <div className="flex gap-1">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <div
                            key={i}
                            className="w-7 h-7 rounded-md bg-neutral-200 dark:bg-[#1E2328] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : (
                      <FormBoxes
                        form={side.form}
                        size="md"
                        max={5}
                        emptyLabel="No recent match history available"
                      />
                    )}
                    {side.form.length > 0 && (
                      <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                        {summarizeForm(side.form.slice(-5))}
                      </span>
                    )}
                  </div>

                  {/* Detailed Recent Match Rows */}
                  {side.games.length > 0 && (
                    <div className="divide-y divide-neutral-200/80 dark:divide-[#1F2429] border-t border-neutral-200/80 dark:border-[#1F2429] pt-1">
                      {side.games.map((g, idx) => (
                        <div
                          key={`${g.date}-${g.opponent}-${idx}`}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-[4px] font-mono text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${RESULT_BADGE[g.result]}`}
                            >
                              {g.result}
                            </span>
                            {g.opponentLogo && (
                              <TeamLogo src={g.opponentLogo} name={g.opponent} size="xs" />
                            )}
                            <span className="truncate text-neutral-800 dark:text-neutral-200">
                              {g.opponent}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold tabular-nums text-neutral-900 dark:text-white">
                              {g.score}
                            </span>
                            {g.date && (
                              <span className="text-[10px] text-neutral-400 tabular-nums w-11 text-right">
                                {g.date}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Match Statistics Comparison Bars */}
          {stats.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-display font-bold text-sm text-neutral-900 dark:text-white">
                Match Statistics
              </h3>
              <div className="rounded-xl border border-neutral-200 dark:border-[#23282D] bg-neutral-50/70 dark:bg-[#101316] p-4 space-y-3">
                {stats.map((row) => {
                  const hv = parseStatNumber(row.homeValue);
                  const av = parseStatNumber(row.awayValue);
                  const total = hv + av;
                  const hPct = total > 0 ? Math.round((hv / total) * 100) : 50;
                  const aPct = 100 - hPct;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold tabular-nums text-neutral-900 dark:text-white w-14">
                          {row.homeValue}
                        </span>
                        <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 text-center truncate px-2">
                          {row.label}
                        </span>
                        <span className="font-mono font-bold tabular-nums text-neutral-900 dark:text-white w-14 text-right">
                          {row.awayValue}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden bg-neutral-200 dark:bg-[#1F2429] flex gap-0.5">
                        <div
                          className="h-full bg-emerald-600 rounded-l-full transition-all"
                          style={{ width: `${hPct}%` }}
                        />
                        <div
                          className="h-full bg-sky-500 rounded-r-full transition-all"
                          style={{ width: `${aPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Key Events */}
          {keyEvents.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-display font-bold text-sm text-neutral-900 dark:text-white">
                Key Match Events
              </h3>
              <div className="rounded-xl border border-neutral-200 dark:border-[#23282D] divide-y divide-neutral-200/80 dark:divide-[#1F2429] bg-neutral-50/70 dark:bg-[#101316]">
                {keyEvents.map((ev, idx) => (
                  <div key={`${ev.minute}-${idx}`} className="px-3.5 py-2 flex items-center gap-3 text-xs">
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0 w-10">
                      {ev.minute || '•'}
                    </span>
                    <span className="text-neutral-800 dark:text-neutral-200">{ev.text}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {loading && stats.length === 0 && homeGames.length === 0 && awayGames.length === 0 && (
            <div className="text-center text-xs text-neutral-500 dark:text-neutral-400 py-2">
              Loading full game history &amp; stats...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
