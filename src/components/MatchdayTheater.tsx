import { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, Flame, Lock, Shield, Sparkles, Trophy } from 'lucide-react';
import { BetslipItem, LiveMatch } from '../types/betting';
import { formatOdds } from '../utils/ugx';
import { TeamLogo } from './TeamLogo';

const THEATER_BG = '/src/assets/images/hero_stadium_night_1798301071822.jpg';

interface MatchdayTheaterProps {
  activeMatch: LiveMatch;
  channelMatches: LiveMatch[];
  betslip: BetslipItem[];
  onSelectChannel: (matchId: string) => void;
  onToggleSelection: (item: BetslipItem) => void;
  onOpenStats: (match: LiveMatch) => void;
  onOpenLeagueTable: (leagueSlug: string) => void;
}

interface FloatingReaction {
  id: number;
  label: string;
  left: number;
}

export function MatchdayTheater({
  activeMatch,
  channelMatches,
  betslip,
  onSelectChannel,
  onToggleSelection,
  onOpenStats,
  onOpenLeagueTable,
}: MatchdayTheaterProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [reactionCounts, setReactionCounts] = useState({ goal: 18, fire: 42, save: 9, card: 4 });
  const [goalFlash, setGoalFlash] = useState<string | null>(null);
  const [prevScoreKey, setPrevScoreKey] = useState(
    `${activeMatch.id}:${activeMatch.homeScore}-${activeMatch.awayScore}`
  );

  const isClosed = activeMatch.status === 'finished' || Boolean(activeMatch.hasPassed);
  const isLive = activeMatch.status === 'live';
  const homeScoreText = activeMatch.homeScoreDisplay ?? String(activeMatch.homeScore);
  const awayScoreText = activeMatch.awayScoreDisplay ?? String(activeMatch.awayScore);

  useEffect(() => {
    const nextKey = `${activeMatch.id}:${activeMatch.homeScore}-${activeMatch.awayScore}`;
    const [prevId, prevScores] = prevScoreKey.split(':');
    if (
      prevId === activeMatch.id &&
      prevScores !== `${activeMatch.homeScore}-${activeMatch.awayScore}`
    ) {
      setGoalFlash(`${activeMatch.homeTeam} ${homeScoreText} – ${awayScoreText} ${activeMatch.awayTeam}`);
      const t = window.setTimeout(() => setGoalFlash(null), 2600);
      setPrevScoreKey(nextKey);
      return () => window.clearTimeout(t);
    }
    setPrevScoreKey(nextKey);
  }, [
    activeMatch.id,
    activeMatch.homeScore,
    activeMatch.awayScore,
    activeMatch.homeTeam,
    activeMatch.awayTeam,
    homeScoreText,
    awayScoreText,
    prevScoreKey,
  ]);

  const fireReaction = (key: keyof typeof reactionCounts, label: string) => {
    const id = Date.now() + Math.random();
    const left = 16 + Math.random() * 68;
    setReactions((prev) => [...prev.slice(-8), { id, label, left }]);
    setReactionCounts((prev) => ({ ...prev, [key]: prev[key] + 1 }));
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 1450);
  };

  const quickOptions = activeMatch.hasDraw
    ? [
        { id: '1', label: '1', value: activeMatch.odds.home, market: '1X2' },
        { id: 'X', label: 'X', value: activeMatch.odds.draw, market: '1X2' },
        { id: '2', label: '2', value: activeMatch.odds.away, market: '1X2' },
        { id: 'O2.5', label: 'Over', value: activeMatch.odds.over25, market: 'Total Over / Under' },
      ]
    : [
        { id: '1', label: '1', value: activeMatch.odds.home, market: '1X2' },
        { id: '2', label: '2', value: activeMatch.odds.away, market: '1X2' },
        { id: 'O2.5', label: 'Over', value: activeMatch.odds.over25, market: 'Total Over / Under' },
      ];

  const isSelected = (market: string, optionId: string) =>
    betslip.some(
      (b) => b.matchId === activeMatch.id && b.marketName === market && b.selectionId === optionId
    );

  const latestEvent = activeMatch.events[activeMatch.events.length - 1];

  return (
    <div className="space-y-3 animate-fade-slide-up">
      {/* 16:9 Live Match Center */}
      <div className="relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-[#23282D] bg-[#0B1110] aspect-[16/10] sm:aspect-[21/9]">
        {!imgFailed && (
          <img
            key={activeMatch.id}
            src={THEATER_BG}
            alt="Live stadium scoreboard"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover animate-ken-burns opacity-75"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/48 to-black/60" />

        {/* Floating Crowd Reactions */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {reactions.map((r) => (
            <span
              key={r.id}
              style={{ left: `${r.left}%`, bottom: '20%' }}
              className="absolute text-xs font-display font-bold px-2.5 py-1 rounded-full bg-black/65 text-white border border-white/25 animate-float-reaction"
            >
              {r.label}
            </span>
          ))}
        </div>

        {/* Score Update Flash Banner */}
        {goalFlash && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 flex justify-center px-4 pointer-events-none">
            <div className="animate-goal-banner px-6 py-3 rounded-xl bg-emerald-600/95 text-white border border-emerald-300/60 shadow-2xl text-center">
              <div className="text-[11px] font-semibold tracking-widest uppercase">
                Live Score Update
              </div>
              <div className="font-display font-extrabold text-lg sm:text-2xl tabular-nums">
                {goalFlash}
              </div>
            </div>
          </div>
        )}

        {/* Broadcast Overlay Layout */}
        <div className="relative h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          {/* Top bar: Live score bug + Stats & League Table quick actions */}
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center rounded-lg overflow-hidden bg-black/80 border border-white/15 backdrop-blur-md text-white shadow-lg">
              <span
                className={`px-2.5 py-1.5 text-[10px] font-mono font-bold tabular-nums whitespace-nowrap inline-flex items-center gap-1.5 ${
                  isLive ? 'bg-emerald-600 text-white' : 'bg-neutral-700 text-neutral-200'
                }`}
              >
                {isLive && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                {isLive ? `LIVE ${activeMatch.kickoff}` : isClosed ? `FINAL · ${activeMatch.dateLabel}` : activeMatch.kickoff}
              </span>
              <span className="px-2.5 py-1.5 font-mono text-xs font-bold tabular-nums flex items-center gap-1.5 whitespace-nowrap">
                <TeamLogo
                  src={activeMatch.homeLogo}
                  name={activeMatch.homeTeam}
                  shortCode={activeMatch.shortHome}
                  size="xs"
                  onDark
                />
                <span>{activeMatch.shortHome}</span>
                <span className="text-emerald-400">
                  {homeScoreText}–{awayScoreText}
                </span>
                <span>{activeMatch.shortAway}</span>
                <TeamLogo
                  src={activeMatch.awayLogo}
                  name={activeMatch.awayTeam}
                  shortCode={activeMatch.shortAway}
                  size="xs"
                  onDark
                />
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenStats(activeMatch)}
                className="min-h-[30px] px-2.5 rounded-lg bg-black/75 hover:bg-emerald-600/90 border border-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Stats &amp; Form
              </button>
              {activeMatch.sport !== 'mma' &&
                activeMatch.sport !== 'tennis' &&
                activeMatch.sport !== 'cricket' && (
                  <button
                    type="button"
                    onClick={() => onOpenLeagueTable(activeMatch.leagueSlug)}
                    className="min-h-[30px] px-2.5 rounded-lg bg-black/75 hover:bg-emerald-600/90 border border-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer whitespace-nowrap"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Table
                  </button>
                )}
            </div>
          </div>

          {/* Center headline with Team Logos */}
          <div className="space-y-1 max-w-3xl">
            <div className="text-xs font-medium text-emerald-300">
              {activeMatch.sportLabel} · {activeMatch.league} · {activeMatch.country}
            </div>
            <h1 className="font-display font-extrabold text-base sm:text-2xl lg:text-3xl text-white leading-tight tracking-tight flex flex-wrap items-center gap-2 sm:gap-2.5">
              <span className="inline-flex items-center gap-2">
                <TeamLogo
                  src={activeMatch.homeLogo}
                  name={activeMatch.homeTeam}
                  shortCode={activeMatch.shortHome}
                  size="md"
                  onDark
                />
                <span>{activeMatch.homeTeam}</span>
              </span>
              <span className="font-mono text-emerald-400 tabular-nums">
                {homeScoreText} – {awayScoreText}
              </span>
              <span className="inline-flex items-center gap-2">
                <TeamLogo
                  src={activeMatch.awayLogo}
                  name={activeMatch.awayTeam}
                  shortCode={activeMatch.shortAway}
                  size="md"
                  onDark
                />
                <span>{activeMatch.awayTeam}</span>
              </span>
            </h1>
            {latestEvent ? (
              <p className="text-xs sm:text-sm text-neutral-200/90 line-clamp-1">
                {latestEvent.minute ? `${latestEvent.minute} · ` : ''}
                {latestEvent.text}
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-neutral-300/85">
                {isLive
                  ? 'Real-time live scores updating automatically.'
                  : isClosed
                    ? `Match finished on ${activeMatch.dateLabel}. Betting is closed.`
                    : `Scheduled for ${activeMatch.kickoff}.`}
              </p>
            )}
          </div>

          {/* Lower-third: Reactions + Quick Odds */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-white/15">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => fireReaction('goal', 'SCORE!')}
                className="min-h-[30px] px-2.5 rounded-md bg-white/10 hover:bg-emerald-600/80 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3 h-3" />
                {reactionCounts.goal}
              </button>
              <button
                type="button"
                onClick={() => fireReaction('fire', 'FIRE!')}
                className="min-h-[30px] px-2.5 rounded-md bg-white/10 hover:bg-amber-600/80 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Flame className="w-3 h-3" />
                {reactionCounts.fire}
              </button>
              <button
                type="button"
                onClick={() => fireReaction('save', 'DEFENSE!')}
                className="min-h-[30px] px-2.5 rounded-md bg-white/10 hover:bg-sky-600/80 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shield className="w-3 h-3" />
                {reactionCounts.save}
              </button>
              <button
                type="button"
                onClick={() => fireReaction('card', 'FOUL!')}
                className="min-h-[30px] px-2.5 rounded-md bg-white/10 hover:bg-rose-600/80 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="w-3 h-3" />
                {reactionCounts.card}
              </button>
            </div>

            {isClosed ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300 bg-black/55 px-3 py-1.5 rounded-md border border-white/15">
                <Lock className="w-3.5 h-3.5" />
                Match Passed · Betting Closed
              </div>
            ) : (
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {quickOptions.map((opt) => {
                  const selected = isSelected(opt.market, opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onToggleSelection({
                          matchId: activeMatch.id,
                          homeTeam: activeMatch.homeTeam,
                          awayTeam: activeMatch.awayTeam,
                          homeLogo: activeMatch.homeLogo,
                          awayLogo: activeMatch.awayLogo,
                          league: activeMatch.league,
                          kickoff: activeMatch.kickoff,
                          eventDateIso: activeMatch.eventDateIso,
                          marketName: opt.market,
                          selectionId: opt.id,
                          selectionLabel: opt.label,
                          odds: opt.value,
                          isLive,
                        })
                      }
                      className={`min-h-[34px] px-2.5 rounded-md text-[11px] font-semibold transition-all active:scale-[0.95] cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-emerald-500 text-white border border-emerald-400'
                          : 'bg-black/60 text-white border border-white/25 hover:bg-emerald-600/80'
                      }`}
                    >
                      <span className="opacity-80">{opt.label}</span>
                      <span className="font-mono font-bold tabular-nums">{formatOdds(opt.value)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Horizontal Live Channel Switcher */}
      {channelMatches.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {channelMatches.slice(0, 10).map((ch) => {
            const active = ch.id === activeMatch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectChannel(ch.id)}
                className={`min-w-[170px] max-w-[215px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer shrink-0 ${
                  active
                    ? 'bg-emerald-600/12 border-emerald-500 text-neutral-900 dark:text-white'
                    : 'bg-white dark:bg-[#14171A] border-neutral-200 dark:border-[#23282D] text-neutral-700 dark:text-neutral-300 hover:border-neutral-400 dark:hover:border-neutral-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-neutral-500 dark:text-neutral-400 mb-1">
                  <span className="truncate">{ch.sportLabel} · {ch.league}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums shrink-0 ${
                      ch.status === 'live' ? 'text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                  >
                    {ch.status === 'live' ? `LIVE` : ch.kickoff}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <TeamLogo src={ch.homeLogo} name={ch.homeTeam} shortCode={ch.shortHome} size="xs" />
                    <span className="truncate">{ch.shortHome}</span>
                    <span className="text-neutral-400 text-[10px]">vs</span>
                    <TeamLogo src={ch.awayLogo} name={ch.awayTeam} shortCode={ch.shortAway} size="xs" />
                    <span className="truncate">{ch.shortAway}</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                    {ch.homeScoreDisplay ?? ch.homeScore}–{ch.awayScoreDisplay ?? ch.awayScore}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
