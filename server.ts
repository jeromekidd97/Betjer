import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client (API key stays strictly server-side)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
    retryOptions: { attempts: 1 },
  },
});

type RegionKey = 'all' | 'europe' | 'uefa_caf' | 'africa' | 'americas_asia';
type SportCategory =
  | 'all'
  | 'football'
  | 'basketball'
  | 'cricket'
  | 'rugby'
  | 'american_football'
  | 'hockey'
  | 'baseball'
  | 'tennis'
  | 'mma';
type MatchStatus = 'live' | 'upcoming' | 'finished';

type FormResult = 'W' | 'D' | 'L';

interface ApiMatch {
  id: string;
  sport: Exclude<SportCategory, 'all'>;
  sportLabel: string;
  hasDraw: boolean;
  region: Exclude<RegionKey, 'all'>;
  leagueSlug: string;
  league: string;
  country: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeLogo?: string;
  awayLogo?: string;
  homeForm?: string;
  awayForm?: string;
  homeRecord?: string;
  awayRecord?: string;
  venueId?: string;
  venueName?: string;
  homeTeam: string;
  awayTeam: string;
  shortHome: string;
  shortAway: string;
  homeScore: number;
  awayScore: number;
  homeScoreDisplay?: string;
  awayScoreDisplay?: string;
  status: MatchStatus;
  kickoff: string;
  eventDateIso: string;
  dateLabel: string;
  hasPassed: boolean;
  liveMinute?: number;
  events: Array<{ minute: string; text: string; type: 'goal' | 'card' | 'info' }>;
  source: 'google_search' | 'espn';
  sourceUrl?: string;
  odds: {
    home: number;
    draw: number;
    away: number;
    over25: number;
    under25: number;
    bttsYes: number;
    bttsNo: number;
    dc1X: number;
    dc12: number;
    dcX2: number;
  };
}

interface Citation {
  title: string;
  url: string;
}

interface CacheEntry {
  timestamp: number;
  matches: ApiMatch[];
  citations: Citation[];
  sourcesUsed: string[];
  error?: string;
}

interface FeedTarget {
  sport: Exclude<SportCategory, 'all'>;
  sportLabel: string;
  hasDraw: boolean;
  region: Exclude<RegionKey, 'all'>;
  espnPath: string;
  slug: string;
  league: string;
  country: string;
  limit: number;
  dateAware: boolean;
}

const FEED_TARGETS: FeedTarget[] = [
  // Football / Soccer
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/eng.1', slug: 'eng.1', league: 'Premier League', country: 'England', limit: 6, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/esp.1', slug: 'esp.1', league: 'La Liga', country: 'Spain', limit: 5, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/ita.1', slug: 'ita.1', league: 'Serie A', country: 'Italy', limit: 5, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/ger.1', slug: 'ger.1', league: 'Bundesliga', country: 'Germany', limit: 5, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/fra.1', slug: 'fra.1', league: 'Ligue 1', country: 'France', limit: 5, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/ned.1', slug: 'ned.1', league: 'Eredivisie', country: 'Netherlands', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/por.1', slug: 'por.1', league: 'Primeira Liga', country: 'Portugal', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/sco.1', slug: 'sco.1', league: 'Scottish Premiership', country: 'Scotland', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'europe', espnPath: 'soccer/tur.1', slug: 'tur.1', league: 'Süper Lig', country: 'Turkey', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'uefa_caf', espnPath: 'soccer/uefa.champions', slug: 'uefa.champions', league: 'UEFA Champions League', country: 'Europe', limit: 5, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'uefa_caf', espnPath: 'soccer/uefa.europa', slug: 'uefa.europa', league: 'UEFA Europa League', country: 'Europe', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'africa', espnPath: 'soccer/rsa.1', slug: 'rsa.1', league: 'South Africa PSL', country: 'South Africa', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'americas_asia', espnPath: 'soccer/usa.1', slug: 'usa.1', league: 'MLS', country: 'USA', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'americas_asia', espnPath: 'soccer/bra.1', slug: 'bra.1', league: 'Brasileirão', country: 'Brazil', limit: 4, dateAware: true },
  { sport: 'football', sportLabel: 'Football', hasDraw: true, region: 'americas_asia', espnPath: 'soccer/arg.1', slug: 'arg.1', league: 'Argentine Primera', country: 'Argentina', limit: 4, dateAware: true },

  // Basketball (NBA)
  { sport: 'basketball', sportLabel: 'Basketball', hasDraw: false, region: 'americas_asia', espnPath: 'basketball/nba', slug: 'nba', league: 'NBA', country: 'USA', limit: 10, dateAware: true },

  // Cricket
  { sport: 'cricket', sportLabel: 'Cricket', hasDraw: false, region: 'americas_asia', espnPath: 'cricket/8676', slug: 'cricket.t20', league: 'International Cricket', country: 'World', limit: 6, dateAware: false },
  { sport: 'cricket', sportLabel: 'Cricket', hasDraw: false, region: 'americas_asia', espnPath: 'cricket/8039', slug: 'cricket.icc', league: 'ICC World Cricket', country: 'World', limit: 6, dateAware: false },

  // Rugby
  { sport: 'rugby', sportLabel: 'Rugby', hasDraw: true, region: 'europe', espnPath: 'rugby/267979', slug: 'rugby.prem', league: 'Premiership Rugby', country: 'England', limit: 6, dateAware: true },
  { sport: 'rugby', sportLabel: 'Rugby', hasDraw: true, region: 'americas_asia', espnPath: 'rugby-league/3', slug: 'rugby.nrl', league: 'NRL Rugby League', country: 'Australia', limit: 6, dateAware: true },

  // American Football (NFL)
  { sport: 'american_football', sportLabel: 'NFL', hasDraw: false, region: 'americas_asia', espnPath: 'football/nfl', slug: 'nfl', league: 'NFL', country: 'USA', limit: 8, dateAware: true },

  // Ice Hockey (NHL)
  { sport: 'hockey', sportLabel: 'Hockey', hasDraw: false, region: 'americas_asia', espnPath: 'hockey/nhl', slug: 'nhl', league: 'NHL', country: 'North America', limit: 8, dateAware: true },

  // Baseball (MLB)
  { sport: 'baseball', sportLabel: 'Baseball', hasDraw: false, region: 'americas_asia', espnPath: 'baseball/mlb', slug: 'mlb', league: 'MLB', country: 'USA', limit: 8, dateAware: true },

  // Tennis (ATP)
  { sport: 'tennis', sportLabel: 'Tennis', hasDraw: false, region: 'europe', espnPath: 'tennis/atp', slug: 'atp', league: 'ATP Tour', country: 'World', limit: 6, dateAware: false },

  // MMA (UFC)
  { sport: 'mma', sportLabel: 'MMA', hasDraw: false, region: 'americas_asia', espnPath: 'mma/ufc', slug: 'ufc', league: 'UFC', country: 'World', limit: 6, dateAware: false },
];

const CACHE_TTL_MS = 20_000;
const STANDINGS_CACHE_TTL_MS = 2 * 60_000;
const STATS_CACHE_TTL_MS = 60_000;
const GOOGLE_CACHE_TTL_MS = 3 * 60_000;
const GOOGLE_TIMEOUT_MS = 25_000;
const GOOGLE_COOLDOWN_MS = 10 * 60_000;
const cache = new Map<string, CacheEntry>();
const googleCache = new Map<string, { timestamp: number; matches: ApiMatch[]; citations: Citation[] }>();
const googleInFlight = new Map<string, Promise<void>>();
const standingsCache = new Map<string, { timestamp: number; payload: StandingsPayload }>();
const matchStatsCache = new Map<string, { timestamp: number; payload: MatchStatsPayload }>();
const teamFormCache = new Map<string, FormResult[]>();
const teamRecentCache = new Map<string, { timestamp: number; games: RecentGameResult[] }>();
let googleCooldownUntil = 0;

interface RecentGameResult {
  date: string;
  opponent: string;
  opponentLogo?: string;
  score: string;
  result: FormResult;
}

interface MatchStatRow {
  label: string;
  homeValue: string;
  awayValue: string;
}

interface MatchStatsPayload {
  matchId: string;
  league: string;
  leagueSlug: string;
  sport: string;
  sportLabel: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  homeScore: string;
  awayScore: string;
  status: MatchStatus;
  kickoff: string;
  dateLabel: string;
  homeRecord?: string;
  awayRecord?: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  homeRecentGames: RecentGameResult[];
  awayRecentGames: RecentGameResult[];
  stats: MatchStatRow[];
  keyEvents: ApiMatch['events'];
}

interface StandingsRow {
  rank: number;
  teamId?: string;
  teamName: string;
  shortName: string;
  logo?: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gf: string;
  ga: string;
  diff: string;
  points: string;
  pct?: string;
  streak?: string;
  form: FormResult[];
  note?: string;
}

interface StandingsGroup {
  name: string;
  rows: StandingsRow[];
}

interface StandingsPayload {
  leagueSlug: string;
  league: string;
  country: string;
  sport: string;
  hasDraw: boolean;
  groups: StandingsGroup[];
  updatedAt: string;
}

function parseFormList(raw?: string): FormResult[] {
  if (!raw) return [];
  const out: FormResult[] = [];
  for (const ch of raw.toUpperCase()) {
    if (ch === 'W' || ch === 'D' || ch === 'L') out.push(ch);
  }
  return out;
}

