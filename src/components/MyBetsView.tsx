import { useState } from 'react';
import { Ban, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import { BetStatus, BetTicket, WalletMode } from '../types/betting';
import { formatOdds, formatRelativeTime, formatUgx } from '../utils/ugx';

interface MyBetsViewProps {
  bets: BetTicket[];
  onSettleBet: (bet: BetTicket, outcome: 'won' | 'lost') => Promise<void>;
  onCashOut: (bet: BetTicket) => Promise<void>;
  onGoToSports: () => void;
}

const FILTERS: { id: 'all' | BetStatus; label: string }[] = [
  { id: 'all', label: 'All Bets' },
  { id: 'open', label: 'Open' },
  { id: 'won', label: 'Won' },
  { id: 'lost', label: 'Lost' },
  { id: 'cashed_out', label: 'Cashed Out' },
  { id: 'voided', label: 'Voided' },
];

export function MyBetsView({ bets, onSettleBet, onCashOut, onGoToSports }: MyBetsViewProps) {
  const [filter, setFilter] = useState<'all' | BetStatus>('all');
  const [modeFilter, setModeFilter] = useState<'all' | WalletMode>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = bets.filter((b) => {
    const betMode: WalletMode = b.mode === 'real' ? 'real' : 'demo';
    return (
      (modeFilter === 'all' || betMode === modeFilter) &&
      (filter === 'all' ? true : b.status === filter)
    );
  });

  const renderStatus = (status: BetStatus) => {
    switch (status) {
      case 'won':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Won
          </span>
        );
      case 'lost':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
            <XCircle className="w-3.5 h-3.5" />
            Lost
          </span>
        );
      case 'cashed_out':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <RefreshCw className="w-3.5 h-3.5" />
            Cashed Out
          </span>
        );
      case 'voided':
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500">
            <Ban className="w-3.5 h-3.5" />
            Voided
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 dark:text-sky-400">
            <Clock className="w-3.5 h-3.5" />
            Open
          </span>
        );
    }
  };

  return (
    <div className="space-y-5 animate-fade-slide-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-neutral-900 dark:text-white tracking-tight">
            My Bets
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Full Demo &amp; Real Money ticket history saved to your account.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-200/70 dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] self-start sm:self-auto">
          {(['all', 'demo', 'real'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`min-h-[32px] px-3 rounded-md text-xs font-semibold capitalize cursor-pointer ${
                modeFilter === m
                  ? 'bg-white dark:bg-[#23282E] text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {m === 'all' ? 'All' : m}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/70 dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-x-auto">
        {FILTERS.map((f) => {
          const count = f.id === 'all' ? bets.length : bets.filter((b) => b.status === f.id).length;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                filter === f.id
                  ? 'bg-white dark:bg-[#23282E] text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <span>{f.label}</span>
              <span className="font-mono text-[11px] opacity-70 tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-10 text-center space-y-3">
          <div className="font-display font-bold text-base text-neutral-900 dark:text-white">
            No {filter === 'all' ? '' : filter.replace('_', ' ')} tickets yet
          </div>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-sm mx-auto">
            Browse world football fixtures to place your first ticket.
          </p>
          <button
            type="button"
            onClick={onGoToSports}
            className="min-h-[42px] px-5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Browse Matches
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((bet, idx) => {
            const cashOutValue = Math.round(bet.stake * 0.85);
            const busy = busyId === bet.id;
            return (
              <div
                key={bet.id}
                style={{ animationDelay: `${Math.min(idx * 35, 220)}ms` }}
                className="animate-fade-slide-up rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-hidden"
              >
                <div className="px-4 py-3 sm:px-5 border-b border-neutral-100 dark:border-[#20252A] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="font-mono font-bold text-neutral-900 dark:text-neutral-100">
                      {bet.ticketCode}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        bet.mode === 'real'
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'bg-neutral-200 dark:bg-[#23282D] text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {bet.mode === 'real' ? 'Real' : 'Demo'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatRelativeTime(bet.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {bet.selections.length} {bet.selections.length === 1 ? 'Single' : 'Legs'}
                    </span>
                  </div>
                  {renderStatus(bet.status)}
                </div>

                <div className="divide-y divide-neutral-100 dark:divide-[#1D2227]">
                  {bet.selections.map((sel) => (
                    <div
                      key={`${bet.id}-${sel.matchId}-${sel.selectionId}`}
                      className="px-4 py-2.5 sm:px-5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {sel.homeTeam} vs {sel.awayTeam}
                        </div>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400">
                          {sel.marketName}:{' '}
                          <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                            {sel.selectionLabel}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                        {formatOdds(sel.odds)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="px-4 py-3 sm:px-5 bg-neutral-50 dark:bg-[#101316] border-t border-neutral-200 dark:border-[#23282D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                    <div>
                      <span className="text-neutral-500 dark:text-neutral-400">Stake: </span>
                      <span className="font-mono font-semibold text-neutral-900 dark:text-white tabular-nums">
                        {formatUgx(bet.stake)}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500 dark:text-neutral-400">Odds: </span>
                      <span className="font-mono font-semibold text-neutral-900 dark:text-white tabular-nums">
                        {formatOdds(bet.totalOdds)}
                      </span>
                    </div>
                    <div>
                      <span className="text-neutral-500 dark:text-neutral-400">
                        {bet.status === 'won'
                          ? 'Paid out: '
                          : bet.status === 'cashed_out'
                            ? 'Cashed out: '
                            : bet.status === 'voided'
                              ? 'Refunded: '
                              : 'Potential win: '}
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatUgx(bet.payout ?? bet.potentialWin)}
                      </span>
                    </div>
                  </div>

                  {bet.status === 'open' && bet.mode === 'real' && (
                    <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                      Awaiting official settlement
                    </span>
                  )}
                  {bet.status === 'open' && bet.mode !== 'real' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusyId(bet.id);
                          await onCashOut(bet);
                          setBusyId(null);
                        }}
                        className="min-h-[34px] px-3 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer tabular-nums"
                      >
                        Cash Out · {formatUgx(cashOutValue, false)}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusyId(bet.id);
                          await onSettleBet(bet, 'won');
                          setBusyId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        Simulate Win
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusyId(bet.id);
                          await onSettleBet(bet, 'lost');
                          setBusyId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        Simulate Loss
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
