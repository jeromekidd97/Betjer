import { useState } from 'react';
import { BarChart3, Bell, BellRing, ChevronDown, ChevronUp, Lock, Radio } from 'lucide-react';
import { BetslipItem, LiveMatch } from '../types/betting';
import { formatOdds } from '../utils/ugx';
import { TeamLogo } from './TeamLogo';
import { FormBoxes, parseFormString } from './FormBoxes';

interface MatchCardProps {
  match: LiveMatch;
  betslip: BetslipItem[];
  isActiveTheater: boolean;
  isAlerted?: boolean;
  onToggleAlert?: (match: LiveMatch) => void;
  onToggleSelection: (item: BetslipItem) => void;
  onWatchMatch: (matchId: string) => void;
  onOpenStats: (match: LiveMatch) => void;
  index: number;
}

export function MatchCard({
  match,
  betslip,
  isActiveTheater,
  isAlerted = false,
  onToggleAlert,
  onToggleSelection,
  onWatchMatch,
  onOpenStats,
  index,
}: MatchCardProps) {
  const [expanded, setExpanded] = useState(false);

  const isClosed = match.status === 'finished' || Boolean(match.hasPassed);
  const isUpcoming = match.status === 'upcoming' && !isClosed;
  const showScores = match.status === 'live' || match.status === 'finished' || Boolean(match.hasPassed);
  const homeScoreText = match.homeScoreDisplay ?? String(match.homeScore);
  const awayScoreText = match.awayScoreDisplay ?? String(match.awayScore);
  const homeForm = parseFormString(match.homeForm);
  const awayForm = parseFormString(match.awayForm);
  const favoriteSide =
    !isClosed && match.odds.home !== match.odds.away
      ? match.odds.home < match.odds.away
        ? 'home'
        : 'away'
      : null;

  const isSelected = (marketName: string, optionId: string) =>
    betslip.some(
      (b) => b.matchId === match.id && b.marketName === marketName && b.selectionId === optionId
    );

  const selectOdd = (marketName: string, optionId: string, label: string, odds: number) => {
    if (isClosed) return;
    onToggleSelection({
      matchId: match.id,
      homeTeam: match.homeTeam,
      awayTeam: match.awayTeam,
      homeLogo: match.homeLogo,
      awayLogo: match.awayLogo,
      league: match.league,
      kickoff: match.kickoff,
      eventDateIso: match.eventDateIso,
      marketName,
      selectionId: optionId,
      selectionLabel: label,
      odds,
      isLive: match.status === 'live',
    });
  };

  const mainOdds = match.hasDraw
    ? [
        { id: '1', label: '1', value: match.odds.home, prev: match.prevOdds?.home },
        { id: 'X', label: 'X', value: match.odds.draw, prev: match.prevOdds?.draw },
        { id: '2', label: '2', value: match.odds.away, prev: match.prevOdds?.away },
      ]
    : [
        { id: '1', label: '1', value: match.odds.home, prev: match.prevOdds?.home },
        { id: '2', label: '2', value: match.odds.away, prev: match.prevOdds?.away },
      ];

  return (
    <div
      style={{ animationDelay: `${Math.min(index * 24, 200)}ms` }}
      className={`animate-fade-slide-up border-b border-neutral-200 dark:border-[#23282D] last:border-b-0 transition-colors ${
        isActiveTheater
          ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.07]'
          : 'bg-white dark:bg-[#14171A] hover:bg-neutral-50/80 dark:hover:bg-[#191D21]'
      }`}
    >
      <div className="px-4 py-3.5 sm:px-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400 mb-2">
            {match.status === 'live' ? (
              <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                LIVE · {match.kickoff}
              </span>
            ) : isClosed ? (
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums">
                <Lock className="w-3 h-3" />
                Passed · {match.kickoff} · {match.dateLabel}
              </span>
            ) : (
              <span className="tabular-nums font-medium text-neutral-700 dark:text-neutral-300">
                {match.kickoff}
              </span>
            )}

            <span aria-hidden="true">·</span>
            <span className="truncate">{match.sportLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{match.country}</span>

            <div className="ml-auto sm:ml-1 flex items-center gap-1.5">
              {isUpcoming && onToggleAlert && (
                <button
                  type="button"
                  onClick={() => onToggleAlert(match)}
                  aria-pressed={isAlerted}
                  aria-label={
                    isAlerted
                      ? `Remove start alert for ${match.homeTeam} vs ${match.awayTeam}`
                      : `Notify me when ${match.homeTeam} vs ${match.awayTeam} starts`
                  }
                  title={isAlerted ? 'Alert set — tap to turn off' : 'Notify when match starts'}
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-md border cursor-pointer transition-colors ${
                    isAlerted
                      ? 'bg-amber-500 border-amber-400 text-neutral-950'
                      : 'border-neutral-200 dark:border-[#2A3036] bg-neutral-100/80 dark:bg-[#1B2025] text-neutral-500 dark:text-neutral-400 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-400'
                  }`}
                >
                  {isAlerted ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenStats(match)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-neutral-200 dark:border-[#2A3036] bg-neutral-100/80 dark:bg-[#1B2025] text-neutral-700 dark:text-neutral-300 hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                <BarChart3 className="w-3 h-3" />
                Stats
              </button>

              {match.status === 'live' ? (
                <button
                  type="button"
                  onClick={() => onWatchMatch(match.id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                >
                  <Radio className="w-3 h-3 animate-pulse" />
                  {isActiveTheater ? 'Watching Live' : 'Watch Live'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onWatchMatch(match.id)}
                  className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer whitespace-nowrap"
                >
                  {isClosed ? 'Scores' : 'Details'}
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenStats(match)}
            className="w-full text-left space-y-1.5 cursor-pointer group"
            title="Tap to view match stats and previous game history"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamLogo
                  src={match.homeLogo}
                  name={match.homeTeam}
                  shortCode={match.shortHome}
                  size="md"
                />
                <span className="font-display font-semibold text-[15px] text-neutral-900 dark:text-neutral-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                  {match.homeTeam}
                </span>
                {favoriteSide === 'home' && (
                  <span
                    title="Most likely to win"
                    aria-label="Most likely to win"
                    className="shrink-0 text-xs leading-none"
                  >
                    📌
                  </span>
                )}
                {homeForm.length > 0 && (
                  <span className="hidden sm:inline-flex">
                    <FormBoxes form={homeForm} size="xs" max={5} />
                  </span>
                )}
              </div>
              {showScores && (
                <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0 text-right max-w-[42%] truncate">
                  {homeScoreText}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamLogo
                  src={match.awayLogo}
                  name={match.awayTeam}
                  shortCode={match.shortAway}
                  size="md"
                />
                <span className="font-display font-semibold text-[15px] text-neutral-900 dark:text-neutral-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                  {match.awayTeam}
                </span>
                {favoriteSide === 'away' && (
                  <span
                    title="Most likely to win"
                    aria-label="Most likely to win"
                    className="shrink-0 text-xs leading-none"
                  >
                    📌
                  </span>
                )}
                {awayForm.length > 0 && (
                  <span className="hidden sm:inline-flex">
                    <FormBoxes form={awayForm} size="xs" max={5} />
                  </span>
                )}
              </div>
              {showScores && (
                <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0 text-right max-w-[42%] truncate">
                  {awayScoreText}
                </span>
              )}
            </div>
          </button>
        </div>

        {/* Odds buttons — locked when match has passed */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isClosed ? (
            <div className="flex-1 lg:flex-none lg:w-[240px] min-h-[44px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] flex items-center justify-center gap-1.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              <Lock className="w-3.5 h-3.5" />
              Betting Closed · Final
            </div>
          ) : (
            <>
              {mainOdds.map((opt) => {
                const active = isSelected('1X2', opt.id);
                const trendUp = opt.prev !== undefined && opt.value > opt.prev;
                const trendDown = opt.prev !== undefined && opt.value < opt.prev;
                return (
                  <button
                    key={`${opt.id}-${opt.value}`}
                    type="button"
                    onClick={() => selectOdd('1X2', opt.id, opt.label, opt.value)}
                    aria-pressed={active}
                    className={`min-h-[46px] flex-1 sm:flex-none sm:w-[74px] px-2.5 py-1.5 rounded-lg border text-center transition-all duration-150 active:scale-[0.95] cursor-pointer select-none ${
                      active
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                        : 'bg-neutral-100/90 dark:bg-[#1B2025] border-neutral-200 dark:border-[#2A3036] text-neutral-900 dark:text-neutral-100 hover:border-emerald-500/60'
                    } ${trendUp && !active ? 'animate-odd-up' : ''} ${trendDown && !active ? 'animate-odd-down' : ''}`}
                  >
                    <span
                      className={`block text-[10px] leading-none mb-1 font-medium ${
                        active ? 'text-emerald-100' : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span className="block font-mono text-[13px] font-bold leading-none tabular-nums">
                      {formatOdds(opt.value)}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-expanded={expanded}
                aria-label={`Extra markets for ${match.homeTeam} vs ${match.awayTeam}`}
                className="min-h-[46px] min-w-[44px] px-2 rounded-lg border border-neutral-200 dark:border-[#2A3036] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer"
              >
                <span>+{match.hasDraw ? '3' : '1'}</span>
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </>
          )}
        </div>
      </div>

      {expanded && !isClosed && (
        <div
          className={`px-4 pb-4 sm:px-5 pt-2.5 border-t border-dashed border-neutral-200 dark:border-[#23282D] grid grid-cols-1 gap-3 bg-neutral-50/70 dark:bg-[#101316] animate-fade-slide-up ${
            match.hasDraw ? 'sm:grid-cols-3' : 'sm:grid-cols-1'
          }`}
        >
          {match.hasDraw && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">Double Chance</div>
              <div className="flex gap-1.5">
                {[
                  { id: '1X', label: '1X', value: match.odds.dc1X },
                  { id: '12', label: '12', value: match.odds.dc12 },
                  { id: 'X2', label: 'X2', value: match.odds.dcX2 },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectOdd('Double Chance', opt.id, opt.label, opt.value)}
                    className={`min-h-[38px] flex-1 rounded-md border text-center cursor-pointer ${
                      isSelected('Double Chance', opt.id)
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-white dark:bg-[#191D21] border-neutral-200 dark:border-[#2A3036] text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    <span className="block text-[10px] opacity-75">{opt.label}</span>
                    <span className="block font-mono text-xs font-bold tabular-nums">{formatOdds(opt.value)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {match.sport === 'football' ? 'Over / Under 2.5' : 'Total Over / Under'}
            </div>
            <div className="flex gap-1.5">
              {[
                { id: 'O2.5', label: 'Over', value: match.odds.over25 },
                { id: 'U2.5', label: 'Under', value: match.odds.under25 },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selectOdd('Total Over / Under', opt.id, opt.label, opt.value)}
                  className={`min-h-[38px] flex-1 rounded-md border text-center cursor-pointer ${
                    isSelected('Total Over / Under', opt.id)
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-white dark:bg-[#191D21] border-neutral-200 dark:border-[#2A3036] text-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  <span className="block text-[10px] opacity-75">{opt.label}</span>
                  <span className="block font-mono text-xs font-bold tabular-nums">{formatOdds(opt.value)}</span>
                </button>
              ))}
            </div>
          </div>

          {match.hasDraw && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">Both Teams Score</div>
              <div className="flex gap-1.5">
                {[
                  { id: 'YES', label: 'Yes', value: match.odds.bttsYes },
                  { id: 'NO', label: 'No', value: match.odds.bttsNo },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectOdd('BTTS', opt.id, opt.label, opt.value)}
                    className={`min-h-[38px] flex-1 rounded-md border text-center cursor-pointer ${
                      isSelected('BTTS', opt.id)
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-white dark:bg-[#191D21] border-neutral-200 dark:border-[#2A3036] text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    <span className="block text-[10px] opacity-75">{opt.label}</span>
                    <span className="block font-mono text-xs font-bold tabular-nums">{formatOdds(opt.value)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