function teamCacheKey(leagueSlug: string, teamIdOrName: string): string {
  return `${leagueSlug}::${teamIdOrName.toLowerCase().trim()}`;
}

function rememberTeamForm(leagueSlug: string, teamId: string | undefined, teamName: string, formRaw?: string) {
  const parsed = parseFormList(formRaw);
  if (parsed.length === 0) return;
  if (teamId) teamFormCache.set(teamCacheKey(leagueSlug, teamId), parsed);
  if (teamName) teamFormCache.set(teamCacheKey(leagueSlug, teamName), parsed);
}

function makeShortCode(name: string): string {
  const clean = name.replace(/\b(FC|SC|CF|AC|AS|CD|AFC|United|City|Rugby|Falcons)\b/gi, '').trim();
  const source = clean || name;
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0].slice(0, 2) + words[1].slice(0, 1)).toUpperCase();
  }
  return source.slice(0, 3).toUpperCase();
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const TEAM_POWER_TIERS: Array<[RegExp, number]> = [
  // Top football powerhouses
  [/\b(arsenal|manchester city|real madrid|barcelona|liverpool|bayern munich|paris saint-germain|psg|inter milan|internazionale)\b/i, 0.24],
  [/\b(chelsea|atletico madrid|atlético madrid|juventus|ac milan|borussia dortmund|bayer leverkusen|napoli|sporting cp|benfica|porto|rb leipzig|as roma|tottenham|aston villa|newcastle)\b/i, 0.14],
  [/\b(manchester united|brighton|atalanta|lazio|fiorentina|villarreal|real betis|real sociedad|athletic club|sevilla|marseille|monaco|lyon|ajax|psv|feyenoord|celtic|rangers|galatasaray|fenerbahce|fenerbahçe|mamelodi sundowns|al ahly|flamengo|palmeiras|river plate|boca juniors)\b/i, 0.08],
  // Top NBA / NFL / NHL / MLB teams
  [/\b(boston celtics|oklahoma city thunder|denver nuggets|cleveland cavaliers|new york knicks|milwaukee bucks|dallas mavericks|minnesota timberwolves|golden state warriors|los angeles lakers)\b/i, 0.14],
  [/\b(kansas city chiefs|detroit lions|buffalo bills|philadelphia eagles|baltimore ravens|san francisco 49ers)\b/i, 0.14],
  [/\b(carolina hurricanes|florida panthers|edmonton oilers|colorado avalanche|winnipeg jets|new york rangers)\b/i, 0.11],
  [/\b(los angeles dodgers|new york yankees|atlanta braves|philadelphia phillies|houston astros)\b/i, 0.11],
];

function getTeamPower(name?: string): number {
  if (!name) return 0;
  for (const [pattern, boost] of TEAM_POWER_TIERS) {
    if (pattern.test(name)) return boost;
  }
  return 0;
}

function getFormScore(form?: string): number {
  if (!form) return 0;
  const chars = form.toUpperCase().split('').filter((c) => c === 'W' || c === 'D' || c === 'L');
  if (chars.length === 0) return 0;
  let pts = 0;
  for (const c of chars) {
    if (c === 'W') pts += 1;
    else if (c === 'D') pts += 0.4;
  }
  // Center around ~0.5 -> range roughly -0.14..+0.14
  return ((pts / chars.length) - 0.5) * 0.28;
}

function getRecordScore(record?: string): number {
  if (!record) return 0;
  const parts = record.split('-').map((p) => parseInt(p.trim(), 10));
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return 0;
  const wins = parts[0];
  const draws = parts.length >= 3 ? parts[1] : 0;
  const losses = parts.length >= 3 ? parts[2] : parts[1];
  const total = wins + draws + losses;
  if (total < 2) return 0;
  const pct = (wins + draws * 0.4) / total;
  return (pct - 0.5) * 0.32;
}

/**
 * Realistic Betpawa-style sportsbook odds pricing:
 * - Uses club reputation tier, recent 5-game form, season record, home advantage,
 *   and sport-normalized live score difference.
 * - Clear favorites (e.g., Arsenal / Barcelona / Man City vs weaker sides) stay
 *   comfortably below 2.00 (1.18 - 1.68) while the draw and underdog rise naturally
 *   (draw ~3.20 - 4.70, underdog ~3.80 - 8.50).
 * - Balanced matchups sit in classic 1X2 ranges (~2.10 - 2.85 / 3.00 - 3.50 / 2.25 - 2.95).
 */
function deriveOdds(
  seedStr: string,
  homeScore: number,
  awayScore: number,
  status: MatchStatus,
  minute = 0,
  hasDraw = true,
  sport: SportCategory = 'football',
  context?: {
    homeTeam?: string;
    awayTeam?: string;
    homeForm?: string;
    awayForm?: string;
    homeRecord?: string;
    awayRecord?: string;
  }
): ApiMatch['odds'] {
  const seed = hashSeed(seedStr);
  const round2 = (n: number) => Number(n.toFixed(2));
  const clamp = (val: number, min: number, max: number) =>
    round2(Math.max(min, Math.min(max, val)));

  const noise = (((seed % 21) - 10) / 100) * 0.85; // -0.085..+0.085
  const powerDiff = getTeamPower(context?.homeTeam) - getTeamPower(context?.awayTeam);
  const formDiff = getFormScore(context?.homeForm) - getFormScore(context?.awayForm);
  const recordDiff = getRecordScore(context?.homeRecord) - getRecordScore(context?.awayRecord);
  const homeAdvantage = 0.065;

  const scoreUnit =
    sport === 'basketball'
      ? 14
      : sport === 'american_football' || sport === 'rugby'
        ? 10
        : sport === 'cricket'
          ? 60
          : sport === 'baseball'
            ? 3
            : sport === 'hockey'
              ? 2
              : 1;
  const normalizedDiff = (homeScore - awayScore) / scoreUnit;
  const timeFactor =
    status === 'live' ? Math.max(0.25, Math.min(1, minute / 90)) : status === 'finished' ? 1 : 0;
  const liveShift = normalizedDiff * (0.14 + timeFactor * 0.16);

  // Convert team edge into win probability space
  const edge = Math.max(-0.42, Math.min(0.42, powerDiff + formDiff + recordDiff + homeAdvantage + liveShift + noise));

  const overround = 1.08; // ~8% bookmaker margin (true Betpawa-style pricing)
  let home: number;
  let draw: number;
  let away: number;

  if (hasDraw) {
    // 3-way markets (Football & Rugby)
    const absEdge = Math.abs(edge);
    const pDraw = Math.max(
      0.18,
      Math.min(0.31, 0.295 - absEdge * 0.26 + (status === 'live' && normalizedDiff === 0 ? 0.03 : 0))
    );
    const rem = 1 - pDraw;
    const pHomeRaw = Math.max(0.11, Math.min(0.84, 0.5 + edge * 0.96));
    const pHome = Math.max(0.08, Math.min(rem - 0.08, rem * pHomeRaw));
    const pAway = Math.max(0.08, rem - pHome);

    home = clamp(1 / (pHome * overround), 1.16, 8.8);
    draw = clamp(1 / (pDraw * overround), 2.95, 5.2);
    away = clamp(1 / (pAway * overround), 1.18, 9.2);
  } else {
    // 2-way markets (NBA, NFL, NHL, MLB, Cricket, Tennis, MMA)
    const pHome = Math.max(0.16, Math.min(0.84, 0.5 + edge * 0.98));
    const pAway = 1 - pHome;
    home = clamp(1 / (pHome * overround), 1.12, 5.8);
    away = clamp(1 / (pAway * overround), 1.14, 6.0);
    draw = 1.01;
  }

  // Secondary markets consistent with match pricing (~7% margin)
  const totalNow = homeScore + awayScore;
  const pOver = Math.max(0.34, Math.min(0.72, 0.51 + ((seed % 21) - 10) / 100 + (totalNow >= 2 && sport === 'football' ? 0.14 : 0)));
  const over25 = clamp(1 / (pOver * 1.07), 1.28, 2.55);
  const under25 = clamp(1 / ((1 - pOver) * 1.07), 1.38, 2.85);

  const pBtts = Math.max(0.34, Math.min(0.78, 0.52 + ((seed % 21) - 10) / 100 + (homeScore > 0 && awayScore > 0 ? 0.24 : 0)));
  const bttsYes = clamp(1 / (pBtts * 1.07), 1.18, 2.55);
  const bttsNo = clamp(1 / ((1 - pBtts) * 1.07), 1.38, 2.85);

  // Mathematically consistent Double Chance from 1X2 probabilities
  const dcMargin = 1.06;
  const pH = 1 / (home * overround);
  const pD = hasDraw ? 1 / (draw * overround) : 0;
  const pA = 1 / (away * overround);
  const dc1X = hasDraw ? clamp(1 / (Math.min(0.92, pH + pD) * dcMargin), 1.05, 2.6) : 1.01;
  const dc12 = hasDraw ? clamp(1 / (Math.min(0.92, pH + pA) * dcMargin), 1.08, 1.58) : 1.01;
  const dcX2 = hasDraw ? clamp(1 / (Math.min(0.92, pA + pD) * dcMargin), 1.06, 2.8) : 1.01;

  return { home, draw, away, over25, under25, bttsYes, bttsNo, dc1X, dc12, dcX2 };
}

