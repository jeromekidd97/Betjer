import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Lock,
  Radio,
} from 'lucide-react';
import { BetslipItem, LiveMatch } from '../types/betting';
import { formatOdds } from '../utils/ugx';
import { TeamLogo } from './TeamLogo';

const POPULAR_CLUB_REGEX =
  /\b(arsenal|manchester city|liverpool|chelsea|barcelona|real madrid|manchester united|tottenham|bayern|psg|paris saint-germain|inter|ac milan|juventus|atletico|atlético|dortmund|aston villa|newcastle|celtics|lakers|warriors|bucks|knicks|thunder|nuggets|chiefs|bills|eagles|lions|ravens|england|australia|india)\b/i;

function scorePopularity(m: LiveMatch): number {
  let score = 0;
  if (m.status === 'live') score += 50;
  if (m.status === 'upcoming' && !m.hasPassed) score += 30;
  if (m.status === 'finished' || m.hasPassed) score -= 40;
  if (POPULAR_CLUB_REGEX.test(m.homeTeam) || POPULAR_CLUB_REGEX.test(m.awayTeam)) score += 35;
  if (m.leagueSlug === 'eng.1' || m.leagueSlug === 'uefa.champions' || m.leagueSlug === 'esp.1') {
    score += 22;
  } else if (m.leagueSlug === 'ita.1' || m.leagueSlug === 'ger.1' || m.leagueSlug === 'nba') {
    score += 16;
  } else if (m.sport === 'rugby' || m.sport === 'cricket' || m.leagueSlug === 'nfl') {
    score += 10;
  }
  return score;
}

function getDuelGradient(sport: LiveMatch['sport']): string {
  switch (sport) {
    case 'basketball':
      return 'from-[#2A140B] via-[#15181C] to-[#0B121C]';
    case 'cricket':
      return 'from-[#0B2318] via-[#111916] to-[#0D1E26]';
    case 'rugby':
      return 'from-[#0F241B] via-[#141A18] to-[#1A1624]';
    case 'american_football':
      return 'from-[#101C2B] via-[#14171D] to-[#231414]';
    case 'hockey':
      return 'from-[#0C1D2A] via-[#13191E] to-[#19202B]';
    case 'baseball':
      return 'from-[#18202B] via-[#14171A] to-[#221614]';
    case 'tennis':
      return 'from-[#152815] via-[#141A16] to-[#122026]';
    case 'mma':
      return 'from-[#261113] via-[#151314] to-[#1A1412]';
    default:
      return 'from-[#0B261C] via-[#0F171A] to-[#101B29]';
  }
}

interface PopularMatchesCarouselProps {
  matches: LiveMatch[];
  betslip: BetslipItem[];
  alertedMatchIds: Record<string, boolean>;
  onToggleSelection: (item: BetslipItem) => void;
  onWatchMatch: (matchId: string) => void;
  onOpenStats: (match: LiveMatch) => void;
  onToggleAlert: (match: LiveMatch) => void;
}

