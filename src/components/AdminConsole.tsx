import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  Users,
  Vault,
  X,
} from 'lucide-react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isVerifiedOwnerEmail,
  OperationType,
} from '../firebase';
import {
  AdminAuditLog,
  BetTicket,
  HouseSettlement,
  PaymentMethodType,
  PrivateOwnerConfig,
  PublicPlatformConfig,
  ThemeMode,
  UserAccount,
  WalletTransaction,
} from '../types/betting';
import {
  formatMaskDestination,
  formatOdds,
  formatRelativeTime,
  formatUgx,
  generateId,
  PAYMENT_METHOD_META,
} from '../utils/ugx';

interface AdminConsoleProps {
  authUser: User | null;
  authReady: boolean;
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
}

type AdminTab = 'overview' | 'accounts' | 'vault' | 'open_bets' | 'controls' | 'audit';

const DEFAULT_PUBLIC_CONFIG: PublicPlatformConfig = {
  bettingEnabled: true,
  paymentsEnabled: true,
  maxWinBonusPercent: 100,
  enabledMethods: ['card', 'google_pay', 'paypal', 'apple_pay', 'bank_credit'],
  updatedAt: new Date().toISOString(),
};

const DEFAULT_PRIVATE_CONFIG: PrivateOwnerConfig = {
  payoutType: 'bank_merchant',
  payoutDestination: 'Not configured yet',
  payoutHolderName: 'Jerome Kidd',
  updatedAt: new Date().toISOString(),
};