function formatDateLabel(dateIso: string): string {
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return 'Scheduled';
  return d.toLocaleDateString('en-UG', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatKickoffInfo(dateIso: string, statusDesc: string, state: string): {
  status: MatchStatus;
  kickoff: string;
  liveMinute?: number;
  dateLabel: string;
  hasPassed: boolean;
} {
  const d = new Date(dateIso);
  const dateLabel = formatDateLabel(dateIso);
  const isPastStart = !Number.isNaN(d.getTime()) && d.getTime() < Date.now() - 20 * 60_000;

  if (state === 'in') {
    const parsedMin = parseInt(statusDesc.replace(/\D/g, ''), 10);
    return {
      status: 'live',
      kickoff: statusDesc || 'LIVE',
      liveMinute: Number.isFinite(parsedMin) ? parsedMin : 45,
      dateLabel,
      hasPassed: false,
    };
  }
  if (state === 'post') {
    return {
      status: 'finished',
      kickoff: statusDesc || 'FT',
      dateLabel,
      hasPassed: true,
    };
  }
  const timeStr = Number.isNaN(d.getTime())
    ? 'Scheduled'
    : d.toLocaleTimeString('en-UG', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
  // Keep very old un-updated upcoming entries locked if date already passed > 12h ago
  const expiredPre = !Number.isNaN(d.getTime()) && d.getTime() < Date.now() - 12 * 60 * 60_000;
  return {
    status: expiredPre ? 'finished' : 'upcoming',
    kickoff: `${dateLabel} · ${timeStr}`,
    dateLabel,
    hasPassed: expiredPre || (state === 'post' && isPastStart),
  };
}

function toEspnDateParam(dateStr?: string): string | null {
  if (!dateStr) return null;
  const cleaned = dateStr.replace(/-/g, '').trim();
  if (!/^\d{8}$/.test(cleaned)) return null;
  return cleaned;
}

async function fetchEspnTarget(target: FeedTarget, dateParam: string | null): Promise<ApiMatch[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5500);
  try {
    const dateSuffix = target.dateAware && dateParam ? `?dates=${dateParam}` : '';
    const url = `https://site.api.espn.com/apis/site/v2/sports/${target.espnPath}/scoreboard${dateSuffix}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      events?: Array<{
        id: string;
        date: string;
        shortName?: string;
        name?: string;
        status?: {
          displayClock?: string;
          type?: { state?: string; shortDetail?: string };
        };
        competitions?: Array<{
          date?: string;
          competitors?: Array<{
            id?: string;
            homeAway?: 'home' | 'away';
            score?: string;
            form?: string;
            records?: Array<{ summary?: string }>;
            team?: {
              id?: string;
              displayName?: string;
              abbreviation?: string;
              logo?: string;
              logos?: Array<{ href?: string }>;
            };
            athlete?: {
              id?: string;
              displayName?: string;
              shortName?: string;
              headshot?: { href?: string };
              flag?: { href?: string };
            };
          }>;
          venue?: { id?: string; fullName?: string };
          status?: {
            displayClock?: string;
            type?: { state?: string; shortDetail?: string };
          };
          details?: Array<{
            clock?: { displayValue?: string };
            text?: string;
            scoringPlay?: boolean;
            yellowCard?: boolean;
            redCard?: boolean;
            athletesInvolved?: Array<{ displayName?: string }>;
          }>;
        }>;
        groupings?: Array<{
          competitions?: Array<{
            date?: string;
            competitors?: Array<{
              id?: string;
              homeAway?: 'home' | 'away';
              score?: string;
              form?: string;
              records?: Array<{ summary?: string }>;
              team?: {
                id?: string;
                displayName?: string;
                abbreviation?: string;
                logo?: string;
                logos?: Array<{ href?: string }>;
              };
              athlete?: {
                id?: string;
                displayName?: string;
                shortName?: string;
                headshot?: { href?: string };
                flag?: { href?: string };
              };
            }>;
            status?: {
              displayClock?: string;
              type?: { state?: string; shortDetail?: string };
            };
          }>;
        }>;
      }>;
    };

    const out: ApiMatch[] = [];
    for (const ev of (data.events ?? []).slice(0, target.limit)) {
      const comp =
        ev.competitions?.[0] ||
        ev.groupings?.[0]?.competitions?.[ev.groupings[0].competitions.length - 1];
      if (!comp?.competitors || comp.competitors.length < 2) continue;

      const home =
        comp.competitors.find((c) => c.homeAway === 'home') || comp.competitors[0];
      const away =
        comp.competitors.find((c) => c.homeAway === 'away') || comp.competitors[1];

      const homeName = home.team?.displayName || home.athlete?.displayName || '';
      const awayName = away.team?.displayName || away.athlete?.displayName || '';
      const upperHome = homeName.toUpperCase();
      const upperAway = awayName.toUpperCase();
      if (
        !homeName ||
        !awayName ||
        upperHome === 'TBC' ||
        upperAway === 'TBC' ||
        upperHome === 'TBD' ||
        upperAway === 'TBD' ||
        upperHome === 'TBA' ||
        upperAway === 'TBA'
      ) {
        continue;
      }

      const homeTeamId = home.team?.id || home.id || home.athlete?.id;
      const awayTeamId = away.team?.id || away.id || away.athlete?.id;
      const homeLogo =
        home.team?.logo ||
        home.team?.logos?.[0]?.href ||
        home.athlete?.headshot?.href ||
        home.athlete?.flag?.href;
      const awayLogo =
        away.team?.logo ||
        away.team?.logos?.[0]?.href ||
        away.athlete?.headshot?.href ||
        away.athlete?.flag?.href;
      const homeForm = typeof home.form === 'string' && home.form.trim() ? home.form.trim().toUpperCase() : undefined;
      const awayForm = typeof away.form === 'string' && away.form.trim() ? away.form.trim().toUpperCase() : undefined;
      const homeRecord = home.records?.[0]?.summary;
      const awayRecord = away.records?.[0]?.summary;

      if (homeForm) rememberTeamForm(target.slug, homeTeamId, homeName, homeForm);
      if (awayForm) rememberTeamForm(target.slug, awayTeamId, awayName, awayForm);

      const rawHomeScore = home.score ?? '0';
      const rawAwayScore = away.score ?? '0';
      const homeScore = parseInt(String(rawHomeScore), 10) || 0;
      const awayScore = parseInt(String(rawAwayScore), 10) || 0;
      const homeScoreDisplay = target.sport === 'cricket' && rawHomeScore ? String(rawHomeScore) : undefined;
      const awayScoreDisplay = target.sport === 'cricket' && rawAwayScore ? String(rawAwayScore) : undefined;

      const st = comp.status?.type?.state ?? ev.status?.type?.state ?? 'pre';
      const detail =
        comp.status?.type?.shortDetail ??
        comp.status?.displayClock ??
        ev.status?.type?.shortDetail ??
        '';
      const eventIso = comp.date || ev.date || new Date().toISOString();
      const parsedStatus = formatKickoffInfo(eventIso, detail, st);

      const compDetails = 'details' in comp && Array.isArray(comp.details) ? comp.details : [];
      const events: ApiMatch['events'] = compDetails.slice(-6).map((d) => ({
        minute: d.clock?.displayValue ?? '',
        text:
          d.text ||
          `${d.scoringPlay ? 'Score' : d.redCard ? 'Red card' : d.yellowCard ? 'Yellow card' : 'Update'}${
            d.athletesInvolved?.[0]?.displayName ? ` — ${d.athletesInvolved[0].displayName}` : ''
          }`,
        type: d.scoringPlay ? 'goal' : d.yellowCard || d.redCard ? 'card' : 'info',
      }));

      const venueObj = (
        'venue' in comp ? comp.venue : undefined
      ) as { id?: string | number; fullName?: string } | undefined;
      const venueId = venueObj?.id ? String(venueObj.id) : undefined;
      const venueName = venueObj?.fullName ? String(venueObj.fullName).trim() : undefined;

      out.push({
        id: `espn-${target.slug}-${ev.id}`,
        sport: target.sport,
        sportLabel: target.sportLabel,
        hasDraw: target.hasDraw,
        region: target.region,
        leagueSlug: target.slug,
        league: target.league,
        country: target.country,
        homeTeamId,
        awayTeamId,
        homeLogo,
        awayLogo,
        homeForm,
        awayForm,
        homeRecord,
        awayRecord,
        venueId,
        venueName,
        homeTeam: homeName,
        awayTeam: awayName,
        shortHome: home.team?.abbreviation || home.athlete?.shortName || makeShortCode(homeName),
        shortAway: away.team?.abbreviation || away.athlete?.shortName || makeShortCode(awayName),
        homeScore,
        awayScore,
        homeScoreDisplay,
        awayScoreDisplay,
        status: parsedStatus.status,
        kickoff: parsedStatus.kickoff,
        eventDateIso: eventIso,
        dateLabel: parsedStatus.dateLabel,
        hasPassed: parsedStatus.hasPassed,
        liveMinute: parsedStatus.liveMinute,
        events,
        source: 'espn',
        odds: deriveOdds(
          `${target.slug}-${ev.id}`,
          homeScore,
          awayScore,
          parsedStatus.status,
          parsedStatus.liveMinute ?? 0,
          target.hasDraw,
          target.sport,
          {
            homeTeam: homeName,
            awayTeam: awayName,
            homeForm,
            awayForm,
            homeRecord,
            awayRecord,
          }
        ),
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function extractJsonArray(raw: string): unknown[] {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  const start = candidate.indexOf('[');
  const end = candidate.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function fetchGoogleGroundedScores(
  region: RegionKey
): Promise<{ matches: ApiMatch[]; citations: Citation[]; error?: string }> {
  if (!process.env.GEMINI_API_KEY) {
    return { matches: [], citations: [] };
  }
  if (Date.now() < googleCooldownUntil) {
    return { matches: [], citations: [] };
  }

  const todayStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Africa/Kampala',
  });

  const prompt = `Today is ${todayStr} (East Africa Time). Search Google for the latest real live, today's upcoming, or most recent completed matches across Premier League, La Liga, Serie A, Uganda Premier League, NBA, Cricket, and Rugby.
Return ONLY a valid JSON array (no extra prose) of up to 10 real matches with keys: sport ("football"|"basketball"|"cricket"|"rugby"), league, country, homeTeam, awayTeam, homeScore (int), awayScore (int), status ("live"|"upcoming"|"finished"), kickoff (string), summaryEvent (string).`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_TIMEOUT_MS);
    const interaction = await ai.interactions
      .create(
        {
          model: 'gemini-helium',
          input: prompt,
          tools: [{ type: 'google_search' }],
          generation_config: { thinking_level: 'low' },
          store: false,
        },
        {
          signal: controller.signal,
          timeout: GOOGLE_TIMEOUT_MS,
          maxRetries: 0,
        }
      )
      .finally(() => clearTimeout(timer));

    const citationsMap = new Map<string, Citation>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !citationsMap.has(ann.url)) {
                citationsMap.set(ann.url, {
                  url: ann.url,
                  title: ann.title || new URL(ann.url).hostname.replace(/^www\./, ''),
                });
              }
            }
          }
        }
      }
    }
    const citations = Array.from(citationsMap.values()).slice(0, 6);
    const parsedItems = extractJsonArray(interaction.output_text ?? '');
    const nowIso = new Date().toISOString();
    const dateLabel = formatDateLabel(nowIso);

    const matches: ApiMatch[] = [];
    for (const raw of parsedItems) {
      const item = raw as Record<string, unknown>;
      const homeTeam = typeof item.homeTeam === 'string' ? item.homeTeam.trim() : '';
      const awayTeam = typeof item.awayTeam === 'string' ? item.awayTeam.trim() : '';
      const league = typeof item.league === 'string' ? item.league.trim() : '';
      const country = typeof item.country === 'string' ? item.country.trim() : 'World';
      if (!homeTeam || !awayTeam || !league) continue;

      const rawSport = String(item.sport ?? 'football').toLowerCase();
      const sport: Exclude<SportCategory, 'all'> =
        rawSport === 'basketball' || rawSport === 'cricket' || rawSport === 'rugby'
          ? (rawSport as Exclude<SportCategory, 'all'>)
          : 'football';
      const hasDraw = sport === 'football' || sport === 'rugby';
      const sportLabel =
        sport === 'basketball'
          ? 'Basketball'
          : sport === 'cricket'
            ? 'Cricket'
            : sport === 'rugby'
              ? 'Rugby'
              : 'Football';

      const rawStatus = String(item.status ?? 'upcoming').toLowerCase();
      const status: MatchStatus =
        rawStatus === 'live' ? 'live' : rawStatus === 'finished' ? 'finished' : 'upcoming';
      const homeScore = Math.max(0, Math.floor(Number(item.homeScore) || 0));
      const awayScore = Math.max(0, Math.floor(Number(item.awayScore) || 0));
      const kickoff = typeof item.kickoff === 'string' ? item.kickoff.slice(0, 32) : status.toUpperCase();
      const summary = typeof item.summaryEvent === 'string' ? item.summaryEvent.slice(0, 110) : '';
      const key = `${sport}-${league}-${homeTeam}-${awayTeam}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const parsedMin = status === 'live' ? parseInt(kickoff.replace(/\D/g, ''), 10) || 45 : undefined;

      matches.push({
        id: `gs-${key}`,
        sport,
        sportLabel,
        hasDraw,
        region: region === 'all' ? 'europe' : region,
        leagueSlug: league.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24),
        league,
        country,
        homeTeam,
        awayTeam,
        shortHome: makeShortCode(homeTeam),
        shortAway: makeShortCode(awayTeam),
        homeScore,
        awayScore,
        status,
        kickoff,
        eventDateIso: nowIso,
        dateLabel,
        hasPassed: status === 'finished',
        liveMinute: parsedMin,
        events: summary ? [{ minute: kickoff, text: summary, type: status === 'live' ? 'info' : 'goal' }] : [],
        source: 'google_search',
        odds: deriveOdds(key, homeScore, awayScore, status, parsedMin ?? 0, hasDraw, sport, {
          homeTeam,
          awayTeam,
        }),
      });
    }

    return { matches, citations };
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    const lower = message.toLowerCase();
    if (message.includes('429') || lower.includes('quota') || lower.includes('rate')) {
      googleCooldownUntil = Date.now() + GOOGLE_COOLDOWN_MS;
    } else if (lower.includes('abort') || lower.includes('timeout')) {
      googleCooldownUntil = Date.now() + 2 * 60_000;
    }
    return { matches: [], citations: [] };
  }
}