export function PopularMatchesCarousel({
  matches,
  betslip,
  alertedMatchIds,
  onToggleSelection,
  onWatchMatch,
  onOpenStats,
  onToggleAlert,
}: PopularMatchesCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [matchPhotos, setMatchPhotos] = useState<Record<string, string>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const featured = useMemo(() => {
    const active = matches.filter(
      (m) => m.status === 'live' || (m.status === 'upcoming' && !m.hasPassed)
    );
    const pool = active.length >= 4 ? active : matches;
    return [...pool]
      .sort((a, b) => scorePopularity(b) - scorePopularity(a))
      .slice(0, 10);
  }, [matches]);

  const featuredKey = useMemo(() => featured.map((m) => m.id).join(','), [featured]);

  useEffect(() => {
    if (featured.length === 0) return;
    let cancelled = false;

    const payload = featured.map((m) => ({
      id: m.id,
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      venueId: m.venueId,
      venueName: m.venueName,
      sport: m.sport,
    }));

    fetch('/api/match-photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matches: payload }),
    })
      .then((r) => r.json())
      .then((data: { photos?: Record<string, string> }) => {
        if (!cancelled && data.photos && typeof data.photos === 'object') {
          setMatchPhotos((prev) => ({ ...prev, ...data.photos }));
        }
      })
      .catch(() => {
        // Non-blocking: cleanly falls back to real-logo team duel cards
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [featuredKey]);

  if (featured.length === 0) return null;

  const scrollByCards = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(300, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  const isSelected = (matchId: string, optionId: string) =>
    betslip.some(
      (b) => b.matchId === matchId && b.marketName === '1X2' && b.selectionId === optionId
    );

  return (
    <section aria-label="Popular matches" className="space-y-2.5 animate-fade-slide-up">
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <h2 className="font-display font-extrabold text-sm sm:text-base text-neutral-900 dark:text-white flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Popular Matches
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              · Swipe to explore
            </span>
          </h2>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollByCards(-1)}
            aria-label="Scroll popular matches left"
            className="w-8 h-8 rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-white dark:bg-[#14171A] text-neutral-700 dark:text-neutral-300 hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByCards(1)}
            aria-label="Scroll popular matches right"
            className="w-8 h-8 rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-white dark:bg-[#14171A] text-neutral-700 dark:text-neutral-300 hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal snap-scroll showcase */}
      <div
        ref={scrollerRef}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 scroll-smooth [scrollbar-width:thin]"
      >
        {featured.map((match, idx) => {
          const isLive = match.status === 'live';
          const isClosed = match.status === 'finished' || Boolean(match.hasPassed);
          const isUpcoming = !isLive && !isClosed;
          const isAlerted = Boolean(alertedMatchIds[match.id]);

          const photoUrl = !failedImages[match.id] ? matchPhotos[match.id] : undefined;
          const homeScoreText = match.homeScoreDisplay ?? String(match.homeScore);
          const awayScoreText = match.awayScoreDisplay ?? String(match.awayScore);

          // Determine team most likely to win (lowest odd)
          const favoriteSide =
            !isClosed && match.odds.home !== match.odds.away
              ? match.odds.home < match.odds.away
                ? 'home'
                : 'away'
              : null;

          const oddChoices = match.hasDraw
            ? [
                { id: '1', label: '1', val: match.odds.home },
                { id: 'X', label: 'X', val: match.odds.draw },
                { id: '2', label: '2', val: match.odds.away },
              ]
            : [
                { id: '1', label: '1', val: match.odds.home },
                { id: '2', label: '2', val: match.odds.away },
              ];

          return (
            <article
              key={match.id}
              className={`snap-start shrink-0 w-[86%] sm:w-[360px] lg:w-[390px] relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-[#252B31] aspect-[16/10] shadow-md group ${
                photoUrl ? 'bg-[#0B1110]' : `bg-gradient-to-br ${getDuelGradient(match.sport)}`
              }`}
            >
              {photoUrl ? (
                <>
                  <img
                    src={photoUrl}
                    alt={`${match.homeTeam} vs ${match.awayTeam}`}
                    loading={idx < 3 ? 'eager' : 'lazy'}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, [match.id]: true }))}
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/62 to-black/38" />
                </>
              ) : (
                /* Clean Team-vs-Team Real-Logo Duel Backdrop (zero wrong photos, zero AI) */
                <>
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_38%,rgba(16,185,129,0.18),transparent_52%),radial-gradient(circle_at_78%_38%,rgba(59,130,246,0.16),transparent_52%)]" />
                  <div className="absolute inset-x-0 top-[44%] -translate-y-1/2 flex items-center justify-around px-6 opacity-25 pointer-events-none select-none">
                    <div className="scale-150">
                      <TeamLogo
                        src={match.homeLogo}
                        name={match.homeTeam}
                        shortCode={match.shortHome}
                        size="lg"
                        onDark
                      />
                    </div>
                    <span className="font-display font-black text-3xl tracking-widest text-white/40">
                      VS
                    </span>
                    <div className="scale-150">
                      <TeamLogo
                        src={match.awayLogo}
                        name={match.awayTeam}
                        shortCode={match.shortAway}
                        size="lg"
                        onDark
                      />
                    </div>
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/35" />
                </>
              )}

              <div className="relative h-full p-4 flex flex-col justify-between gap-2 text-white">
                {/* Top badges & controls */}
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-mono font-bold tracking-wide uppercase backdrop-blur-md ${
                      isLive
                        ? 'bg-emerald-600 text-white'
                        : isClosed
                          ? 'bg-neutral-800/85 text-neutral-300'
                          : 'bg-black/65 border border-white/20 text-white'
                    }`}
                  >
                    {isLive && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                    {isLive
                      ? `LIVE · ${match.kickoff}`
                      : isClosed
                        ? `FINAL · ${match.dateLabel}`
                        : match.kickoff}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {isUpcoming && (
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
                        className={`min-h-[28px] min-w-[28px] px-1.5 rounded-md border backdrop-blur-md inline-flex items-center justify-center cursor-pointer transition-colors ${
                          isAlerted
                            ? 'bg-amber-500 border-amber-400 text-neutral-950'
                            : 'bg-black/60 hover:bg-black/80 border-white/20 text-white'
                        }`}
                      >
                        {isAlerted ? (
                          <BellRing className="w-3.5 h-3.5" />
                        ) : (
                          <Bell className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenStats(match)}
                      aria-label={`Stats for ${match.homeTeam} vs ${match.awayTeam}`}
                      className="min-h-[28px] px-2 rounded-md bg-black/60 hover:bg-emerald-600/85 border border-white/20 text-white text-[10px] font-semibold inline-flex items-center gap-1 backdrop-blur-md cursor-pointer"
                    >
                      <BarChart3 className="w-3 h-3" />
                      Stats
                    </button>

                    {isLive && (
                      <button
                        type="button"
                        onClick={() => onWatchMatch(match.id)}
                        className="min-h-[28px] px-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Radio className="w-3 h-3 animate-pulse" />
                        Watch
                      </button>
                    )}
                  </div>
                </div>

                {/* Middle matchup */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-emerald-300 truncate">
                    {match.sportLabel} · {match.league}
                    {match.venueName ? ` · ${match.venueName}` : ` · ${match.country}`}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <TeamLogo
                        src={match.homeLogo}
                        name={match.homeTeam}
                        shortCode={match.shortHome}
                        size="sm"
                        onDark
                      />
                      <span className="font-display font-bold text-sm sm:text-[15px] truncate">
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
                    </div>
                    {(isLive || isClosed) && (
                      <span className="font-mono text-base font-extrabold text-emerald-400 tabular-nums shrink-0">
                        {homeScoreText}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <TeamLogo
                        src={match.awayLogo}
                        name={match.awayTeam}
                        shortCode={match.shortAway}
                        size="sm"
                        onDark
                      />
                      <span className="font-display font-bold text-sm sm:text-[15px] truncate">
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
                    </div>
                    {(isLive || isClosed) && (
                      <span className="font-mono text-base font-extrabold text-emerald-400 tabular-nums shrink-0">
                        {awayScoreText}
                      </span>
                    )}
                  </div>
                </div>

                {/* Bottom quick odds */}
                {isClosed ? (
                  <div className="min-h-[34px] rounded-lg bg-black/55 border border-white/15 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-neutral-300">
                    <Lock className="w-3 h-3" />
                    Betting Closed · Final
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    {oddChoices.map((opt) => {
                      const active = isSelected(match.id, opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onToggleSelection({
                              matchId: match.id,
                              homeTeam: match.homeTeam,
                              awayTeam: match.awayTeam,
                              homeLogo: match.homeLogo,
                              awayLogo: match.awayLogo,
                              league: match.league,
                              kickoff: match.kickoff,
                              eventDateIso: match.eventDateIso,
                              marketName: '1X2',
                              selectionId: opt.id,
                              selectionLabel: opt.label,
                              odds: opt.val,
                              isLive,
                            })
                          }
                          className={`flex-1 min-h-[36px] px-2 rounded-lg border backdrop-blur-md transition-all active:scale-[0.96] cursor-pointer flex items-center justify-between text-xs ${
                            active
                              ? 'bg-emerald-500 border-emerald-400 text-white shadow-sm'
                              : 'bg-black/65 border-white/25 text-white hover:bg-emerald-600/80 hover:border-emerald-400/70'
                          }`}
                        >
                          <span className="text-[10px] font-semibold opacity-85">{opt.label}</span>
                          <span className="font-mono font-bold tabular-nums">
                            {formatOdds(opt.val)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
