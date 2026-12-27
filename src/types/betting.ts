export type RegionKey = 'all' | 'europe' | 'uefa_caf' | 'africa' | 'americas_asia';
export type SportCategory =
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
export type MatchStatus = 'live' | 'upcoming' | 'finished';
export type MatchSource = 'google_search' | 'espn';
export type PaymentMethodType = 'card' | 'google_pay' | 'paypal' | 'apple_pay' | 'bank_credit';
export type ThemeMode = 'dark' | 'light';
export type WalletMode = 'demo' | 'real';
export type PlayerTab = 'sports' | 'live' | 'news' | 'casino' | 'mybets' | 'wallet';
export type BetStatus = 'open' | 'won' | 'lost' | 'cashed_out' | 'voided';

export interface NewsItem {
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
export type TransactionType =
  | 'deposit'
  | 'withdraw'
  | 'bet_stake'
  | 'bet_win'
  | 'cash_out'
  | 'admin_adjust'
  | 'bet_void';

export interface MatchEvent {
  minute: string;
  text: string;
  type: 'goal' | 'card' | 'info';
}

export interface Citation {
  title: string;
  url: string;
}

export type FormResult = 'W' | 'D' | 'L';

export interface LiveMatch {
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
  matchPhoto?: string;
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
  events: MatchEvent[];
  source: MatchSource;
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
  prevOdds?: {
    home?: number;
    draw?: number;
    away?: number;
  };
}

export interface RecentGameResult {
  date: string;
  opponent: string;
  opponentLogo?: string;
  score: string;
  result: FormResult;
}

export interface MatchStatRow {
  label: string;
  homeValue: string;
  awayValue: string;
}

export interface MatchStatsPayload {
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
  keyEvents: MatchEvent[];
}

export interface StandingsRow {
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

export interface StandingsGroup {
  name: string;
  rows: StandingsRow[];
}

export interface StandingsPayload {
  leagueSlug: string;
  league: string;
  country: string;
  sport: string;
  hasDraw: boolean;
  groups: StandingsGroup[];
  updatedAt: string;
}

export interface BetslipItem {
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  league: string;
  kickoff: string;
  eventDateIso?: string;
  marketName: string;
  selectionId: string;
  selectionLabel: string;
  odds: number;
  isLive: boolean;
}

export interface UserAccount {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalStaked: number;
  totalWon: number;
  totalLost: number;
  realBalance?: number;
  realDeposited?: number;
  realWithdrawn?: number;
  realStaked?: number;
  realWon?: number;
  realLost?: number;
  frozen: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SavedPaymentMethod {
  id: string;
  userId: string;
  type: PaymentMethodType;
  brand?: string;
  last4?: string;
  expiry?: string;
  label: string;
  createdAt: string;
}

export interface BetTicket {
  id: string;
  userId: string;
  userEmail?: string;
  ticketCode: string;
  mode?: WalletMode;
  stake: number;
  totalOdds: number;
  bonusPercent: number;
  bonusAmount: number;
  whtAmount: number;
  potentialWin: number;
  payout?: number;
  status: BetStatus;
  selectionCount: number;
  selectionSummary: string;
  selections: BetslipItem[];
  createdAt: string;
  settledAt?: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  reference: string;
  mode?: WalletMode;
  type: TransactionType;
  paymentMethod?: PaymentMethodType;
  methodLabel?: string;
  amount: number;
  fee: number;
  balanceAfter: number;
  description: string;
  timestamp: string;
  status: 'completed' | 'simulated' | 'pending';
}

export interface HouseSettlement {
  id: string;
  userId: string;
  userDisplayName?: string;
  userEmail?: string;
  ticketCode: string;
  mode?: WalletMode;
  amount: number;
  selectionSummary?: string;
  status: 'queued' | 'settled_demo';
  createdAt: string;
  settledAt?: string;
}

export interface PrivateOwnerConfig {
  payoutType: 'bank_merchant' | 'card_payout' | 'paypal' | 'mtn_momo';
  payoutDestination: string;
  payoutHolderName: string;
  updatedAt: string;
}

export interface PublicPlatformConfig {
  bettingEnabled: boolean;
  paymentsEnabled: boolean;
  maxWinBonusPercent: number;
  enabledMethods: PaymentMethodType[];
  updatedAt: string;
}

export interface AdminAuditLog {
  id: string;
  actorEmail: string;
  action: string;
  targetId: string;
  targetLabel?: string;
  reason: string;
  amountDelta?: number;
  createdAt: string;
}
