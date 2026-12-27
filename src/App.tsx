import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Flame,
  Gamepad2,
  LogOut,
  Moon,
  Newspaper,
  ReceiptText,
  RefreshCw,
  Search,
  Sun,
  Ticket,
  Trophy,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase';
import {
  BetslipItem,
  BetTicket,
  LiveMatch,
  PaymentMethodType,
  PlayerTab,
  PublicPlatformConfig,
  RegionKey,
  SavedPaymentMethod,
  SportCategory,
  ThemeMode,
  UserAccount,
  WalletMode,
  WalletTransaction,
} from './types/betting';
import {
  APP_BRAND_CREATOR,
  calculateBetMath,
  formatRelativeTime,
  formatUgx,
  generateId,
} from './utils/ugx';
import { MatchdayTheater } from './components/MatchdayTheater';
import { MatchCard } from './components/MatchCard';
import { BetSlip } from './components/BetSlip';
import { TransactionModal } from './components/TransactionModal';
import { AuthModal } from './components/AuthModal';
import { MyBetsView } from './components/MyBetsView';
import { WalletView } from './components/WalletView';
import { AdminConsole } from './components/AdminConsole';
import { LeagueOption, LeagueTableModal } from './components/LeagueTableModal';
import { MatchStatsModal } from './components/MatchStatsModal';
import { PopularMatchesCarousel } from './components/PopularMatchesCarousel';
import { NewsView } from './components/NewsView';
import { CasinoView } from './components/CasinoView';
import { OfflineOverlay } from './components/OfflineOverlay';

const THEME_STORAGE_KEY = 'bet_jer_ug_theme';
const WALLET_MODE_STORAGE_KEY = 'bet_jer_ug_wallet_mode';
const MATCH_ALERTS_STORAGE_KEY = 'betjer_match_alerts';
const MATCH_NOTIFIED_STORAGE_KEY = 'betjer_notified_alerts';

const DEFAULT_PUBLIC_CONFIG: PublicPlatformConfig = {
  bettingEnabled: true,
  paymentsEnabled: true,
  maxWinBonusPercent: 100,
  enabledMethods: ['card', 'google_pay', 'paypal', 'apple_pay', 'bank_credit'],
  updatedAt: new Date().toISOString(),
};

const SPORT_TABS: Array<{ id: SportCategory; label: string }> = [
  { id: 'all', label: 'All Sports' },
  { id: 'football', label: 'Football' },
  { id: 'basketball', label: 'NBA' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'rugby', label: 'Rugby' },
  { id: 'american_football', label: 'NFL' },
  { id: 'hockey', label: 'NHL' },
  { id: 'baseball', label: 'MLB' },
  { id: 'tennis', label: 'Tennis' },
  { id: 'mma', label: 'MMA' },
];

const REGION_TABS: Array<{ id: RegionKey; label: string }> = [
  { id: 'all', label: 'All World' },
  { id: 'europe', label: 'Top Europe' },
  { id: 'uefa_caf', label: 'UEFA & CAF' },
  { id: 'africa', label: 'Africa' },
  { id: 'americas_asia', label: 'Americas & Asia' },
];

function formatDateIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getQuickDates(): Array<{ iso: string; label: string }> {
  return [-1, 0, 1, 2, 3].map((offset) => {
    const iso = formatDateIso(offset);
    if (offset === -1) return { iso, label: 'Yesterday' };
    if (offset === 0) return { iso, label: 'Today' };
    if (offset === 1) return { iso, label: 'Tomorrow' };
    const d = new Date(iso + 'T12:00:00');
    return {
      iso,
      label: d.toLocaleDateString('en-UG', { weekday: 'short', day: 'numeric' }),
    };
  });
}

export default function App() {
  const isAdminRoute = window.location.pathname.startsWith('/admin');

  // Theme preference persisted locally
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  // Firebase Auth readiness
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Render isolated Owner Admin Console at /admin
  if (isAdminRoute) {
    return (
      <AdminConsole
        authUser={authUser}
        authReady={authReady}
        theme={theme}
        onSetTheme={setTheme}
      />
    );
  }

  return (
    <PlayerApp
      authUser={authUser}
      authReady={authReady}
      theme={theme}
      onSetTheme={setTheme}
    />
  );
}

interface PlayerAppProps {
  authUser: User | null;
  authReady: boolean;
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
}