function exportCsv(filename: string, rows: Array<Record<string, string | number>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map((r) =>
      headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminConsole({ authUser, authReady, theme, onSetTheme }: AdminConsoleProps) {
  const isOwner = isVerifiedOwnerEmail(authUser);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live Owner Datasets
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [settlements, setSettlements] = useState<HouseSettlement[]>([]);
  const [openBets, setOpenBets] = useState<BetTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [privateConfig, setPrivateConfig] = useState<PrivateOwnerConfig>(DEFAULT_PRIVATE_CONFIG);
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig>(DEFAULT_PUBLIC_CONFIG);

  // Vault UI state
  const [revealDest, setRevealDest] = useState(false);
  const [vaultDraft, setVaultDraft] = useState<PrivateOwnerConfig>(DEFAULT_PRIVATE_CONFIG);

  // Accounts Inspector Drawer
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserAccount | null>(null);
  const [selectedUserBets, setSelectedUserBets] = useState<BetTicket[]>([]);
  const [selectedUserTx, setSelectedUserTx] = useState<WalletTransaction[]>([]);
  const [adjustAmount, setAdjustAmount] = useState<number>(10000);
  const [adjustWalletMode, setAdjustWalletMode] = useState<'demo' | 'real'>('real');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 3200);
  };

  // Subscribe to owner-only collections ONLY when verified owner is signed in
  useEffect(() => {
    if (!authReady || !isOwner) return;

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(150)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as UserAccount)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubSettlements = onSnapshot(
      query(collection(db, 'house_settlements'), limit(150)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as HouseSettlement)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setSettlements(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'house_settlements')
    );

    const unsubOpenBets = onSnapshot(
      query(collectionGroup(db, 'bets'), where('status', '==', 'open'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BetTicket)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setOpenBets(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'collectionGroup:bets')
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'admin_audit_logs'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as AdminAuditLog)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setAuditLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_audit_logs')
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'private_config', 'settlement'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PrivateOwnerConfig;
          setPrivateConfig(data);
          setVaultDraft(data);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'private_config/settlement')
    );

    const unsubPublic = onSnapshot(
      doc(db, 'public_config', 'platform'),
      (snap) => {
        if (snap.exists()) {
          setPublicConfig(snap.data() as PublicPlatformConfig);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'public_config/platform')
    );

    return () => {
      unsubUsers();
      unsubSettlements();
      unsubOpenBets();
      unsubLogs();
      unsubPrivate();
      unsubPublic();
    };
  }, [authReady, isOwner]);

  // Load full history when owner selects a player account
  useEffect(() => {
    if (!selectedUser || !isOwner) return;
    let active = true;
    (async () => {
      try {
        const [betsSnap, txSnap] = await Promise.all([
          getDocs(query(collection(db, 'users', selectedUser.uid, 'bets'), limit(100))),
          getDocs(query(collection(db, 'users', selectedUser.uid, 'transactions'), limit(100))),
        ]);
        if (!active) return;
        setSelectedUserBets(
          betsSnap.docs
            .map((d) => d.data() as BetTicket)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
        setSelectedUserTx(
          txSnap.docs
            .map((d) => d.data() as WalletTransaction)
            .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `users/${selectedUser.uid}`);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedUser, isOwner]);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const writeAudit = async (
    action: string,
    targetId: string,
    targetLabel: string,
    reason: string,
    amountDelta?: number
  ) => {
    if (!authUser?.email) return;
    const id = generateId('AUD');
    const log: AdminAuditLog = {
      id,
      actorEmail: authUser.email,
      action,
      targetId,
      targetLabel,
      reason: reason.slice(0, 300),
      ...(amountDelta !== undefined ? { amountDelta } : {}),
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'admin_audit_logs', id), log);
  };

  const handleToggleFreeze = async (target: UserAccount) => {
    const nextFrozen = !target.frozen;
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'users', target.uid), { frozen: nextFrozen, updatedAt: now });
      await writeAudit(
        nextFrozen ? 'freeze_account' : 'unfreeze_account',
        target.uid,
        target.email,
        nextFrozen ? 'Account suspended by owner' : 'Account reinstated by owner'
      );
      setSelectedUser((curr) => (curr?.uid === target.uid ? { ...curr, frozen: nextFrozen } : curr));
      notify(`${target.displayName} ${nextFrozen ? 'suspended' : 'reactivated'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
    }
  };

  const handleAdjustBalance = async (direction: 'credit' | 'debit') => {
    if (!selectedUser) return;
    if (adjustAmount <= 0 || adjustReason.trim().length < 3) {
      notify('Enter an amount and a short audit reason.');
      return;
    }
    setAdjustBusy(true);
    try {
      const isReal = adjustWalletMode === 'real';
      const currentBal = isReal ? (selectedUser.realBalance ?? 0) : selectedUser.balance;
      const delta = direction === 'credit' ? adjustAmount : -adjustAmount;
      const nextBalance = Math.max(0, currentBal + delta);
      const now = new Date().toISOString();
      const txId = generateId('TX');
      const batch = writeBatch(db);
      batch.update(
        doc(db, 'users', selectedUser.uid),
        isReal
          ? {
              realBalance: nextBalance,
              ...(direction === 'credit'
                ? { realDeposited: (selectedUser.realDeposited ?? 0) + adjustAmount }
                : { realWithdrawn: (selectedUser.realWithdrawn ?? 0) + adjustAmount }),
              updatedAt: now,
            }
          : {
              balance: nextBalance,
              updatedAt: now,
            }
      );
      const tx: WalletTransaction = {
        id: txId,
        userId: selectedUser.uid,
        reference: generateId(isReal ? 'BJU-RADJ' : 'BJU-ADJ'),
        mode: adjustWalletMode,
        type: 'admin_adjust',
        methodLabel: 'Owner Console',
        amount: Math.abs(delta),
        fee: 0,
        balanceAfter: nextBalance,
        description: `${isReal ? '[REAL]' : '[DEMO]'} ${direction === 'credit' ? 'Credit' : 'Debit'}: ${adjustReason.trim().slice(0, 160)}`,
        timestamp: now,
        status: 'completed',
      };
      batch.set(doc(db, 'users', selectedUser.uid, 'transactions', txId), tx);
      await batch.commit();
      await writeAudit(
        `${adjustWalletMode}_balance_${direction}`,
        selectedUser.uid,
        selectedUser.email,
        adjustReason.trim(),
        delta
      );
      setSelectedUser(
        isReal
          ? { ...selectedUser, realBalance: nextBalance }
          : { ...selectedUser, balance: nextBalance }
      );
      setSelectedUserTx((prev) => [tx, ...prev]);
      setAdjustReason('');
      notify(
        `${direction === 'credit' ? 'Credited' : 'Debited'} ${formatUgx(adjustAmount)} (${isReal ? 'Real' : 'Demo'}).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${selectedUser.uid}`);
    } finally {
      setAdjustBusy(false);
    }
  };

  const handleOverrideBet = async (bet: BetTicket, outcome: 'won' | 'lost' | 'voided') => {
    const targetUser = users.find((u) => u.uid === bet.userId);
    const now = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      const payout = outcome === 'won' ? bet.potentialWin : outcome === 'voided' ? bet.stake : 0;
      batch.update(doc(db, 'users', bet.userId, 'bets', bet.id), {
        status: outcome,
        payout,
        settledAt: now,
      });

      if (targetUser) {
        const isReal = bet.mode === 'real';
        if (outcome === 'won' || outcome === 'voided') {
          const currentBal = isReal ? (targetUser.realBalance ?? 0) : targetUser.balance;
          const nextBal = currentBal + payout;
          batch.update(
            doc(db, 'users', bet.userId),
            isReal
              ? {
                  realBalance: nextBal,
                  realWon: outcome === 'won' ? (targetUser.realWon ?? 0) + payout : targetUser.realWon ?? 0,
                  updatedAt: now,
                }
              : {
                  balance: nextBal,
                  totalWon: outcome === 'won' ? (targetUser.totalWon || 0) + payout : targetUser.totalWon || 0,
                  updatedAt: now,
                }
          );
          const txId = generateId('TX');
          batch.set(doc(db, 'users', bet.userId, 'transactions', txId), {
            id: txId,
            userId: bet.userId,
            reference: bet.ticketCode,
            mode: bet.mode || 'demo',
            type: outcome === 'won' ? 'bet_win' : 'bet_void',
            amount: payout,
            fee: 0,
            balanceAfter: nextBal,
            description:
              outcome === 'won'
                ? `Owner settled WIN for ${bet.ticketCode}`
                : `Owner voided & refunded ${bet.ticketCode}`,
            timestamp: now,
            status: 'completed',
          });
        } else {
          batch.update(
            doc(db, 'users', bet.userId),
            isReal
              ? { realLost: (targetUser.realLost ?? 0) + bet.stake, updatedAt: now }
              : { totalLost: (targetUser.totalLost || 0) + bet.stake, updatedAt: now }
          );
          const setId = generateId('SET');
          batch.set(doc(db, 'house_settlements', setId), {
            id: setId,
            userId: bet.userId,
            userDisplayName: targetUser.displayName,
            userEmail: targetUser.email,
            ticketCode: bet.ticketCode,
            mode: bet.mode || 'demo',
            amount: bet.stake,
            selectionSummary: bet.selectionSummary,
            status: 'queued',
            createdAt: now,
          });
        }
      }
      await batch.commit();
      await writeAudit(
        `bet_override_${outcome}`,
        bet.id,
        bet.ticketCode,
        `Owner settled ticket ${bet.ticketCode} as ${outcome}`,
        outcome === 'lost' ? bet.stake : -payout
      );
      notify(`Ticket ${bet.ticketCode} marked ${outcome}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${bet.userId}/bets/${bet.id}`);
    }
  };

  const handleMarkSettlementPaid = async (s: HouseSettlement) => {
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'house_settlements', s.id), {
        status: 'settled_demo',
        settledAt: now,
      });
      await writeAudit(
        'settlement_marked_paid',
        s.id,
        s.ticketCode,
        `Marked demo settlement ${s.ticketCode} paid`,
        s.amount
      );
      notify(`Settlement ${s.ticketCode} marked settled.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `house_settlements/${s.id}`);
    }
  };

  const handleSavePrivateVault = async () => {
    if (!vaultDraft.payoutDestination.trim() || !vaultDraft.payoutHolderName.trim()) {
      notify('Enter payout holder name and destination.');
      return;
    }
    const now = new Date().toISOString();
    const next: PrivateOwnerConfig = {
      ...vaultDraft,
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, 'private_config', 'settlement'), next);
      await writeAudit(
        'update_payout_vault',
        'settlement',
        next.payoutType,
        'Updated private owner payout destination'
      );
      notify('Private payout destination saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'private_config/settlement');
    }
  };

  const handleSavePublicControls = async (patch: Partial<PublicPlatformConfig>, reason: string) => {
    const next: PublicPlatformConfig = {
      ...publicConfig,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'public_config', 'platform'), next);
      await writeAudit('update_platform_controls', 'platform', 'Betjer', reason);
      setPublicConfig(next);
      notify('Platform controls updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'public_config/platform');
    }
  };

  const kpis = useMemo(() => {
    const totalDeposits = users.reduce((s, u) => s + (u.totalDeposited || 0), 0);
    const totalRealWallets = users.reduce((s, u) => s + (u.realBalance || 0), 0);
    const totalWallets = users.reduce((s, u) => s + (u.balance || 0), 0);
    const totalRouted = settlements.reduce((s, x) => s + x.amount, 0);
    const openLiability = openBets.reduce((s, b) => s + b.stake, 0);
    return { totalDeposits, totalRealWallets, totalWallets, totalRouted, openLiability };
  }, [users, settlements, openBets]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  // ─── Unauthorized Gate ──────────────────────────────────────────────
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7F9] dark:bg-[#0B0D0F] text-neutral-500 text-sm">
        Checking access...
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7F9] dark:bg-[#0B0D0F] p-4">
        <div className="w-full max-w-[400px] rounded-2xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#252A30] p-7 text-center space-y-5 shadow-xl">
          <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-xl text-neutral-900 dark:text-white">
              Owner Sign-In Required
            </h1>
            <p className="text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed">
              This private console is restricted exclusively to the verified owner of Betjer.
            </p>
          </div>
          {authUser && !isOwner && (
            <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              Signed in as {authUser.email} — owner access denied.
            </div>
          )}
          {authError && (
            <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {authError}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={authLoading}
              className="w-full min-h-[46px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {authLoading ? 'Signing in...' : 'Sign In with Owner Google Account'}
            </button>
            {authUser && (
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full min-h-[40px] rounded-lg border border-neutral-200 dark:border-[#2A3036] text-xs font-semibold text-neutral-600 dark:text-neutral-300 cursor-pointer"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const sidebarItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'accounts', label: `Accounts (${users.length})`, icon: Users },
    { id: 'vault', label: 'Settlement Vault', icon: Vault },
    { id: 'open_bets', label: `Open Bets (${openBets.length})`, icon: Shield },
    { id: 'controls', label: 'Controls', icon: Settings },
    { id: 'audit', label: 'Audit Log', icon: ClipboardList },
  ];

  return (
    <div className="min-h-screen flex bg-[#F5F7F9] dark:bg-[#0B0D0F] text-neutral-900 dark:text-neutral-100">
      {/* Sidebar */}
      <aside className="hidden md:flex w-[248px] shrink-0 flex-col bg-white dark:bg-[#101316] border-r border-neutral-200 dark:border-[#1E2328] p-4 gap-6 sticky top-0 h-screen">
        <div>
          <div className="font-display font-extrabold text-xl tracking-tight">
            Bet<span className="text-emerald-600 dark:text-emerald-400">jer</span>
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Owner Monitoring Console
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full min-h-[42px] px-3 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#181C21]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-neutral-200 dark:border-[#1E2328] space-y-2.5">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-neutral-200/70 dark:bg-[#181C21]">
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              className={`flex-1 min-h-[30px] rounded-md text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                theme === 'dark' ? 'bg-[#0B0D0F] text-white' : 'text-neutral-600'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Black
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              className={`flex-1 min-h-[30px] rounded-md text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                theme === 'light' ? 'bg-white text-neutral-900' : 'text-neutral-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> White
            </button>
          </div>

          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate px-1">
            {authUser?.email}
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full min-h-[38px] px-3 rounded-lg border border-neutral-200 dark:border-[#252A30] text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#181C21] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile header */}
        <div className="md:hidden sticky top-0 z-30 bg-white dark:bg-[#101316] border-b border-neutral-200 dark:border-[#1E2328] px-4 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-display font-extrabold text-base">
              Bet<span className="text-emerald-500">jer</span> · Owner
            </span>
            <button
              type="button"
              onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
              className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-[#2A3036] text-xs font-semibold cursor-pointer"
            >
              {theme === 'dark' ? 'White' : 'Black'}
            </button>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-neutral-100 dark:bg-[#181C21] text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <main className="p-4 sm:p-6 lg:p-8 max-w-[1200px] w-full space-y-6">
          {tab === 'overview' && (
            <div className="space-y-6 animate-fade-slide-up">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
                    Money &amp; Platform Overview
                  </h1>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                    Real-time tracked Firestore balances across all player accounts (demo currency).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'bet-jer-ug-accounts.csv',
                      users.map((u) => ({
                        name: u.displayName,
                        email: u.email,
                        balance: u.balance,
                        deposited: u.totalDeposited,
                        withdrawn: u.totalWithdrawn,
                        lost: u.totalLost,
                        frozen: String(u.frozen),
                      }))
                    )
                  }
                  className="min-h-[40px] px-4 rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-white dark:bg-[#14171A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Accounts CSV
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { label: 'Total House Revenue (Losses)', val: formatUgx(kpis.totalRouted), accent: true },
                  { label: 'Total Real Money Wallets', val: formatUgx(kpis.totalRealWallets) },
                  { label: 'Total Demo Wallets', val: formatUgx(kpis.totalWallets) },
                  { label: 'Total Demo Deposits', val: formatUgx(kpis.totalDeposits) },
                  { label: 'Open Stake Liability', val: formatUgx(kpis.openLiability) },
                  { label: 'Registered Accounts', val: String(users.length) },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-5"
                  >
                    <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{k.label}</div>
                    <div
                      className={`font-mono text-2xl font-bold mt-1.5 tabular-nums ${
                        k.accent ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-900 dark:text-white'
                      }`}
                    >
                      {k.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-[#23282D] font-display font-bold text-sm">
                  Latest Routed Losses
                </div>
                {settlements.length === 0 ? (
                  <div className="p-8 text-center text-sm text-neutral-500">
                    No lost bets recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-neutral-200 dark:border-[#23282D] text-[11px] font-semibold text-neutral-500">
                          <th className="py-3 px-4">Ticket</th>
                          <th className="py-3 px-4">Player</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 dark:divide-[#1F2429]">
                        {settlements.slice(0, 6).map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 px-4 font-mono text-xs font-bold">{s.ticketCode}</td>
                            <td className="py-3 px-4 text-xs">{s.userDisplayName || s.userEmail || s.userId}</td>
                            <td className="py-3 px-4 text-xs font-semibold text-amber-600 dark:text-amber-400">
                              {s.status === 'settled_demo' ? 'Settled' : 'Queued'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              +{formatUgx(s.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'accounts' && (
            <div className="space-y-5 animate-fade-slide-up">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
                  All Player Accounts
                </h1>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                  Click any account to inspect complete betting &amp; wallet history, freeze access, or adjust balances.
                </p>
              </div>

              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search player name, email, or UID..."
                  className="w-full min-h-[42px] pl-10 pr-4 rounded-lg bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] text-sm"
                />
              </div>

              <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-[#23282D] text-[11px] font-semibold text-neutral-500">
                        <th className="py-3 px-4">Player</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Balance</th>
                        <th className="py-3 px-4 text-right hidden sm:table-cell">Deposited</th>
                        <th className="py-3 px-4 text-right hidden md:table-cell">Total Lost</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-[#1F2429]">
                      {filteredUsers.map((u) => (
                        <tr key={u.uid} className="hover:bg-neutral-50 dark:hover:bg-[#191D21]">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-neutral-900 dark:text-white">{u.displayName}</div>
                            <div className="text-xs text-neutral-500">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold">
                            {u.frozen ? (
                              <span className="text-rose-600 dark:text-rose-400">Frozen</span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400">Active</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                            {formatUgx(u.balance)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs hidden sm:table-cell tabular-nums">
                            {formatUgx(u.totalDeposited || 0)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs hidden md:table-cell tabular-nums">
                            {formatUgx(u.totalLost || 0)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedUser(u)}
                              className="px-3 py-1.5 rounded-md bg-neutral-100 dark:bg-[#1E2329] text-xs font-semibold hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'vault' && (
            <div className="space-y-6 animate-fade-slide-up">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
                  Private Settlement Vault
                </h1>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                  Hidden strictly from all player accounts. Manage your private payout destination and settle routed losses.
                </p>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-neutral-500">
                    Current Hidden Payout Destination
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevealDest((r) => !r)}
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {revealDest ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {revealDest ? 'Hide' : 'Reveal'}
                  </button>
                </div>

                <div className="font-mono text-xl font-bold text-neutral-900 dark:text-white tabular-nums">
                  {revealDest
                    ? privateConfig.payoutDestination
                    : formatMaskDestination(privateConfig.payoutDestination)}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-200 dark:border-[#23282D]">
                  <select
                    value={vaultDraft.payoutType}
                    onChange={(e) =>
                      setVaultDraft({
                        ...vaultDraft,
                        payoutType: e.target.value as PrivateOwnerConfig['payoutType'],
                      })
                    }
                    className="min-h-[40px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] text-xs font-semibold"
                  >
                    <option value="bank_merchant">Bank / Merchant Account</option>
                    <option value="card_payout">Card Payout</option>
                    <option value="paypal">PayPal Account</option>
                    <option value="mtn_momo">Private MTN MoMo Line</option>
                  </select>
                  <input
                    type="text"
                    value={vaultDraft.payoutHolderName}
                    onChange={(e) => setVaultDraft({ ...vaultDraft, payoutHolderName: e.target.value })}
                    placeholder="Account holder name"
                    className="min-h-[40px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] text-xs"
                  />
                  <input
                    type="text"
                    value={vaultDraft.payoutDestination}
                    onChange={(e) => setVaultDraft({ ...vaultDraft, payoutDestination: e.target.value })}
                    placeholder="Destination account / email / line"
                    className="min-h-[40px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSavePrivateVault}
                  className="min-h-[40px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Save Private Destination
                </button>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-[#23282D] flex items-center justify-between">
                  <span className="font-display font-bold text-sm">Routed Loss Queue</span>
                  <button
                    type="button"
                    onClick={() =>
                      exportCsv(
                        'bet-jer-ug-settlements.csv',
                        settlements.map((s) => ({
                          ticket: s.ticketCode,
                          player: s.userEmail || s.userId,
                          amount: s.amount,
                          status: s.status,
                          date: s.createdAt,
                        }))
                      )
                    }
                    className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-[#23282D] text-[11px] font-semibold text-neutral-500">
                        <th className="py-3 px-4">Ticket</th>
                        <th className="py-3 px-4">Player</th>
                        <th className="py-3 px-4 hidden md:table-cell">Date</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-[#1F2429]">
                      {settlements.map((s) => (
                        <tr key={s.id}>
                          <td className="py-3 px-4 font-mono text-xs font-bold">{s.ticketCode}</td>
                          <td className="py-3 px-4 text-xs">{s.userDisplayName || s.userEmail || s.userId}</td>
                          <td className="py-3 px-4 text-xs font-mono hidden md:table-cell">
                            {formatRelativeTime(s.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            +{formatUgx(s.amount)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {s.status === 'settled_demo' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Settled
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleMarkSettlementPaid(s)}
                                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Mark Paid
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'open_bets' && (
            <div className="space-y-5 animate-fade-slide-up">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
                  Open Bets Control Center
                </h1>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                  Override settlement outcomes across all player tickets. Every action logs to the Audit Log.
                </p>
              </div>
              {openBets.length === 0 ? (
                <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-10 text-center text-sm text-neutral-500">
                  No open bets across the platform right now.
                </div>
              ) : (
                <div className="space-y-3">
                  {openBets.map((bet) => (
                    <div
                      key={bet.id}
                      className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs text-neutral-500">
                          <span className="font-mono font-bold text-neutral-900 dark:text-white">
                            {bet.ticketCode}
                          </span>{' '}
                          · {bet.userEmail || bet.userId}
                        </div>
                        <div className="text-xs text-neutral-700 dark:text-neutral-300 truncate">
                          {bet.selectionSummary}
                        </div>
                        <div className="text-xs font-mono tabular-nums">
                          Stake {formatUgx(bet.stake)} · Odds {formatOdds(bet.totalOdds)} · Potential{' '}
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            {formatUgx(bet.potentialWin)}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOverrideBet(bet, 'won')}
                          className="px-3 py-1.5 rounded-md bg-emerald-600/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                        >
                          Settle Won
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOverrideBet(bet, 'lost')}
                          className="px-3 py-1.5 rounded-md bg-rose-600/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                        >
                          Settle Lost
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOverrideBet(bet, 'voided')}
                          className="px-3 py-1.5 rounded-md border border-neutral-300 dark:border-[#2A3036] text-xs font-semibold cursor-pointer"
                        >
                          Void &amp; Refund
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-6 animate-fade-slide-up">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
                  Global Platform Controls
                </h1>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                  Changes apply immediately to all players on Betjer.
                </p>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] divide-y divide-neutral-200 dark:divide-[#23282D]">
                <div className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm">Accept New Bets</div>
                    <div className="text-xs text-neutral-500">Pause to freeze bet slip placement globally.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleSavePublicControls(
                        { bettingEnabled: !publicConfig.bettingEnabled },
                        publicConfig.bettingEnabled ? 'Paused betting' : 'Resumed betting'
                      )
                    }
                    className={`min-h-[38px] px-4 rounded-lg text-xs font-bold cursor-pointer ${
                      publicConfig.bettingEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {publicConfig.bettingEnabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>

                <div className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm">Deposits &amp; Withdrawals</div>
                    <div className="text-xs text-neutral-500">Pause all player wallet top-ups and payouts.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleSavePublicControls(
                        { paymentsEnabled: !publicConfig.paymentsEnabled },
                        publicConfig.paymentsEnabled ? 'Paused payments' : 'Resumed payments'
                      )
                    }
                    className={`min-h-[38px] px-4 rounded-lg text-xs font-bold cursor-pointer ${
                      publicConfig.paymentsEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {publicConfig.paymentsEnabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>

                <div className="p-5 space-y-3">
                  <div className="font-semibold text-sm">Active Payment Methods</div>
                  <div className="flex flex-wrap gap-2">
                    {(['card', 'google_pay', 'paypal', 'apple_pay', 'bank_credit'] as PaymentMethodType[]).map(
                      (m) => {
                        const on = publicConfig.enabledMethods.includes(m);
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              const next = on
                                ? publicConfig.enabledMethods.filter((x) => x !== m)
                                : [...publicConfig.enabledMethods, m];
                              if (next.length === 0) {
                                notify('At least one payment method must stay enabled.');
                                return;
                              }
                              handleSavePublicControls(
                                { enabledMethods: next },
                                `${on ? 'Disabled' : 'Enabled'} ${m}`
                              );
                            }}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                              on
                                ? 'bg-emerald-600/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                : 'border-neutral-300 dark:border-[#2A3036] text-neutral-500'
                            }`}
                          >
                            {on && <Check className="w-3.5 h-3.5" />}
                            {PAYMENT_METHOD_META[m].name}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm">Max Win Bonus Cap (%)</div>
                    <div className="text-xs text-neutral-500">Maximum multi-bet bonus percentage allowed.</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {[50, 100, 200, 500].map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        onClick={() =>
                          handleSavePublicControls(
                            { maxWinBonusPercent: cap },
                            `Set max win bonus to ${cap}%`
                          )
                        }
                        className={`px-3 py-1.5 rounded-md font-mono text-xs font-bold border cursor-pointer ${
                          publicConfig.maxWinBonusPercent === cap
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'border-neutral-200 dark:border-[#2A3036]'
                        }`}
                      >
                        {cap}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-5 animate-fade-slide-up">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
                  Immutable Audit Log
                </h1>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                  Tamper-proof trail of every owner balance adjustment, freeze, override, and config change.
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-[#23282D] text-[11px] font-semibold text-neutral-500">
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4">Action</th>
                        <th className="py-3 px-4">Target</th>
                        <th className="py-3 px-4">Reason</th>
                        <th className="py-3 px-4 text-right">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-[#1F2429]">
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-3 px-4 font-mono whitespace-nowrap tabular-nums">
                            {formatRelativeTime(log.createdAt)}
                          </td>
                          <td className="py-3 px-4 font-semibold whitespace-nowrap">{log.action}</td>
                          <td className="py-3 px-4 font-mono">{log.targetLabel || log.targetId}</td>
                          <td className="py-3 px-4">{log.reason}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {log.amountDelta !== undefined ? formatUgx(log.amountDelta) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Selected Player Account Full History Drawer */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[520px] h-full bg-white dark:bg-[#14171A] border-l border-neutral-200 dark:border-[#23282D] flex flex-col overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-neutral-200 dark:border-[#23282D] pb-4">
              <div>
                <h2 className="font-display font-bold text-xl">{selectedUser.displayName}</h2>
                <div className="text-xs text-neutral-500">{selectedUser.email}</div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-sm font-bold mt-1.5 tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Demo: {formatUgx(selectedUser.balance)}
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">
                    Real: {formatUgx(selectedUser.realBalance ?? 0)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close drawer"
                className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Owner controls for selected account */}
            <div className="space-y-3 rounded-xl bg-neutral-50 dark:bg-[#0F1215] border border-neutral-200 dark:border-[#23282D] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Account Status</span>
                <button
                  type="button"
                  onClick={() => handleToggleFreeze(selectedUser)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                    selectedUser.frozen
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  {selectedUser.frozen ? 'Unfreeze Account' : 'Freeze Account'}
                </button>
              </div>
              <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-[#23282D]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">Adjust Wallet Balance</span>
                  <div className="flex gap-1 p-0.5 rounded-md bg-neutral-200/80 dark:bg-[#1B2025]">
                    {(['real', 'demo'] as const).map((wm) => (
                      <button
                        key={wm}
                        type="button"
                        onClick={() => setAdjustWalletMode(wm)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase cursor-pointer ${
                          adjustWalletMode === wm
                            ? wm === 'real'
                              ? 'bg-amber-500 text-neutral-950'
                              : 'bg-emerald-600 text-white'
                            : 'text-neutral-500'
                        }`}
                      >
                        {wm}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Audit reason..."
                    className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={adjustBusy}
                    onClick={() => handleAdjustBalance('credit')}
                    className="min-h-[36px] rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Credit +{formatUgx(adjustAmount, false)}
                  </button>
                  <button
                    type="button"
                    disabled={adjustBusy}
                    onClick={() => handleAdjustBalance('debit')}
                    className="min-h-[36px] rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Debit -{formatUgx(adjustAmount, false)}
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-display font-bold text-sm">Bet History ({selectedUserBets.length})</h3>
              <div className="space-y-2 max-h-[220px] overflow-y-auto">
                {selectedUserBets.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-lg border border-neutral-200 dark:border-[#23282D] text-xs flex justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-bold">{b.ticketCode} · {b.status}</div>
                      <div className="text-neutral-500 truncate">{b.selectionSummary}</div>
                    </div>
                    <div className="font-mono font-bold shrink-0 tabular-nums">{formatUgx(b.stake)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-display font-bold text-sm">Wallet Transactions ({selectedUserTx.length})</h3>
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto">
                {selectedUserTx.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-[#23282D] text-xs flex justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold">{t.type} · {t.methodLabel || t.reference}</div>
                      <div className="text-neutral-500 truncate">{t.description}</div>
                    </div>
                    <div className="font-mono font-bold shrink-0 tabular-nums">{formatUgx(t.amount)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-neutral-900 dark:bg-emerald-950 text-emerald-300 border border-emerald-500/40 text-xs font-semibold shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