function mergeMatches(primary: ApiMatch[], secondary: ApiMatch[]): ApiMatch[] {
  const byKey = new Map<string, ApiMatch>();
  const normKey = (m: ApiMatch) =>
    `${m.sport}-${m.homeTeam.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6)}-${m.awayTeam
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 6)}`;

  for (const m of primary) {
    byKey.set(normKey(m), m);
  }
  for (const m of secondary) {
    const k = normKey(m);
    if (!byKey.has(k)) {
      byKey.set(k, m);
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    const rank = { live: 0, upcoming: 1, finished: 2 };
    const statusDiff = rank[a.status] - rank[b.status];
    if (statusDiff !== 0) return statusDiff;
    return a.eventDateIso.localeCompare(b.eventDateIso);
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const triggerGoogleRefresh = (cacheKey: string, region: RegionKey, force: boolean) => {
    if (!process.env.GEMINI_API_KEY) return;
    if (Date.now() < googleCooldownUntil) return;
    const prev = googleCache.get(cacheKey);
    if (!force && prev && Date.now() - prev.timestamp < GOOGLE_CACHE_TTL_MS) return;
    if (googleInFlight.has(cacheKey)) return;

    const task = fetchGoogleGroundedScores(region)
      .then((res) => {
        if (res.matches.length > 0) {
          googleCache.set(cacheKey, {
            timestamp: Date.now(),
            matches: res.matches,
            citations: res.citations,
          });
          const existing = cache.get(cacheKey);
          if (existing) {
            const baseOnly = existing.matches.filter((m) => m.source === 'espn');
            cache.set(cacheKey, {
              timestamp: Date.now(),
              matches: mergeMatches(res.matches, baseOnly),
              citations: res.citations,
              sourcesUsed: ['Live'],
            });
          }
        }
      })
      .finally(() => {
        googleInFlight.delete(cacheKey);
      });
    googleInFlight.set(cacheKey, task);
  };

  app.get('/api/live-scores', async (req, res) => {
    const validSports: SportCategory[] = [
      'all',
      'football',
      'basketball',
      'cricket',
      'rugby',
      'american_football',
      'hockey',
      'baseball',
      'tennis',
      'mma',
    ];
    const rawSport = String(req.query.sport || 'all');
    const sport: SportCategory = validSports.includes(rawSport as SportCategory)
      ? (rawSport as SportCategory)
      : 'all';

    const rawRegion = String(req.query.region || 'all');
    const region: RegionKey = ['all', 'europe', 'uefa_caf', 'africa', 'americas_asia'].includes(rawRegion)
      ? (rawRegion as RegionKey)
      : 'all';

    const rawDate = typeof req.query.date === 'string' ? req.query.date : '';
    const dateParam = toEspnDateParam(rawDate);
    const forceRefresh = req.query.refresh === 'true';

    const cacheKey = `${sport}:${region}:${dateParam || 'today'}`;
    const cached = cache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      res.json({
        sport,
        region,
        date: rawDate || null,
        lastUpdated: new Date(cached.timestamp).toISOString(),
        cached: true,
        matches: cached.matches,
      });
      return;
    }

    const targets = FEED_TARGETS.filter((t) => {
      if (sport !== 'all' && t.sport !== sport) return false;
      if (sport === 'football' && region !== 'all' && t.region !== region) return false;
      return true;
    });

    const results = await Promise.allSettled(
      targets.map((t) => fetchEspnTarget(t, dateParam))
    );

    const espnMatches: ApiMatch[] = [];
    for (const r of results) {
      if (r.status === 'fulfilled') espnMatches.push(...r.value);
    }

    // Only run background enrichment when viewing today's broad feed
    const todayParam = toEspnDateParam(new Date().toISOString().slice(0, 10));
    const isToday = !dateParam || dateParam === todayParam;
    let googleMatches: ApiMatch[] = [];
    if (isToday && (sport === 'all' || sport === 'football')) {
      const gCached = googleCache.get(cacheKey);
      if (gCached?.matches?.length) {
        googleMatches = gCached.matches.filter((m) => sport === 'all' || m.sport === sport);
      }
      triggerGoogleRefresh(cacheKey, region, forceRefresh);
    }

    const merged = mergeMatches(googleMatches, espnMatches);
    const entry: CacheEntry = {
      timestamp: Date.now(),
      matches: merged,
      citations: [],
      sourcesUsed: ['Live'],
    };
    cache.set(cacheKey, entry);

    res.json({
      sport,
      region,
      date: rawDate || null,
      lastUpdated: new Date(entry.timestamp).toISOString(),
      cached: false,
      matches: entry.matches,
    });
  });

  // Helper: fetch last 5 completed games for a team schedule (used for NBA/NFL/NHL/MLB/Rugby/fallback)
  async function fetchTeamRecentGames(
    target: FeedTarget,
    teamId: string
  ): Promise<RecentGameResult[]> {
    const key = `${target.slug}:${teamId}`;
    const cached = teamRecentCache.get(key);
    if (cached && Date.now() - cached.timestamp < 5 * 60_000) {
      return cached.games;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const url = `https://site.api.espn.com/apis/site/v2/sports/${target.espnPath}/teams/${encodeURIComponent(
        teamId
      )}/schedule`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        events?: Array<{
          date?: string;
          competitions?: Array<{
            status?: { type?: { state?: string } };
            competitors?: Array<{
              id?: string;
              winner?: boolean;
              score?: { displayValue?: string; value?: number } | string;
              team?: {
                id?: string;
                displayName?: string;
                shortDisplayName?: string;
                logos?: Array<{ href?: string }>;
              };
            }>;
          }>;
        }>;
      };

      const done = (data.events ?? [])
        .filter((ev) => ev.competitions?.[0]?.status?.type?.state === 'post')
        .slice(-5);

      const games: RecentGameResult[] = done.map((ev) => {
        const cs = ev.competitions?.[0]?.competitors ?? [];
        const me = cs.find((c) => String(c.id || c.team?.id) === String(teamId)) || cs[0];
        const opp = cs.find((c) => c !== me) || cs[1];
        const myRaw =
          typeof me?.score === 'string'
            ? me.score
            : me?.score?.displayValue ?? String(me?.score?.value ?? 0);
        const oppRaw =
          typeof opp?.score === 'string'
            ? opp.score
            : opp?.score?.displayValue ?? String(opp?.score?.value ?? 0);
        const myNum = parseFloat(myRaw);
        const oppNum = parseFloat(oppRaw);

        let result: FormResult = 'D';
        if (me?.winner === true) result = 'W';
        else if (opp?.winner === true) result = 'L';
        else if (!Number.isNaN(myNum) && !Number.isNaN(oppNum)) {
          if (myNum > oppNum) result = 'W';
          else if (myNum < oppNum) result = 'L';
          else result = 'D';
        }

        const dateObj = ev.date ? new Date(ev.date) : null;
        const date =
          dateObj && !Number.isNaN(dateObj.getTime())
            ? dateObj.toLocaleDateString('en-UG', { month: 'short', day: 'numeric' })
            : '';

        return {
          date,
          opponent: opp?.team?.shortDisplayName || opp?.team?.displayName || 'Opponent',
          opponentLogo: opp?.team?.logos?.[0]?.href,
          score: `${myRaw}-${oppRaw}`,
          result,
        };
      });

      teamRecentCache.set(key, { timestamp: Date.now(), games });
      if (games.length > 0) {
        rememberTeamForm(
          target.slug,
          teamId,
          '',
          games.map((g) => g.result).join('')
        );
      }
      return games;
    } catch {
      return [];
    } finally {
      clearTimeout(timeout);
    }
  }

  // Available leagues supporting real-time tables
  app.get('/api/leagues', (_req, res) => {
    const standingsSupported = FEED_TARGETS.filter(
      (t) => t.sport !== 'mma' && t.sport !== 'tennis' && t.sport !== 'cricket'
    ).map((t) => ({
      slug: t.slug,
      league: t.league,
      country: t.country,
      sport: t.sport,
      sportLabel: t.sportLabel,
      hasDraw: t.hasDraw,
    }));
    res.json({ leagues: standingsSupported });
  });

  // Real-time league standings tables (zero source branding in response)
  app.get('/api/standings', async (req, res) => {
    const leagueSlug = String(req.query.leagueSlug || 'eng.1').trim();
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';

    const target =
      FEED_TARGETS.find((t) => t.slug === leagueSlug) ||
      FEED_TARGETS.find((t) => t.league.toLowerCase() === leagueSlug.toLowerCase());

    if (!target || target.sport === 'mma' || target.sport === 'tennis' || target.sport === 'cricket') {
      res.status(404).json({ error: 'League table is not available for this competition.' });
      return;
    }

    const cached = standingsCache.get(target.slug);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < STANDINGS_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    // Warm form cache from current scoreboard if we don't have entries for this league yet
    const hasLeagueForms = Array.from(teamFormCache.keys()).some((k) =>
      k.startsWith(`${target.slug}::`)
    );
    if (!hasLeagueForms) {
      await fetchEspnTarget(target, null).catch(() => []);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://site.api.espn.com/apis/v2/sports/${target.espnPath}/standings`;
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) {
        res.status(502).json({ error: 'Unable to load league table right now.' });
        return;
      }

      const raw = (await resp.json()) as {
        children?: Array<{
          name?: string;
          standings?: { entries?: Array<Record<string, unknown>> };
        }>;
        standings?: { entries?: Array<Record<string, unknown>> };
      };

      const rawGroups =
        raw.children && raw.children.length > 0
          ? raw.children
          : raw.standings?.entries
            ? [{ name: target.league, standings: raw.standings }]
            : [];

      const statVal = (
        stats: Array<{ name?: string; abbreviation?: string; displayValue?: string; value?: number }>,
        names: string[],
        fallback = '0'
      ): string => {
        for (const n of names) {
          const hit = stats.find((s) => s.name === n || s.abbreviation === n);
          if (hit && hit.displayValue !== undefined && hit.displayValue !== '') {
            return String(hit.displayValue);
          }
        }
        return fallback;
      };

      const groups: StandingsGroup[] = rawGroups
        .map((g) => {
          const entries = (g.standings?.entries ?? []) as Array<{
            team?: {
              id?: string;
              displayName?: string;
              shortDisplayName?: string;
              abbreviation?: string;
              logos?: Array<{ href?: string }>;
            };
            note?: { description?: string };
            stats?: Array<{ name?: string; abbreviation?: string; displayValue?: string; value?: number }>;
          }>;

          const rows: StandingsRow[] = entries.map((e, idx) => {
            const st = e.stats ?? [];
            const teamId = e.team?.id;
            const teamName = e.team?.displayName || e.team?.shortDisplayName || 'Team';
            const shortName = e.team?.abbreviation || makeShortCode(teamName);
            const logo = e.team?.logos?.[0]?.href;

            const rankStr = statVal(st, ['rank', 'playoffSeed'], String(idx + 1));
            const rankNum = parseInt(rankStr, 10);
            const played = parseInt(statVal(st, ['gamesPlayed', 'GP'], '0'), 10) || 0;
            const wins = parseInt(statVal(st, ['wins', 'gamesWon', 'W'], '0'), 10) || 0;
            const draws = parseInt(statVal(st, ['ties', 'draws', 'D', 'T'], '0'), 10) || 0;
            const losses = parseInt(statVal(st, ['losses', 'gamesLost', 'L'], '0'), 10) || 0;
            const gf = statVal(st, ['pointsFor', 'avgPointsFor', 'F', 'GF', 'PF'], '0');
            const ga = statVal(st, ['pointsAgainst', 'avgPointsAgainst', 'A', 'GA', 'PA'], '0');
            const diff = statVal(st, ['pointDifferential', 'differential', 'GD', 'DIFF'], '0');
            const points = statVal(st, ['points', 'P', 'PTS'], '-');
            const pct = statVal(st, ['winPercent', 'leagueWinPercent', 'PCT'], '');
            const streak = statVal(st, ['streak', 'STRK'], '');

            const computedPlayed = played > 0 ? played : wins + draws + losses;
            const cachedForm =
              (teamId ? teamFormCache.get(teamCacheKey(target.slug, teamId)) : undefined) ||
              teamFormCache.get(teamCacheKey(target.slug, teamName)) ||
              [];

            return {
              rank: Number.isFinite(rankNum) && rankNum > 0 ? rankNum : idx + 1,
              teamId,
              teamName,
              shortName,
              logo,
              played: computedPlayed,
              wins,
              draws,
              losses,
              gf,
              ga,
              diff,
              points,
              pct: pct || undefined,
              streak: streak || undefined,
              form: cachedForm.slice(-5),
              note: e.note?.description,
            };
          });

          rows.sort((a, b) => a.rank - b.rank);
          return { name: g.name || target.league, rows };
        })
        .filter((g) => g.rows.length > 0);

      // Populate missing last-5 form boxes for top rows (cached 5m per team, 2m per league table)
      const missingFormRows: StandingsRow[] = [];
      for (const g of groups) {
        for (const r of g.rows.slice(0, 10)) {
          if (r.form.length === 0 && r.teamId) {
            missingFormRows.push(r);
          }
        }
      }
      if (missingFormRows.length > 0) {
        await Promise.allSettled(
          missingFormRows.slice(0, 12).map(async (r) => {
            if (!r.teamId) return;
            const games = await fetchTeamRecentGames(target, r.teamId);
            if (games.length > 0) {
              r.form = games.map((gm) => gm.result);
            }
          })
        );
      }

      const payload: StandingsPayload = {
        leagueSlug: target.slug,
        league: target.league,
        country: target.country,
        sport: target.sport,
        hasDraw: target.hasDraw,
        groups,
        updatedAt: new Date().toISOString(),
      };
      standingsCache.set(target.slug, { timestamp: Date.now(), payload });
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Unable to load league table right now.' });
    } finally {
      clearTimeout(timeout);
    }
  });

  // Real-time match statistics & last-5-games form history (green/amber/red boxes)
  app.get('/api/match-stats', async (req, res) => {
    const matchId = String(req.query.matchId || '').trim();
    const leagueSlug = String(req.query.leagueSlug || '').trim();
    const qHomeTeamId = String(req.query.homeTeamId || '').trim();
    const qAwayTeamId = String(req.query.awayTeamId || '').trim();
    const qHomeTeam = String(req.query.homeTeam || 'Home').trim();
    const qAwayTeam = String(req.query.awayTeam || 'Away').trim();
    const qHomeLogo = String(req.query.homeLogo || '').trim();
    const qAwayLogo = String(req.query.awayLogo || '').trim();
    const qHomeScore = String(req.query.homeScore || '0').trim();
    const qAwayScore = String(req.query.awayScore || '0').trim();
    const qStatus = (String(req.query.status || 'upcoming') as MatchStatus);
    const qKickoff = String(req.query.kickoff || '').trim();
    const qDateLabel = String(req.query.dateLabel || '').trim();
    const qHomeForm = String(req.query.homeForm || '').trim();
    const qAwayForm = String(req.query.awayForm || '').trim();
    const qHomeRecord = String(req.query.homeRecord || '').trim();
    const qAwayRecord = String(req.query.awayRecord || '').trim();

    if (!matchId || !leagueSlug) {
      res.status(400).json({ error: 'Missing match identifier.' });
      return;
    }

    const cached = matchStatsCache.get(matchId);
    if (cached && Date.now() - cached.timestamp < STATS_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    const target = FEED_TARGETS.find((t) => t.slug === leagueSlug);
    const eventId = matchId.startsWith(`espn-${leagueSlug}-`)
      ? matchId.slice(`espn-${leagueSlug}-`.length)
      : '';

    let homeLogo = qHomeLogo || undefined;
    let awayLogo = qAwayLogo || undefined;
    let homeTeamId = qHomeTeamId || undefined;
    let awayTeamId = qAwayTeamId || undefined;
    let homeRecentGames: RecentGameResult[] = [];
    let awayRecentGames: RecentGameResult[] = [];
    let homeForm: FormResult[] = parseFormList(qHomeForm);
    let awayForm: FormResult[] = parseFormList(qAwayForm);
    const stats: MatchStatRow[] = [];
    const keyEvents: ApiMatch['events'] = [];

    if (target && eventId) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6500);
      try {
        const sumUrl = `https://site.api.espn.com/apis/site/v2/sports/${target.espnPath}/summary?event=${encodeURIComponent(
          eventId
        )}`;
        const resp = await fetch(sumUrl, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (resp.ok) {
          const sum = (await resp.json()) as {
            header?: {
              competitions?: Array<{
                competitors?: Array<{
                  id?: string;
                  homeAway?: 'home' | 'away';
                  team?: { id?: string; displayName?: string; logos?: Array<{ href?: string }> };
                }>;
              }>;
            };
            boxscore?: {
              teams?: Array<{
                homeAway?: 'home' | 'away';
                team?: { id?: string; displayName?: string; logo?: string };
                statistics?: Array<{ name?: string; label?: string; displayValue?: string }>;
              }>;
            };
            lastFiveGames?: Array<{
              team?: { id?: string; displayName?: string };
              events?: Array<{
                score?: string;
                gameResult?: string;
                gameDate?: string;
                opponent?: { displayName?: string; logo?: string; logos?: Array<{ href?: string }> };
              }>;
            }>;
            keyEvents?: Array<{
              clock?: { displayValue?: string };
              text?: string;
              type?: { text?: string };
              scoringPlay?: boolean;
            }>;
          };

          const headerComps = sum.header?.competitions?.[0]?.competitors ?? [];
          const hComp = headerComps.find((c) => c.homeAway === 'home') || headerComps[0];
          const aComp = headerComps.find((c) => c.homeAway === 'away') || headerComps[1];
          if (!homeTeamId && (hComp?.team?.id || hComp?.id)) homeTeamId = hComp.team?.id || hComp.id;
          if (!awayTeamId && (aComp?.team?.id || aComp?.id)) awayTeamId = aComp.team?.id || aComp.id;
          if (!homeLogo && hComp?.team?.logos?.[0]?.href) homeLogo = hComp.team.logos[0].href;
          if (!awayLogo && aComp?.team?.logos?.[0]?.href) awayLogo = aComp.team.logos[0].href;

          // Match statistics comparison
          const boxTeams = sum.boxscore?.teams ?? [];
          if (boxTeams.length >= 2) {
            const hBox = boxTeams.find((t) => t.homeAway === 'home') || boxTeams[0];
            const aBox = boxTeams.find((t) => t.homeAway === 'away') || boxTeams[1];
            const hStats = hBox.statistics ?? [];
            const aStats = aBox.statistics ?? [];
            for (const hs of hStats.slice(0, 12)) {
              if (!hs.label && !hs.name) continue;
              const matchA = aStats.find(
                (a) => (hs.name && a.name === hs.name) || (hs.label && a.label === hs.label)
              );
              if (matchA && hs.displayValue !== undefined && matchA.displayValue !== undefined) {
                stats.push({
                  label: hs.label || hs.name || 'Stat',
                  homeValue: String(hs.displayValue),
                  awayValue: String(matchA.displayValue),
                });
              }
            }
          }

          // Last 5 games from summary (when provided, e.g., football)
          const mapFive = (arr?: NonNullable<typeof sum.lastFiveGames>[number]['events']): RecentGameResult[] => {
            if (!arr?.length) return [];
            return arr.slice(-5).map((ev) => {
              const r = String(ev.gameResult || '').toUpperCase();
              const result: FormResult = r.startsWith('W') ? 'W' : r.startsWith('L') ? 'L' : 'D';
              const d = ev.gameDate ? new Date(ev.gameDate) : null;
              return {
                date:
                  d && !Number.isNaN(d.getTime())
                    ? d.toLocaleDateString('en-UG', { month: 'short', day: 'numeric' })
                    : '',
                opponent: ev.opponent?.displayName || 'Opponent',
                opponentLogo: ev.opponent?.logo || ev.opponent?.logos?.[0]?.href,
                score: ev.score || '-',
                result,
              };
            });
          };

          if (Array.isArray(sum.lastFiveGames) && sum.lastFiveGames.length > 0) {
            const hFive = sum.lastFiveGames.find(
              (t) =>
                (homeTeamId && String(t.team?.id) === String(homeTeamId)) ||
                t.team?.displayName?.toLowerCase() === qHomeTeam.toLowerCase()
            );
            const aFive = sum.lastFiveGames.find(
              (t) =>
                (awayTeamId && String(t.team?.id) === String(awayTeamId)) ||
                t.team?.displayName?.toLowerCase() === qAwayTeam.toLowerCase()
            );
            homeRecentGames = mapFive(hFive?.events);
            awayRecentGames = mapFive(aFive?.events);
          }

          for (const ev of (sum.keyEvents ?? []).slice(-10)) {
            keyEvents.push({
              minute: ev.clock?.displayValue || '',
              text: ev.text || ev.type?.text || 'Match event',
              type: ev.scoringPlay ? 'goal' : (ev.type?.text || '').toLowerCase().includes('card') ? 'card' : 'info',
            });
          }
        }
      } catch {
        // Fallback below will still return team schedule history
      } finally {
        clearTimeout(timeout);
      }
    }

    // Fallback to /teams/<id>/schedule for NBA, NFL, NHL, MLB, Rugby, or if summary had no lastFiveGames
    if (target && target.sport !== 'mma' && target.sport !== 'tennis' && target.sport !== 'cricket') {
      const tasks: Array<Promise<void>> = [];
      if (homeRecentGames.length === 0 && homeTeamId) {
        tasks.push(
          fetchTeamRecentGames(target, homeTeamId).then((g) => {
            homeRecentGames = g;
          })
        );
      }
      if (awayRecentGames.length === 0 && awayTeamId) {
        tasks.push(
          fetchTeamRecentGames(target, awayTeamId).then((g) => {
            awayRecentGames = g;
          })
        );
      }
      if (tasks.length > 0) {
        await Promise.allSettled(tasks);
      }
    }

    if (homeRecentGames.length > 0) {
      homeForm = homeRecentGames.map((g) => g.result);
      rememberTeamForm(leagueSlug, homeTeamId, qHomeTeam, homeForm.join(''));
    } else if (homeForm.length === 0) {
      homeForm =
        (homeTeamId ? teamFormCache.get(teamCacheKey(leagueSlug, homeTeamId)) : undefined) ||
        teamFormCache.get(teamCacheKey(leagueSlug, qHomeTeam)) ||
        [];
    }

    if (awayRecentGames.length > 0) {
      awayForm = awayRecentGames.map((g) => g.result);
      rememberTeamForm(leagueSlug, awayTeamId, qAwayTeam, awayForm.join(''));
    } else if (awayForm.length === 0) {
      awayForm =
        (awayTeamId ? teamFormCache.get(teamCacheKey(leagueSlug, awayTeamId)) : undefined) ||
        teamFormCache.get(teamCacheKey(leagueSlug, qAwayTeam)) ||
        [];
    }

    const payload: MatchStatsPayload = {
      matchId,
      league: target?.league || leagueSlug,
      leagueSlug,
      sport: target?.sport || 'football',
      sportLabel: target?.sportLabel || 'Sport',
      homeTeam: qHomeTeam,
      awayTeam: qAwayTeam,
      homeLogo,
      awayLogo,
      homeScore: qHomeScore,
      awayScore: qAwayScore,
      status: qStatus,
      kickoff: qKickoff,
      dateLabel: qDateLabel,
      homeRecord: qHomeRecord || undefined,
      awayRecord: qAwayRecord || undefined,
      homeForm: homeForm.slice(-5),
      awayForm: awayForm.slice(-5),
      homeRecentGames: homeRecentGames.slice(-5),
      awayRecentGames: awayRecentGames.slice(-5),
      stats,
      keyEvents,
    };

    matchStatsCache.set(matchId, { timestamp: Date.now(), payload });
    res.json(payload);
  });

  // Live sports news feed + specific YouTube highlight video links (zero source branding)
  interface ApiNewsItem {
    id: string;
    headline: string;
    summary: string;
    sport: string;
    category: string;
    publishedAt: string;
    imageUrl?: string;
    youtubeUrl: string;
    youtubeVideoId?: string;
    youtubeTitle?: string;
  }

  const newsCache = new Map<string, { timestamp: number; items: ApiNewsItem[] }>();
  const youtubeCache = new Map<string, { timestamp: number; videoId: string; title?: string }>();
  const teamNewsImageCache = new Map<string, { timestamp: number; url: string; matchedTeam: string }>();
  const venueImageCache = new Map<string, string | null>();
  const NEWS_TTL_MS = 5 * 60_000;
  const YT_TTL_MS = 30 * 60_000;
  const TEAM_IMG_TTL_MS = 60 * 60_000;

  function normalizeTeamKey(raw: string): string {
    return raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function rememberTeamNewsImage(teamLabel: string, url: string) {
    if (!teamLabel || !url || !/^https?:\/\//.test(url)) return;
    if (url.includes('stitcher/sports/')) return; // skip generic graphic stitcher
    const key = normalizeTeamKey(teamLabel);
    if (key.length < 4) return;
    teamNewsImageCache.set(key, { timestamp: Date.now(), url, matchedTeam: teamLabel });
  }

  function findStrictTeamImage(teamName: string): string | null {
    const key = normalizeTeamKey(teamName);
    if (!key) return null;
    const direct = teamNewsImageCache.get(key);
    if (direct && Date.now() - direct.timestamp < TEAM_IMG_TTL_MS) {
      return direct.url;
    }
    return null;
  }

  // Resolve real embeddable YouTube highlight video IDs using oEmbed check
  async function resolveYouTubeHighlight(
    query: string
  ): Promise<{ youtubeUrl: string; youtubeVideoId?: string; youtubeTitle?: string }> {
    const cleanQ = query.replace(/["'<>]/g, '').slice(0, 95).trim();
    const fallbackUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQ)}`;
    const ck = cleanQ.toLowerCase();
    const cached = youtubeCache.get(ck);
    if (cached && Date.now() - cached.timestamp < YT_TTL_MS) {
      return {
        youtubeUrl: `https://www.youtube.com/watch?v=${cached.videoId}`,
        youtubeVideoId: cached.videoId,
        youtubeTitle: cached.title,
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const r = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQ)}`,
        {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        }
      );
      if (!r.ok) return { youtubeUrl: fallbackUrl };
      const html = await r.text();
      const ids = Array.from(
        new Set(Array.from(html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)).map((m) => m[1]))
      ).slice(0, 4);

      for (const videoId of ids) {
        try {
          const oeCtrl = new AbortController();
          const oeT = setTimeout(() => oeCtrl.abort(), 1800);
          const oe = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(
              `https://www.youtube.com/watch?v=${videoId}`
            )}&format=json`,
            { signal: oeCtrl.signal }
          );
          clearTimeout(oeT);
          if (!oe.ok) continue;
          const oj = (await oe.json()) as { title?: string };
          const title = typeof oj.title === 'string' ? oj.title : undefined;
          youtubeCache.set(ck, { timestamp: Date.now(), videoId, title });
          return {
            youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
            youtubeVideoId: videoId,
            youtubeTitle: title,
          };
        } catch {
          // try next candidate
        }
      }
      return { youtubeUrl: fallbackUrl };
    } catch {
      return { youtubeUrl: fallbackUrl };
    } finally {
      clearTimeout(timeout);
    }
  }

  const NEWS_FEEDS: Array<{ sport: string; path: string; label: string; limit: number }> = [
    { sport: 'football', path: 'soccer/eng.1', label: 'Premier League', limit: 8 },
    { sport: 'football', path: 'soccer/esp.1', label: 'La Liga', limit: 6 },
    { sport: 'football', path: 'soccer/uefa.champions', label: 'Champions League', limit: 6 },
    { sport: 'football', path: 'soccer/ita.1', label: 'Serie A', limit: 5 },
    { sport: 'basketball', path: 'basketball/nba', label: 'NBA', limit: 6 },
    { sport: 'cricket', path: 'cricket/8676', label: 'Cricket', limit: 4 },
    { sport: 'american_football', path: 'football/nfl', label: 'NFL', limit: 4 },
  ];

  async function warmStrictTeamNewsImages() {
    const anyRecent = Array.from(teamNewsImageCache.values()).some(
      (v) => Date.now() - v.timestamp < NEWS_TTL_MS
    );
    if (anyRecent) return;
    await Promise.allSettled(
      NEWS_FEEDS.slice(0, 6).map(async (feed) => {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 4000);
        try {
          const r = await fetch(
            `https://site.api.espn.com/apis/site/v2/sports/${feed.path}/news?limit=${feed.limit}`,
            { signal: ctrl.signal, headers: { Accept: 'application/json' } }
          );
          if (!r.ok) return;
          const data = (await r.json()) as {
            articles?: Array<{
              images?: Array<{ url?: string; width?: number }>;
              categories?: Array<{ description?: string; type?: string }>;
            }>;
          };
          for (const a of data.articles ?? []) {
            const bestImg =
              a.images?.find((im) => im.url && (im.width || 0) >= 600)?.url ||
              a.images?.[0]?.url;
            if (!bestImg) continue;
            const teamCats = (a.categories ?? []).filter((c) => c.type === 'team' && c.description);
            // Only cache focused single-team or two-team match stories (never league-wide roundups)
            if (teamCats.length >= 1 && teamCats.length <= 2) {
              for (const cat of teamCats) {
                rememberTeamNewsImage(cat.description!, bestImg);
              }
            }
          }
        } catch {
          // ignore
        } finally {
          clearTimeout(t);
        }
      })
    );
  }

  // Strictly match a real photo to each specific match (real team news photo OR exact stadium/arena photo)
  // NEVER mixes teams and NEVER returns AI images.
  app.post('/api/match-photos', async (req, res) => {
    const body = (req.body ?? {}) as {
      matches?: Array<{
        id?: string;
        homeTeam?: string;
        awayTeam?: string;
        venueId?: string;
        venueName?: string;
        sport?: string;
      }>;
    };
    const items = Array.isArray(body.matches) ? body.matches.slice(0, 16) : [];
    const photos: Record<string, string> = {};
    if (items.length === 0) {
      res.json({ photos });
      return;
    }

    await warmStrictTeamNewsImages();

    const venueToMatchIds = new Map<string, string[]>();
    const usedUrls = new Set<string>();

    for (const m of items) {
      if (!m.id) continue;
      // 1. Check strict focused team photo (never reused on a different match)
      const homePhoto = m.homeTeam ? findStrictTeamImage(m.homeTeam) : null;
      const awayPhoto = m.awayTeam ? findStrictTeamImage(m.awayTeam) : null;
      if (homePhoto && !usedUrls.has(homePhoto)) {
        photos[m.id] = homePhoto;
        usedUrls.add(homePhoto);
        continue;
      }
      if (awayPhoto && !usedUrls.has(awayPhoto)) {
        photos[m.id] = awayPhoto;
        usedUrls.add(awayPhoto);
        continue;
      }

      // 2. Check cached exact venue photo
      if (m.venueName) {
        const vk = m.venueName.toLowerCase().trim();
        if (venueImageCache.has(vk)) {
          const cachedUrl = venueImageCache.get(vk);
          if (cachedUrl && !usedUrls.has(cachedUrl)) {
            photos[m.id] = cachedUrl;
            usedUrls.add(cachedUrl);
          }
          continue;
        }
        const list = venueToMatchIds.get(m.venueName) || [];
        list.push(m.id);
        venueToMatchIds.set(m.venueName, list);
      }
    }

    // 3. For US sports with venueId, try direct venue CDN image (instant, zero rate limit)
    const usVenueLookups: Array<Promise<void>> = [];
    for (const m of items) {
      if (!m.id || photos[m.id] || !m.venueId || !m.venueName) continue;
      const sportFolder =
        m.sport === 'basketball'
          ? 'nba'
          : m.sport === 'american_football'
            ? 'nfl'
            : m.sport === 'hockey'
              ? 'nhl'
              : m.sport === 'baseball'
                ? 'mlb'
                : null;
      if (!sportFolder) continue;

      const candidate = `https://a.espncdn.com/i/venues/${sportFolder}/day/${encodeURIComponent(m.venueId)}.jpg`;
      const vk = m.venueName.toLowerCase().trim();
      usVenueLookups.push(
        (async () => {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 2200);
          try {
            const hr = await fetch(candidate, { method: 'HEAD', signal: ctrl.signal });
            if (hr.ok) {
              venueImageCache.set(vk, candidate);
              photos[m.id!] = candidate;
              venueToMatchIds.delete(m.venueName!);
            }
          } catch {
            // fall through to batched Wikipedia lookup
          } finally {
            clearTimeout(t);
          }
        })()
      );
    }
    if (usVenueLookups.length > 0) {
      await Promise.allSettled(usVenueLookups);
    }

    // 4. ONE batched Wikipedia exact-title lookup for remaining uncached stadiums/arenas
    const remainingVenues = Array.from(venueToMatchIds.keys()).slice(0, 20);
    if (remainingVenues.length > 0) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4500);
      try {
        const titlesParam = remainingVenues.join('|');
        const wu = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
          titlesParam
        )}&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=1000&format=json`;
        const wr = await fetch(wu, {
          signal: ctrl.signal,
          headers: { 'User-Agent': 'BetjerSportsApp/1.0 (match venue lookup)' },
        });
        if (wr.ok) {
          const wj = (await wr.json()) as {
            query?: {
              redirects?: Array<{ from: string; to: string }>;
              normalized?: Array<{ from: string; to: string }>;
              pages?: Record<string, { title?: string; thumbnail?: { source?: string } }>;
            };
          };
          const normMap = new Map<string, string>();
          for (const n of wj.query?.normalized ?? []) normMap.set(n.from.toLowerCase(), n.to.toLowerCase());
          for (const r of wj.query?.redirects ?? []) normMap.set(r.from.toLowerCase(), r.to.toLowerCase());

          const titleToImg = new Map<string, string>();
          for (const p of Object.values(wj.query?.pages ?? {})) {
            const src = p.thumbnail?.source;
            if (p.title && src && !src.toLowerCase().includes('.svg')) {
              titleToImg.set(p.title.toLowerCase(), src);
            }
          }

          for (const vName of remainingVenues) {
            let cur = vName.toLowerCase().trim();
            for (let hop = 0; hop < 3; hop += 1) {
              const next = normMap.get(cur);
              if (!next) break;
              cur = next;
            }
            const img = titleToImg.get(cur) || titleToImg.get(vName.toLowerCase().trim()) || null;
            venueImageCache.set(vName.toLowerCase().trim(), img);
            if (img) {
              for (const mid of venueToMatchIds.get(vName) ?? []) {
                photos[mid] = img;
              }
            }
          }
        }
      } catch {
        // Leave missing — client shows exact real-logo match card (never wrong team!)
      } finally {
        clearTimeout(t);
      }
    }

    res.json({ photos });
  });

  app.get('/api/news', async (req, res) => {
    const sport = String(req.query.sport || 'all').toLowerCase();
    const force = req.query.refresh === '1' || req.query.refresh === 'true';

    const cached = newsCache.get(sport);
    if (!force && cached && Date.now() - cached.timestamp < NEWS_TTL_MS) {
      res.json({ sport, items: cached.items, updatedAt: new Date(cached.timestamp).toISOString() });
      return;
    }

    const targets =
      sport === 'all' ? NEWS_FEEDS : NEWS_FEEDS.filter((f) => f.sport === sport);

    const results = await Promise.allSettled(
      targets.map(async (feed) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          const r = await fetch(
            `https://site.api.espn.com/apis/site/v2/sports/${feed.path}/news?limit=${feed.limit}`,
            { signal: controller.signal, headers: { Accept: 'application/json' } }
          );
          if (!r.ok) return [];
          const data = (await r.json()) as {
            articles?: Array<{
              id?: number | string;
              headline?: string;
              description?: string;
              published?: string;
              images?: Array<{ url?: string; width?: number }>;
              categories?: Array<{ description?: string; type?: string }>;
            }>;
          };
          return (data.articles ?? []).map((a, idx) => {
            const headline = (a.headline || '').trim();
            const bestImg =
              a.images?.find((im) => im.url && (im.width || 0) >= 600)?.url ||
              a.images?.[0]?.url;

            // Save strict team-only editorial images for Popular Matches (only 1-2 teams tagged, never roundups)
            if (bestImg) {
              const teamCats = (a.categories ?? []).filter((c) => c.type === 'team' && c.description);
              if (teamCats.length >= 1 && teamCats.length <= 2) {
                for (const cat of teamCats) {
                  rememberTeamNewsImage(cat.description!, bestImg);
                }
              }
            }

            return {
              id: `news-${feed.path}-${a.id ?? idx}`,
              headline,
              summary: (a.description || '').trim(),
              sport: feed.sport,
              category: feed.label,
              publishedAt: a.published || new Date().toISOString(),
              imageUrl: bestImg,
              searchQuery: `${headline} ${feed.label} highlights`,
            };
          });
        } catch {
          return [];
        } finally {
          clearTimeout(timeout);
        }
      })
    );

    const seen = new Set<string>();
    const combined: Array<{
      id: string;
      headline: string;
      summary: string;
      sport: string;
      category: string;
      publishedAt: string;
      imageUrl?: string;
      searchQuery: string;
    }> = [];

    for (const r of results) {
      if (r.status !== 'fulfilled') continue;
      for (const item of r.value) {
        if (!item.headline) continue;
        const key = item.headline.toLowerCase().slice(0, 60);
        if (seen.has(key)) continue;
        seen.add(key);
        combined.push(item);
      }
    }

    combined.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    const sliced = combined.slice(0, 14);

    // Resolve embeddable real YouTube videos in parallel for top 10 stories
    const enriched: ApiNewsItem[] = await Promise.all(
      sliced.map(async (item, idx) => {
        if (idx < 10) {
          const yt = await resolveYouTubeHighlight(item.searchQuery);
          return {
            id: item.id,
            headline: item.headline,
            summary: item.summary,
            sport: item.sport,
            category: item.category,
            publishedAt: item.publishedAt,
            imageUrl: item.imageUrl,
            youtubeUrl: yt.youtubeUrl,
            youtubeVideoId: yt.youtubeVideoId,
            youtubeTitle: yt.youtubeTitle,
          };
        }
        return {
          id: item.id,
          headline: item.headline,
          summary: item.summary,
          sport: item.sport,
          category: item.category,
          publishedAt: item.publishedAt,
          imageUrl: item.imageUrl,
          youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(
            item.searchQuery
          )}`,
        };
      })
    );

    newsCache.set(sport, { timestamp: Date.now(), items: enriched });
    res.json({
      sport,
      items: enriched,
      updatedAt: new Date().toISOString(),
    });
  });

  const isConfiguredSecret = (val?: string) => {
    if (!val) return false;
    const trimmed = val.trim();
    if (!trimmed) return false;
    const lower = trimmed.toLowerCase();
    return (
      !lower.includes('placeholder') &&
      !lower.includes('replace') &&
      !lower.includes('your_') &&
      !lower.startsWith('sk_test_replace') &&
      !lower.includes('example')
    );
  };

  // Real-money payment gateway status (never exposes secrets)
  app.get('/api/payments/config', (_req, res) => {
    const stripeReady = isConfiguredSecret(process.env.STRIPE_SECRET_KEY);
    const paypalReady =
      isConfiguredSecret(process.env.PAYPAL_CLIENT_ID) &&
      isConfiguredSecret(process.env.PAYPAL_CLIENT_SECRET);
    const googlePayReady = isConfiguredSecret(process.env.GOOGLE_PAY_MERCHANT_ID) && stripeReady;
    const applePayReady = stripeReady;
    const bankCreditReady = isConfiguredSecret(process.env.OWNER_PAYOUT_DESTINATION);

    res.json({
      livePaymentsReady: stripeReady || paypalReady || googlePayReady,
      methods: {
        card: stripeReady,
        google_pay: googlePayReady,
        paypal: paypalReady,
        apple_pay: applePayReady,
        bank_credit: bankCreditReady,
      },
    });
  });

  app.post('/api/payments/real-checkout', (req, res) => {
    const body = (req.body ?? {}) as {
      method?: string;
      mode?: string;
      amount?: number;
      userId?: string;
    };
    const amount = Number(body.amount);
    const method = String(body.method || '');
    const txMode = body.mode === 'withdraw' ? 'withdraw' : 'deposit';

    if (!body.userId || !Number.isFinite(amount) || amount < 1000) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_REQUEST',
        message: 'Enter a valid amount of at least UGX 1,000.',
      });
      return;
    }

    const stripeReady = isConfiguredSecret(process.env.STRIPE_SECRET_KEY);
    const paypalReady =
      isConfiguredSecret(process.env.PAYPAL_CLIENT_ID) &&
      isConfiguredSecret(process.env.PAYPAL_CLIENT_SECRET);
    const googlePayReady = isConfiguredSecret(process.env.GOOGLE_PAY_MERCHANT_ID) && stripeReady;

    const methodReady =
      method === 'paypal'
        ? paypalReady
        : method === 'google_pay'
          ? googlePayReady
          : method === 'card' || method === 'apple_pay'
            ? stripeReady
            : false;

    if (!methodReady) {
      res.status(503).json({
        ok: false,
        code: 'PROCESSOR_NOT_CONFIGURED',
        message:
          txMode === 'deposit'
            ? 'Live merchant credentials for this payment method are not connected on the server yet. Switch to Demo mode to deposit and bet immediately.'
            : 'Live payout gateway credentials are not connected on the server yet.',
      });
      return;
    }

    res.status(501).json({
      ok: false,
      code: 'WEBHOOK_SETUP_REQUIRED',
      message:
        'Merchant credentials detected. Complete live webhook verification with your payment provider before accepting real money.',
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Betjer server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Betjer server:', err);
  process.exit(1);
});