function PlayerApp({ authUser, authReady, theme, onSetTheme }: PlayerAppProps) {
  const [activeTab, setActiveTab] = useState<PlayerTab>('sports');
  const [sport, setSport] = useState<SportCategory>('all');
  const [region, setRegion] = useState<RegionKey>('all');
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateIso(0));
  const [selectedLeague, setSelectedLeague] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedLeagues, setCollapsedLeagues] = useState<Record<string, boolean>>({});
  const [walletMode, setWalletMode] = useState<WalletMode>(() => {
    try {
      return localStorage.getItem(WALLET_MODE_STORAGE_KEY) === 'real' ? 'real' : 'demo';
    } catch {
      return 'demo';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(WALLET_MODE_STORAGE_KEY, walletMode);
    } catch {
      // ignore storage errors
    }
  }, [walletMode]);

  // Live world match scores state
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedSyncing, setFeedSyncing] = useState(false);
  const [liveModalMatchId, setLiveModalMatchId] = useState<string | null>(null);
  const [statsMatch, setStatsMatch] = useState<LiveMatch | null>(null);
  const [leagueTableSlug, setLeagueTableSlug] = useState<string | null>(null);
  const [availableLeagues, setAvailableLeagues] = useState<LeagueOption[]>([]);

  // Connectivity state for offline loading animation
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [retryingConnection, setRetryingConnection] = useState(false);

  // Persisted match-start alert subscriptions
  const [alertedMatchIds, setAlertedMatchIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(MATCH_ALERTS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [notifiedMatchIds, setNotifiedMatchIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(MATCH_NOTIFIED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MATCH_ALERTS_STORAGE_KEY, JSON.stringify(alertedMatchIds));
    } catch {
      // ignore storage errors
    }
  }, [alertedMatchIds]);

  useEffect(() => {
    try {
      localStorage.setItem(MATCH_NOTIFIED_STORAGE_KEY, JSON.stringify(notifiedMatchIds));
    } catch {
      // ignore storage errors
    }
  }, [notifiedMatchIds]);

  useEffect(() => {
    if (!liveModalMatchId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLiveModalMatchId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [liveModalMatchId]);

  useEffect(() => {
    fetch('/api/leagues')
      .then((r) => r.json())
      .then((d: { leagues?: LeagueOption[] }) => {
        if (Array.isArray(d.leagues)) setAvailableLeagues(d.leagues);
      })
      .catch(() => {
        // non-blocking
      });
  }, []);

  // Player account state (synced from Firestore)
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [bets, setBets] = useState<BetTicket[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [savedMethods, setSavedMethods] = useState<SavedPaymentMethod[]>([]);
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig>(DEFAULT_PUBLIC_CONFIG);

  // Bet slip & UI state
  const [betslip, setBetslip] = useState<BetslipItem[]>([]);
  const [stake, setStake] = useState<number>(5000);
  const [mobileSlipOpen, setMobileSlipOpen] = useState(false);
  const [slipBump, setSlipBump] = useState(false);
  const [balancePulse, setBalancePulse] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [txModal, setTxModal] = useState<{ open: boolean; mode: 'deposit' | 'withdraw' }>({
    open: false,
    mode: 'deposit',
  });
  const [toast, setToast] = useState<{ id: number; message: string; tone: 'emerald' | 'rose' | 'amber' } | null>(
    null
  );
  const prevBalanceRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: 'emerald' | 'rose' | 'amber' = 'emerald') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  // Public non-sensitive platform config (no owner info ever)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'public_config', 'platform'),
      (snap) => {
        if (snap.exists()) {
          setPublicConfig(snap.data() as PublicPlatformConfig);
        }
      },
      () => {
        // Use defaults if config doc hasn't been initialized by owner yet
      }
    );
    return unsub;
  }, []);

  // Ensure player profile exists & attach live Firestore listeners on sign-in
  const uid = authUser?.uid;
  useEffect(() => {
    if (!authReady || !uid || !authUser) {
      setAccount(null);
      setBets([]);
      setTransactions([]);
      setSavedMethods([]);
      prevBalanceRef.current = null;
      return;
    }

    let cancelled = false;
    const ensureProfile = async () => {
      try {
        const userRef = doc(db, 'users', uid);
        const snap = await getDoc(userRef);
        if (!snap.exists() && !cancelled) {
          const now = new Date().toISOString();
          const newAccount: UserAccount = {
            uid,
            displayName: (authUser.displayName || authUser.email?.split('@')[0] || 'Player').slice(0, 120),
            email: authUser.email || 'player@example.com',
            balance: 50000,
            totalDeposited: 50000,
            totalWithdrawn: 0,
            totalStaked: 0,
            totalWon: 0,
            totalLost: 0,
            realBalance: 0,
            realDeposited: 0,
            realWithdrawn: 0,
            realStaked: 0,
            realWon: 0,
            realLost: 0,
            frozen: false,
            createdAt: now,
            updatedAt: now,
          };
          const txId = generateId('TX');
          const welcomeTx: WalletTransaction = {
            id: txId,
            userId: uid,
            reference: 'BJU-WELCOME',
            mode: 'demo',
            type: 'deposit',
            paymentMethod: 'bank_credit',
            methodLabel: 'Welcome Credit',
            amount: 50000,
            fee: 0,
            balanceAfter: 50000,
            description: 'Welcome demo balance on Betjer',
            timestamp: now,
            status: 'simulated',
          };
          const batch = writeBatch(db);
          batch.set(userRef, newAccount);
          batch.set(doc(db, 'users', uid, 'transactions', txId), welcomeTx);
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }
    };
    ensureProfile();

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setAccount(snap.data() as UserAccount);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubBets = onSnapshot(
      query(collection(db, 'users', uid, 'bets'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BetTicket)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setBets(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bets`)
    );

    const unsubTx = onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as WalletTransaction)
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`)
    );

    const unsubMethods = onSnapshot(
      query(collection(db, 'users', uid, 'payment_methods'), limit(20)),
      (snap) => {
        setSavedMethods(snap.docs.map((d) => d.data() as SavedPaymentMethod));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/payment_methods`)
    );

    return () => {
      cancelled = true;
      unsubUser();
      unsubBets();
      unsubTx();
      unsubMethods();
    };
  }, [authReady, uid, authUser]);

  const activeBalance = account
    ? walletMode === 'real'
      ? (account.realBalance ?? 0)
      : account.balance
    : 0;

  // Balance pulse animation
  useEffect(() => {
    if (!account) return;
    if (prevBalanceRef.current !== null && prevBalanceRef.current !== activeBalance) {
      setBalancePulse(true);
      const t = window.setTimeout(() => setBalancePulse(false), 560);
      prevBalanceRef.current = activeBalance;
      return () => window.clearTimeout(t);
    }
    prevBalanceRef.current = activeBalance;
  }, [account, activeBalance]);

  // Fetch live, upcoming, and finished multi-sport fixtures for selected sport & date
  const fetchScores = useCallback(
    async (
      targetSport: SportCategory,
      targetRegion: RegionKey,
      targetDate: string,
      force = false
    ) => {
      if (force) setFeedSyncing(true);
      else setFeedLoading((curr) => (matches.length === 0 ? true : curr));

      try {
        const params = new URLSearchParams({
          sport: targetSport,
          region: targetRegion,
          date: targetDate,
        });
        if (force) params.set('refresh', 'true');
        const res = await fetch(`/api/live-scores?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`Score feed returned HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          matches: LiveMatch[];
          lastUpdated: string;
          error?: string;
        };

        setMatches((prev) => {
          const prevById = new Map(prev.map((m) => [m.id, m]));
          return (data.matches ?? []).map((m) => {
            const old = prevById.get(m.id);
            if (!old) return m;
            return {
              ...m,
              prevOdds: {
                home: old.odds.home,
                draw: old.odds.draw,
                away: old.odds.away,
              },
            };
          });
        });
        setLastUpdated(data.lastUpdated ?? new Date().toISOString());
        setFeedError(data.matches?.length ? null : data.error || 'No fixtures found for this date.');
        if (force && data.matches?.length) {
          showToast(`Updated ${data.matches.length} fixtures`, 'emerald');
        }
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : 'Unable to reach live score feed.');
      } finally {
        setFeedLoading(false);
        setFeedSyncing(false);
      }
    },
    [matches.length, showToast]
  );

  // Refetch on sport, region, or date change
  useEffect(() => {
    setSelectedLeague('all');
    fetchScores(sport, region, selectedDate, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sport, region, selectedDate]);

  // Real-time auto-refresh every 20s while tab is visible and online
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        fetchScores(sport, region, selectedDate, false);
      }
    }, 20_000);
    return () => window.clearInterval(id);
  }, [sport, region, selectedDate, fetchScores]);

  const handleRetryConnection = useCallback(async () => {
    setRetryingConnection(true);
    const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
    setIsOnline(onlineNow);
    if (onlineNow) {
      await fetchScores(sport, region, selectedDate, true);
    } else {
      await new Promise((r) => window.setTimeout(r, 700));
    }
    setRetryingConnection(false);
  }, [fetchScores, sport, region, selectedDate]);

  // Refetch automatically when internet returns
  useEffect(() => {
    if (isOnline && matches.length === 0) {
      fetchScores(sport, region, selectedDate, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  // Toggle match-start notification alert for upcoming matches
  const handleToggleAlert = useCallback(
    async (match: LiveMatch) => {
      const wasAlerted = Boolean(alertedMatchIds[match.id]);
      if (wasAlerted) {
        setAlertedMatchIds((prev) => {
          const next = { ...prev };
          delete next[match.id];
          return next;
        });
        showToast(`Alert removed: ${match.homeTeam} vs ${match.awayTeam}`, 'amber');
        return;
      }

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {
          // Gracefully fall back to in-app toast alert
        }
      }

      setAlertedMatchIds((prev) => ({ ...prev, [match.id]: true }));
      showToast(`We'll alert you when ${match.homeTeam} vs ${match.awayTeam} starts`, 'emerald');
    },
    [alertedMatchIds, showToast]
  );

  // Fire browser Notification + in-app toast when an alerted match goes live
  useEffect(() => {
    const newlyLive = matches.filter(
      (m) => m.status === 'live' && alertedMatchIds[m.id] && !notifiedMatchIds[m.id]
    );
    if (newlyLive.length === 0) return;

    setNotifiedMatchIds((prev) => {
      const next = { ...prev };
      for (const m of newlyLive) next[m.id] = true;
      return next;
    });

    for (const m of newlyLive) {
      const title = `Kickoff: ${m.homeTeam} vs ${m.awayTeam}`;
      const body = `${m.league} is now LIVE on Betjer.`;
      showToast(`${title} is now LIVE`, 'emerald');
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, { body });
        } catch {
          // ignore browser notification failures
        }
      }
    }
  }, [matches, alertedMatchIds, notifiedMatchIds, showToast]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
      showToast('Signed in to Betjer', 'emerald');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const requireAuth = (action: () => void) => {
    if (!authUser || !account) {
      setAuthModalOpen(true);
      return;
    }
    action();
  };

  const closedMatchIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of matches) {
      if (m.status === 'finished' || m.hasPassed) set.add(m.id);
    }
    return set;
  }, [matches]);

  const handleToggleSelection = (item: BetslipItem) => {
    if (closedMatchIds.has(item.matchId)) {
      showToast('Cannot bet on a match that already passed', 'rose');
      return;
    }
    setBetslip((prev) => {
      const exact = prev.find(
        (x) =>
          x.matchId === item.matchId &&
          x.marketName === item.marketName &&
          x.selectionId === item.selectionId
      );
      if (exact) {
        return prev.filter((x) => x.matchId !== item.matchId);
      }
      setSlipBump(true);
      window.setTimeout(() => setSlipBump(false), 280);
      return [...prev.filter((x) => x.matchId !== item.matchId), item];
    });
  };

  const handleCompleteTransaction = async ({
    mode,
    walletMode: txWalletMode,
    method,
    amount,
    methodLabel,
    saveMeta,
  }: {
    mode: 'deposit' | 'withdraw';
    walletMode: WalletMode;
    method: PaymentMethodType;
    amount: number;
    methodLabel: string;
    saveMeta?: { brand?: string; last4?: string; expiry?: string; label: string };
  }): Promise<{ ok: boolean; reference?: string; error?: string }> => {
    if (!authUser || !account) {
      return { ok: false, error: 'Please sign in first.' };
    }
    if (txWalletMode === 'real') {
      return {
        ok: false,
        error: 'Real money transactions require connected live merchant keys on the server.',
      };
    }

    const fee = mode === 'withdraw' ? Math.max(0, Math.min(2500, Math.round(amount * 0.01))) : 0;
    const nextBalance = mode === 'deposit' ? account.balance + amount : account.balance - amount;
    if (nextBalance < 0) return { ok: false, error: 'Insufficient demo wallet balance.' };

    const ref = generateId(method === 'google_pay' ? 'BJU-GP' : method === 'paypal' ? 'BJU-PP' : 'BJU-CRD');
    const now = new Date().toISOString();
    const txId = generateId('TX');

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', authUser.uid), {
        balance: nextBalance,
        totalDeposited: mode === 'deposit' ? (account.totalDeposited || 0) + amount : account.totalDeposited || 0,
        totalWithdrawn: mode === 'withdraw' ? (account.totalWithdrawn || 0) + amount : account.totalWithdrawn || 0,
        updatedAt: now,
      });

      const tx: WalletTransaction = {
        id: txId,
        userId: authUser.uid,
        reference: ref,
        mode: 'demo',
        type: mode,
        paymentMethod: method,
        methodLabel,
        amount,
        fee,
        balanceAfter: nextBalance,
        description: mode === 'deposit' ? `Demo deposit via ${methodLabel}` : `Demo withdrawal to ${methodLabel}`,
        timestamp: now,
        status: 'simulated',
      };
      batch.set(doc(db, 'users', authUser.uid, 'transactions', txId), tx);

      if (saveMeta && !savedMethods.some((sm) => sm.label === saveMeta.label)) {
        const methodId = generateId('PM');
        const pm: SavedPaymentMethod = {
          id: methodId,
          userId: authUser.uid,
          type: method,
          ...(saveMeta.brand ? { brand: saveMeta.brand } : {}),
          ...(saveMeta.last4 ? { last4: saveMeta.last4 } : {}),
          ...(saveMeta.expiry ? { expiry: saveMeta.expiry } : {}),
          label: saveMeta.label,
          createdAt: now,
        };
        batch.set(doc(db, 'users', authUser.uid, 'payment_methods', methodId), pm);
      }

      await batch.commit();
      showToast(
        mode === 'deposit'
          ? `Added ${formatUgx(amount)} demo funds via ${methodLabel}`
          : `Withdrew ${formatUgx(amount)} demo funds`,
        'emerald'
      );
      return { ok: true, reference: ref };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${authUser.uid}/transactions`);
      return { ok: false, error: 'Database write failed.' };
    }
  };

  const handleDeletePaymentMethod = async (methodId: string) => {
    if (!authUser) return;
    try {
      await deleteDoc(doc(db, 'users', authUser.uid, 'payment_methods', methodId));
      showToast('Removed saved method', 'amber');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${authUser.uid}/payment_methods/${methodId}`);
    }
  };

  const handlePlaceBet = async (
    betStake: number
  ): Promise<{ ok: boolean; error?: string; ticketCode?: string }> => {
    if (!authUser || !account) return { ok: false, error: 'Sign in required.' };
    if (account.frozen) return { ok: false, error: 'Account is suspended.' };
    if (!publicConfig.bettingEnabled) return { ok: false, error: 'Betting is temporarily paused.' };

    // Prevent placing bets on any match that has already passed or finished
    const hasPassedLeg = betslip.some((s) => closedMatchIds.has(s.matchId));
    if (hasPassedLeg) {
      return {
        ok: false,
        error: 'One or more matches on your slip already passed. Remove them to continue.',
      };
    }

    const isReal = walletMode === 'real';
    const currentBal = isReal ? (account.realBalance ?? 0) : account.balance;
    if (betStake > currentBal) {
      return {
        ok: false,
        error: isReal
          ? 'Insufficient Real Money balance. Deposit first or switch to Demo mode.'
          : 'Insufficient Demo balance.',
      };
    }

    const ticketCode = generateId(isReal ? 'BJU-REAL' : 'BJU-TKT');
    const betId = generateId('BET');
    const txId = generateId('TX');
    const now = new Date().toISOString();
    const math = calculateBetMath(
      betStake,
      betslip.map((s) => s.odds),
      publicConfig.maxWinBonusPercent
    );
    const selectionSummary = betslip
      .map((s) => `${s.homeTeam} vs ${s.awayTeam} (${s.selectionLabel})`)
      .join(', ')
      .slice(0, 600);

    const ticket: BetTicket = {
      id: betId,
      userId: authUser.uid,
      userEmail: account.email,
      ticketCode,
      mode: walletMode,
      stake: betStake,
      totalOdds: math.totalOdds,
      bonusPercent: math.bonusPercent,
      bonusAmount: math.bonusAmount,
      whtAmount: math.whtAmount,
      potentialWin: math.potentialWin,
      status: 'open',
      selectionCount: betslip.length,
      selectionSummary,
      selections: [...betslip],
      createdAt: now,
    };

    const nextBalance = currentBal - betStake;
    const tx: WalletTransaction = {
      id: txId,
      userId: authUser.uid,
      reference: ticketCode,
      mode: walletMode,
      type: 'bet_stake',
      amount: betStake,
      fee: 0,
      balanceAfter: nextBalance,
      description: `Placed ${betslip.length}-leg ${isReal ? 'real money' : 'demo'} ticket`,
      timestamp: now,
      status: isReal ? 'completed' : 'simulated',
    };

    try {
      const batch = writeBatch(db);
      batch.update(
        doc(db, 'users', authUser.uid),
        isReal
          ? {
              realBalance: nextBalance,
              realStaked: (account.realStaked ?? 0) + betStake,
              updatedAt: now,
            }
          : {
              balance: nextBalance,
              totalStaked: (account.totalStaked || 0) + betStake,
              updatedAt: now,
            }
      );
      batch.set(doc(db, 'users', authUser.uid, 'bets', betId), ticket);
      batch.set(doc(db, 'users', authUser.uid, 'transactions', txId), tx);
      await batch.commit();
      setBetslip([]);
      showToast(
        `${isReal ? 'Real' : 'Demo'} ticket ${ticketCode} placed · ${formatUgx(betStake)}`,
        'emerald'
      );
      return { ok: true, ticketCode };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${authUser.uid}/bets`);
      return { ok: false, error: 'Could not place bet.' };
    }
  };

  const handleCashOut = async (bet: BetTicket) => {
    if (!authUser || !account || bet.status !== 'open') return;
    const cashOutValue = Math.round(bet.stake * 0.85);
    const now = new Date().toISOString();
    const txId = generateId('TX');
    const nextBalance = account.balance + cashOutValue;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', authUser.uid, 'bets', bet.id), {
        status: 'cashed_out',
        payout: cashOutValue,
        settledAt: now,
      });
      batch.update(doc(db, 'users', authUser.uid), {
        balance: nextBalance,
        updatedAt: now,
      });
      batch.set(doc(db, 'users', authUser.uid, 'transactions', txId), {
        id: txId,
        userId: authUser.uid,
        reference: bet.ticketCode,
        type: 'cash_out',
        amount: cashOutValue,
        fee: 0,
        balanceAfter: nextBalance,
        description: `Early cash out for ${bet.ticketCode}`,
        timestamp: now,
        status: 'simulated',
      });
      await batch.commit();
      showToast(`Cashed out ${formatUgx(cashOutValue)}`, 'amber');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}/bets/${bet.id}`);
    }
  };

  const handleSettleBet = async (bet: BetTicket, outcome: 'won' | 'lost') => {
    if (!authUser || !account || bet.status !== 'open') return;
    const now = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      if (outcome === 'won') {
        const winAmount = bet.potentialWin;
        const nextBalance = account.balance + winAmount;
        const txId = generateId('TX');
        batch.update(doc(db, 'users', authUser.uid, 'bets', bet.id), {
          status: 'won',
          payout: winAmount,
          settledAt: now,
        });
        batch.update(doc(db, 'users', authUser.uid), {
          balance: nextBalance,
          totalWon: (account.totalWon || 0) + winAmount,
          updatedAt: now,
        });
        batch.set(doc(db, 'users', authUser.uid, 'transactions', txId), {
          id: txId,
          userId: authUser.uid,
          reference: bet.ticketCode,
          type: 'bet_win',
          amount: winAmount,
          fee: bet.whtAmount,
          balanceAfter: nextBalance,
          description: `Winning payout for ${bet.ticketCode}`,
          timestamp: now,
          status: 'simulated',
        });
        await batch.commit();
        showToast(`Ticket won! +${formatUgx(winAmount)} credited`, 'emerald');
      } else {
        // Record lost bet privately in owner-only house_settlements (zero payout info in player view!)
        const setId = generateId('SET');
        batch.update(doc(db, 'users', authUser.uid, 'bets', bet.id), {
          status: 'lost',
          payout: 0,
          settledAt: now,
        });
        batch.update(doc(db, 'users', authUser.uid), {
          totalLost: (account.totalLost || 0) + bet.stake,
          updatedAt: now,
        });
        batch.set(doc(db, 'house_settlements', setId), {
          id: setId,
          userId: authUser.uid,
          userDisplayName: account.displayName,
          userEmail: account.email,
          ticketCode: bet.ticketCode,
          mode: bet.mode || 'demo',
          amount: bet.stake,
          selectionSummary: bet.selectionSummary,
          status: 'queued',
          createdAt: now,
        });
        await batch.commit();
        showToast(`Ticket ${bet.ticketCode} settled as lost`, 'rose');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}/bets/${bet.id}`);
    }
  };

  // Filtered matches & grouped by world league
  const liveMatches = useMemo(() => matches.filter((m) => m.status === 'live'), [matches]);
  const leaguesList = useMemo(() => {
    const set = new Set<string>();
    matches.forEach((m) => set.add(m.league));
    return Array.from(set).sort();
  }, [matches]);

  const visibleMatches = useMemo(() => {
    const base = activeTab === 'live' ? liveMatches : matches;
    const byLeague = selectedLeague === 'all' ? base : base.filter((m) => m.league === selectedLeague);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byLeague;
    return byLeague.filter(
      (m) =>
        m.homeTeam.toLowerCase().includes(q) ||
        m.awayTeam.toLowerCase().includes(q) ||
        m.league.toLowerCase().includes(q) ||
        m.country.toLowerCase().includes(q)
    );
  }, [matches, liveMatches, activeTab, selectedLeague, searchQuery]);

  const groupedByLeague = useMemo(() => {
    const map = new Map<
      string,
      { league: string; leagueSlug: string; sport: string; country: string; items: LiveMatch[] }
    >();
    for (const m of visibleMatches) {
      const existing = map.get(m.league);
      if (existing) existing.items.push(m);
      else
        map.set(m.league, {
          league: m.league,
          leagueSlug: m.leagueSlug,
          sport: m.sport,
          country: m.country,
          items: [m],
        });
    }
    return Array.from(map.values());
  }, [visibleMatches]);

  const selectedLeagueMeta = useMemo(() => {
    if (selectedLeague === 'all') return null;
    const fromMatches = matches.find((m) => m.league === selectedLeague);
    if (fromMatches) {
      const supportsTable =
        fromMatches.sport !== 'mma' &&
        fromMatches.sport !== 'tennis' &&
        fromMatches.sport !== 'cricket';
      return supportsTable
        ? { slug: fromMatches.leagueSlug, league: fromMatches.league }
        : null;
    }
    const fromList = availableLeagues.find((l) => l.league === selectedLeague);
    return fromList ? { slug: fromList.slug, league: fromList.league } : null;
  }, [selectedLeague, matches, availableLeagues]);

  const defaultTableSlug = useMemo(() => {
    if (selectedLeagueMeta) return selectedLeagueMeta.slug;
    const fromSport = availableLeagues.find((l) => sport !== 'all' && l.sport === sport);
    return fromSport?.slug || 'eng.1';
  }, [selectedLeagueMeta, availableLeagues, sport]);

  const activeLiveModalMatch = useMemo(() => {
    if (!liveModalMatchId) return null;
    return matches.find((m) => m.id === liveModalMatchId) || null;
  }, [matches, liveModalMatchId]);

  const openBetsCount = useMemo(() => bets.filter((b) => b.status === 'open').length, [bets]);

  const navItems: Array<{ id: PlayerTab; label: string }> = [
    { id: 'sports', label: 'Sports' },
    { id: 'live', label: `Live (${liveMatches.length})` },
    { id: 'news', label: 'News' },
    { id: 'casino', label: 'Casino' },
    { id: 'mybets', label: openBetsCount > 0 ? `My Bets (${openBetsCount})` : 'My Bets' },
    { id: 'wallet', label: 'Wallet' },
  ];

  const handleNavClick = (id: PlayerTab) => {
    if ((id === 'mybets' || id === 'wallet') && !authUser) {
      setAuthModalOpen(true);
      return;
    }
    setActiveTab(id);
  };

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-[#F5F7F9] dark:bg-[#0B0D0F] text-neutral-900 dark:text-neutral-100 transition-colors duration-200">
      {/* Top Bar — Clean 3-zone contract */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 dark:bg-[#0F1215]/95 backdrop-blur-md border-b border-neutral-200 dark:border-[#20252A]">
        <div className="max-w-[1380px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('sports')}
            className="font-display font-extrabold text-xl tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
          >
            <span>Bet</span>
            <span className="text-emerald-600 dark:text-emerald-400">jer</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-600 dark:border-emerald-400 text-neutral-900 dark:text-white font-semibold'
                      : 'border-transparent text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => requireAuth(() => setTxModal({ open: true, mode: 'deposit' }))}
            className="btn-shimmer min-h-[38px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.97] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer"
          >
            {authUser ? 'Deposit' : 'Sign In'}
          </button>
        </div>
      </header>

      {/* Secondary Toolbar: Balance, Demo/Real Switch & Black/White Theme Switch */}
      <div className="bg-white dark:bg-[#121518] border-b border-neutral-200 dark:border-[#1E2328]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            {authUser && account ? (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('wallet')}
                  className="text-left group cursor-pointer"
                >
                  <span className="block text-[10px] font-medium text-neutral-500 dark:text-neutral-400 leading-none mb-1">
                    {walletMode === 'real' ? 'Real Money' : 'Demo Balance'}
                  </span>
                  <span
                    className={`block font-mono text-sm sm:text-base font-bold tabular-nums leading-none group-hover:text-emerald-600 dark:group-hover:text-emerald-400 ${
                      balancePulse ? 'animate-balance-pulse' : ''
                    } ${walletMode === 'real' ? 'text-amber-600 dark:text-amber-400' : ''}`}
                  >
                    {formatUgx(activeBalance)}
                  </span>
                </button>

                <span className="h-6 w-px bg-neutral-200 dark:bg-[#252A30]" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setTxModal({ open: true, mode: 'withdraw' })}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:text-emerald-600 dark:hover:text-emerald-400 whitespace-nowrap cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Withdraw
                </button>

                <span className="hidden lg:inline-block h-6 w-px bg-neutral-200 dark:bg-[#252A30]" aria-hidden="true" />

                <div className="hidden lg:flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <UserIcon className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[130px] font-medium text-neutral-800 dark:text-neutral-200">
                    {account.displayName}
                  </span>
                  <button
                    type="button"
                    onClick={() => signOut(auth)}
                    aria-label="Sign out"
                    className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Sign in to manage Real &amp; Demo wallets and bet history
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Demo / Real Money Switch */}
            <div
              className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-200/80 dark:bg-[#1B2025] border border-neutral-300/60 dark:border-[#2A3036] shrink-0"
              role="group"
              aria-label="Wallet mode"
            >
              <button
                type="button"
                onClick={() => setWalletMode('demo')}
                aria-pressed={walletMode === 'demo'}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  walletMode === 'demo'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Demo
              </button>
              <button
                type="button"
                onClick={() => setWalletMode('real')}
                aria-pressed={walletMode === 'real'}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  walletMode === 'real'
                    ? 'bg-amber-500 text-neutral-950 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Real
              </button>
            </div>

            {/* Black / White Theme Switch */}
            <div
              className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-200/80 dark:bg-[#1B2025] border border-neutral-300/60 dark:border-[#2A3036] shrink-0"
              role="group"
              aria-label="Theme mode"
            >
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  theme === 'dark' ? 'bg-[#0B0D0F] text-white shadow-sm' : 'text-neutral-600'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Black</span>
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                aria-pressed={theme === 'light'}
                className={`min-h-[30px] px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  theme === 'light' ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-400'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">White</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-10">
        {activeTab === 'sports' || activeTab === 'live' ? (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
            <div className="space-y-4 min-w-0">
              {/* Popular Matches Horizontal Showcase (real match/venue photos or real-logo duel cards) */}
              {activeTab === 'sports' && matches.length > 0 && (
                <PopularMatchesCarousel
                  matches={matches}
                  betslip={betslip}
                  alertedMatchIds={alertedMatchIds}
                  onToggleSelection={handleToggleSelection}
                  onWatchMatch={(id) => setLiveModalMatchId(id)}
                  onOpenStats={(m) => setStatsMatch(m)}
                  onToggleAlert={handleToggleAlert}
                />
              )}

              {/* Score Status Bar (zero source branding) */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400 px-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300">
                    {feedLoading
                      ? 'Loading fixtures...'
                      : `${matches.length} fixtures · ${selectedDate}`}
                  </span>
                  {lastUpdated && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Updated {formatRelativeTime(lastUpdated)}</span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  disabled={feedSyncing}
                  onClick={() => fetchScores(sport, region, selectedDate, true)}
                  className="inline-flex items-center gap-1.5 font-semibold text-neutral-700 dark:text-neutral-300 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${feedSyncing ? 'animate-spin' : ''}`} />
                  Refresh Scores
                </button>
              </div>

              {/* Sport Category Switcher + Date / Calendar Picker + Search */}
              <div className="space-y-2.5">
                {/* Sports Categories: Football, NBA, Cricket, Rugby, NFL, NHL, MLB, Tennis, MMA */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/75 dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-x-auto">
                  {SPORT_TABS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSport(st.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        sport === st.id
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-neutral-700 dark:text-neutral-300 hover:bg-white/70 dark:hover:bg-[#1E2329]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {/* Day & Date Picker (past scores, today live, upcoming dates) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    {getQuickDates().map((qd) => (
                      <button
                        key={qd.iso}
                        type="button"
                        onClick={() => setSelectedDate(qd.iso)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          selectedDate === qd.iso
                            ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white'
                            : 'bg-white dark:bg-[#14171A] border-neutral-200 dark:border-[#23282D] text-neutral-700 dark:text-neutral-300 hover:border-emerald-500/60'
                        }`}
                      >
                        {qd.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                    aria-label="Choose fixture date"
                    className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] font-mono text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  />
                </div>

                {/* Football World Region Tabs */}
                {sport === 'football' && (
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/60 dark:bg-[#101316] border border-neutral-200 dark:border-[#23282D] overflow-x-auto">
                    {REGION_TABS.map((rt) => (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() => setRegion(rt.id)}
                        className={`min-h-[32px] px-3 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                          region === rt.id
                            ? 'bg-white dark:bg-[#23282E] text-neutral-900 dark:text-white shadow-sm'
                            : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                        }`}
                      >
                        {rt.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search any team, athlete, sport, or league..."
                      className="w-full min-h-[38px] pl-9 pr-3 rounded-lg bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <select
                    value={selectedLeague}
                    onChange={(e) => setSelectedLeague(e.target.value)}
                    aria-label="Filter by league"
                    className="sm:w-[220px] min-h-[38px] px-3 rounded-lg bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    <option value="all">All Leagues ({leaguesList.length})</option>
                    {leaguesList.map((lg) => (
                      <option key={lg} value={lg}>
                        {lg}
                      </option>
                    ))}
                  </select>
                  {selectedLeagueMeta && (
                    <button
                      type="button"
                      onClick={() => setLeagueTableSlug(selectedLeagueMeta.slug)}
                      className="min-h-[38px] px-3.5 rounded-lg border bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white shadow-sm text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      {selectedLeagueMeta.league} Table
                    </button>
                  )}
                </div>
              </div>

              {/* Error Banner */}
              {feedError && matches.length === 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-5 text-center space-y-3">
                  <div className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                    {feedError}
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchScores(sport, region, selectedDate, true)}
                    className="min-h-[38px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Loading Skeletons */}
              {feedLoading && matches.length === 0 ? (
                <div className="rounded-xl overflow-hidden border border-neutral-200 dark:border-[#23282D] bg-white dark:bg-[#14171A] divide-y divide-neutral-200 dark:divide-[#23282D]">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="p-4 flex items-center justify-between gap-4 animate-pulse">
                      <div className="space-y-2 flex-1">
                        <div className="h-3 w-28 rounded bg-neutral-200 dark:bg-[#23282D]" />
                        <div className="h-4 w-44 rounded bg-neutral-200 dark:bg-[#23282D]" />
                        <div className="h-4 w-36 rounded bg-neutral-200 dark:bg-[#23282D]" />
                      </div>
                      <div className="flex gap-2">
                        <div className="h-11 w-16 rounded-lg bg-neutral-200 dark:bg-[#23282D]" />
                        <div className="h-11 w-16 rounded-lg bg-neutral-200 dark:bg-[#23282D]" />
                        <div className="h-11 w-16 rounded-lg bg-neutral-200 dark:bg-[#23282D]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : groupedByLeague.length === 0 && !feedError ? (
                <div className="rounded-xl border border-neutral-200 dark:border-[#23282D] bg-white dark:bg-[#14171A] p-10 text-center text-sm text-neutral-500">
                  No matches match your current filter.
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedByLeague.map((group) => {
                    const isCollapsed = Boolean(collapsedLeagues[group.league]);
                    const supportsTable =
                      group.sport !== 'mma' &&
                      group.sport !== 'tennis' &&
                      group.sport !== 'cricket';
                    return (
                      <div
                        key={group.league}
                        className="rounded-xl overflow-hidden border border-neutral-200 dark:border-[#23282D] bg-white dark:bg-[#14171A]"
                      >
                        <div className="w-full px-4 py-2 sm:px-5 bg-neutral-100/80 dark:bg-[#101316] border-b border-neutral-200 dark:border-[#23282D] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedLeagues((prev) => ({
                                ...prev,
                                [group.league]: !prev[group.league],
                              }))
                            }
                            className="flex-1 min-w-0 text-left text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-2 cursor-pointer py-0.5"
                          >
                            <span className="truncate">{group.league}</span>
                            <span aria-hidden="true" className="text-neutral-400">·</span>
                            <span className="text-neutral-500 dark:text-neutral-400 font-normal truncate">
                              {group.country}
                            </span>
                            <span className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">
                              ({group.items.length})
                            </span>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            {supportsTable && (
                              <button
                                type="button"
                                onClick={() => setLeagueTableSlug(group.leagueSlug)}
                                className="min-h-[28px] px-2.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-600 hover:text-white text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                              >
                                <Trophy className="w-3 h-3" />
                                Table
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedLeagues((prev) => ({
                                  ...prev,
                                  [group.league]: !prev[group.league],
                                }))
                              }
                              aria-label={isCollapsed ? `Expand ${group.league}` : `Collapse ${group.league}`}
                              className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                            >
                              {isCollapsed ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronUp className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {!isCollapsed &&
                          group.items.map((match, idx) => (
                            <MatchCard
                              key={match.id}
                              match={match}
                              betslip={betslip}
                              isActiveTheater={liveModalMatchId === match.id}
                              isAlerted={Boolean(alertedMatchIds[match.id])}
                              onToggleAlert={handleToggleAlert}
                              onToggleSelection={handleToggleSelection}
                              onWatchMatch={(id) => setLiveModalMatchId(id)}
                              onOpenStats={(m) => setStatsMatch(m)}
                              index={idx}
                            />
                          ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sticky Bet Slip */}
            <aside className="hidden lg:block sticky top-[76px]">
              <BetSlip
                items={betslip}
                closedMatchIds={closedMatchIds}
                walletMode={walletMode}
                isSignedIn={Boolean(authUser && account)}
                accountFrozen={Boolean(account?.frozen)}
                bettingEnabled={publicConfig.bettingEnabled}
                maxBonusCap={publicConfig.maxWinBonusPercent}
                balance={activeBalance}
                stake={stake}
                onStakeChange={setStake}
                onRemoveItem={(id) => setBetslip((prev) => prev.filter((x) => x.matchId !== id))}
                onClearAll={() => setBetslip([])}
                onPlaceBet={handlePlaceBet}
                onOpenAuth={() => setAuthModalOpen(true)}
                onOpenDeposit={() => setTxModal({ open: true, mode: 'deposit' })}
                onViewMyBets={() => setActiveTab('mybets')}
              />
            </aside>
          </div>
        ) : activeTab === 'news' ? (
          <NewsView />
        ) : activeTab === 'casino' ? (
          <CasinoView />
        ) : activeTab === 'mybets' && account ? (
          <MyBetsView
            bets={bets}
            onSettleBet={handleSettleBet}
            onCashOut={handleCashOut}
            onGoToSports={() => setActiveTab('sports')}
          />
        ) : activeTab === 'wallet' && account ? (
          <WalletView
            account={account}
            walletMode={walletMode}
            onWalletModeChange={setWalletMode}
            transactions={transactions}
            savedMethods={savedMethods}
            onOpenDeposit={() => setTxModal({ open: true, mode: 'deposit' })}
            onOpenWithdraw={() => setTxModal({ open: true, mode: 'withdraw' })}
            onDeleteMethod={handleDeletePaymentMethod}
          />
        ) : null}
      </main>

      {/* Clean Footer — Zero source branding, zero owner payout or admin info */}
      <footer className="border-t border-neutral-200 dark:border-[#1E2328] bg-white dark:bg-[#0F1215] mb-16 lg:mb-0">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display font-bold text-neutral-900 dark:text-white">
              Betjer
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              Made by {APP_BRAND_CREATOR}
            </span>
            <span aria-hidden="true">·</span>
            <span>All sports · PC &amp; mobile</span>
          </div>
          <div className="text-[11px] leading-relaxed">
            18+ · Switch freely between Demo Wallet and Real Money mode.
          </div>
        </div>
      </footer>

      {/* Floating Mobile Bet Slip Button (keeps 6-item bottom nav crisp) */}
      {(activeTab === 'sports' || activeTab === 'live') && (
        <button
          type="button"
          onClick={() => setMobileSlipOpen(true)}
          aria-label="Open bet slip"
          className={`lg:hidden fixed bottom-[74px] right-4 z-40 min-h-[42px] px-4 rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-[0.96] text-white shadow-xl shadow-emerald-950/35 border border-emerald-400/50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
            slipBump ? 'animate-slip-bump' : ''
          }`}
        >
          <Ticket className="w-4 h-4" />
          <span className="tabular-nums">Slip ({betslip.length})</span>
        </button>
      )}

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#0F1215]/95 backdrop-blur-md border-t border-neutral-200 dark:border-[#20252A] grid grid-cols-6 items-center"
      >
        <button
          type="button"
          onClick={() => handleNavClick('sports')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'sports' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Sports</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('live')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'live' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>Live</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('news')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'news' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
          }`}
        >
          <Newspaper className="w-4 h-4" />
          <span>News</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('casino')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'casino' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
          }`}
        >
          <Gamepad2 className="w-4 h-4" />
          <span>Casino</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('mybets')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'mybets' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
          }`}
        >
          <ReceiptText className="w-4 h-4" />
          <span>Bets</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('wallet')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'wallet' ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Wallet</span>
        </button>
      </nav>

      {/* Mobile Bet Slip Sheet */}
      {mobileSlipOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-h-[85vh] flex flex-col animate-sheet-up rounded-t-2xl overflow-hidden">
            <BetSlip
              items={betslip}
              closedMatchIds={closedMatchIds}
              walletMode={walletMode}
              isSignedIn={Boolean(authUser && account)}
              accountFrozen={Boolean(account?.frozen)}
              bettingEnabled={publicConfig.bettingEnabled}
              maxBonusCap={publicConfig.maxWinBonusPercent}
              balance={activeBalance}
              stake={stake}
              onStakeChange={setStake}
              onRemoveItem={(id) => setBetslip((prev) => prev.filter((x) => x.matchId !== id))}
              onClearAll={() => setBetslip([])}
              onPlaceBet={handlePlaceBet}
              onOpenAuth={() => {
                setMobileSlipOpen(false);
                setAuthModalOpen(true);
              }}
              onOpenDeposit={() => {
                setMobileSlipOpen(false);
                setTxModal({ open: true, mode: 'deposit' });
              }}
              onViewMyBets={() => setActiveTab('mybets')}
              onCloseMobile={() => setMobileSlipOpen(false)}
            />
          </div>
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        loading={authLoading}
        error={authError}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
      />

      <TransactionModal
        isOpen={txModal.open}
        initialMode={txModal.mode}
        walletMode={walletMode}
        onWalletModeChange={setWalletMode}
        demoBalance={account?.balance ?? 0}
        realBalance={account?.realBalance ?? 0}
        userId={authUser?.uid}
        enabledMethods={publicConfig.enabledMethods}
        savedMethods={savedMethods}
        paymentsEnabled={publicConfig.paymentsEnabled}
        accountFrozen={Boolean(account?.frozen)}
        onClose={() => setTxModal((prev) => ({ ...prev, open: false }))}
        onComplete={handleCompleteTransaction}
      />

      <MatchStatsModal
        match={statsMatch}
        onClose={() => setStatsMatch(null)}
        onOpenLeagueTable={(slug) => {
          setStatsMatch(null);
          setLeagueTableSlug(slug);
        }}
      />

      <LeagueTableModal
        isOpen={Boolean(leagueTableSlug)}
        leagueSlug={leagueTableSlug || defaultTableSlug}
        leagues={availableLeagues}
        onChangeLeague={(slug) => setLeagueTableSlug(slug)}
        onClose={() => setLeagueTableSlug(null)}
      />

      {/* On-demand Live Match Scoreboard Modal (opened from Watch Live / Scores / Details) */}
      {activeLiveModalMatch && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Live match scoreboard"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLiveModalMatchId(null);
          }}
        >
          <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl relative shadow-2xl animate-fade-slide-up">
            <button
              type="button"
              onClick={() => setLiveModalMatchId(null)}
              aria-label="Close live scoreboard"
              className="absolute top-3 right-3 z-20 w-8 h-8 rounded-lg bg-black/70 hover:bg-black text-white border border-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <MatchdayTheater
              activeMatch={activeLiveModalMatch}
              channelMatches={liveMatches.length > 0 ? liveMatches : matches}
              betslip={betslip}
              onSelectChannel={(id) => setLiveModalMatchId(id)}
              onToggleSelection={handleToggleSelection}
              onOpenStats={(m) => {
                setLiveModalMatchId(null);
                setStatsMatch(m);
              }}
              onOpenLeagueTable={(slug) => {
                setLiveModalMatchId(null);
                setLeagueTableSlug(slug);
              }}
            />
          </div>
        </div>
      )}

      <OfflineOverlay
        visible={!isOnline}
        retrying={retryingConnection}
        onRetry={handleRetryConnection}
      />

      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-xl animate-fade-slide-up whitespace-nowrap flex items-center gap-2 ${
            toast.tone === 'emerald'
              ? 'bg-neutral-900 dark:bg-[#141A16] text-emerald-300 border-emerald-500/40'
              : toast.tone === 'rose'
                ? 'bg-neutral-900 dark:bg-[#1B1415] text-rose-300 border-rose-500/40'
                : 'bg-neutral-900 dark:bg-[#1B1813] text-amber-300 border-amber-500/40'
          }`}
        >
          <Wallet className="w-3.5 h-3.5 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
