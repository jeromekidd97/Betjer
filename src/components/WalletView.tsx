import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CreditCard, Search, Trash2 } from 'lucide-react';
import { SavedPaymentMethod, TransactionType, UserAccount, WalletMode, WalletTransaction } from '../types/betting';
import { formatRelativeTime, formatUgx, PAYMENT_METHOD_META } from '../utils/ugx';

interface WalletViewProps {
  account: UserAccount;
  walletMode: WalletMode;
  onWalletModeChange: (mode: WalletMode) => void;
  transactions: WalletTransaction[];
  savedMethods: SavedPaymentMethod[];
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onDeleteMethod: (methodId: string) => Promise<void>;
}

const TX_LABELS: Record<TransactionType, string> = {
  deposit: 'Deposit',
  withdraw: 'Withdrawal',
  bet_stake: 'Bet Placed',
  bet_win: 'Bet Won',
  cash_out: 'Cash Out',
  admin_adjust: 'Account Adjustment',
  bet_void: 'Bet Refund',
};

export function WalletView({
  account,
  walletMode,
  onWalletModeChange,
  transactions,
  savedMethods,
  onOpenDeposit,
  onOpenWithdraw,
  onDeleteMethod,
}: WalletViewProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [modeFilter, setModeFilter] = useState<'all' | WalletMode>('all');

  const filtered = transactions.filter((tx) => {
    const txMode: WalletMode = tx.mode === 'real' ? 'real' : 'demo';
    const matchesMode = modeFilter === 'all' || txMode === modeFilter;
    const matchesType = typeFilter === 'all' || tx.type === typeFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      tx.reference.toLowerCase().includes(q) ||
      tx.description.toLowerCase().includes(q) ||
      (tx.methodLabel && tx.methodLabel.toLowerCase().includes(q));
    return matchesMode && matchesType && matchesQuery;
  });

  const isCredit = (type: TransactionType) =>
    type === 'deposit' || type === 'bet_win' || type === 'cash_out' || type === 'bet_void';

  return (
    <div className="space-y-6 animate-fade-slide-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-neutral-900 dark:text-white tracking-tight">
            Wallet &amp; Cards
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Fund and withdraw with Credit/Debit Cards, Google Pay, PayPal, or Bank Credit.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDeposit}
            className="min-h-[42px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowDownLeft className="w-4 h-4" />
            Deposit
          </button>
          <button
            type="button"
            onClick={onOpenWithdraw}
            className="min-h-[42px] px-4 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowUpRight className="w-4 h-4" />
            Withdraw
          </button>
        </div>
      </div>

      {/* Dual Wallet Balance Cards: Demo & Real Money */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onWalletModeChange('demo')}
          className={`text-left rounded-xl bg-white dark:bg-[#14171A] border p-5 transition-colors cursor-pointer ${
            walletMode === 'demo'
              ? 'border-emerald-500 ring-1 ring-emerald-500/40'
              : 'border-neutral-200 dark:border-[#23282D] hover:border-neutral-400'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-neutral-500 dark:text-neutral-400">
            <span>Demo Balance</span>
            {walletMode === 'demo' && (
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">ACTIVE</span>
            )}
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1.5 tabular-nums">
            {formatUgx(account.balance)}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Instant play funds
          </div>
        </button>

        <button
          type="button"
          onClick={() => onWalletModeChange('real')}
          className={`text-left rounded-xl bg-white dark:bg-[#14171A] border p-5 transition-colors cursor-pointer ${
            walletMode === 'real'
              ? 'border-amber-500 ring-1 ring-amber-500/40'
              : 'border-neutral-200 dark:border-[#23282D] hover:border-neutral-400'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-neutral-500 dark:text-neutral-400">
            <span>Real Money Balance</span>
            {walletMode === 'real' && (
              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">ACTIVE</span>
            )}
          </div>
          <div className="font-mono text-2xl font-bold text-neutral-900 dark:text-white mt-1.5 tabular-nums">
            {formatUgx(account.realBalance ?? 0)}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            {account.frozen ? 'Account suspended' : 'Verified payment gateway'}
          </div>
        </button>

        <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-5">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Total Deposited</div>
          <div className="font-mono text-2xl font-bold text-neutral-900 dark:text-white mt-1.5 tabular-nums">
            {formatUgx(walletMode === 'real' ? (account.realDeposited ?? 0) : account.totalDeposited)}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            {walletMode === 'real' ? 'Real wallet' : 'Demo wallet'}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-5">
          <div className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Total Withdrawn</div>
          <div className="font-mono text-2xl font-bold text-neutral-900 dark:text-white mt-1.5 tabular-nums">
            {formatUgx(walletMode === 'real' ? (account.realWithdrawn ?? 0) : account.totalWithdrawn)}
          </div>
          <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            {walletMode === 'real' ? 'Real wallet' : 'Demo wallet'}
          </div>
        </div>
      </div>

      {/* Saved Payment Methods (masked only) */}
      {savedMethods.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] p-5 space-y-3">
          <h2 className="font-display font-bold text-sm text-neutral-900 dark:text-white">
            Saved Payment Methods (Masked)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {savedMethods.map((sm) => (
              <div
                key={sm.id}
                className="px-3.5 py-2.5 rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-neutral-50 dark:bg-[#1B2025] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CreditCard className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-neutral-900 dark:text-white truncate">
                      {sm.label}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                      {PAYMENT_METHOD_META[sm.type]?.name || sm.type}
                      {sm.expiry ? ` · Exp ${sm.expiry}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMethod(sm.id)}
                  aria-label={`Remove ${sm.label}`}
                  className="text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reference, card, or description..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-lg bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as 'all' | WalletMode)}
          aria-label="Filter wallet mode"
          className="min-h-[42px] px-3.5 rounded-lg bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] text-sm font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
        >
          <option value="all">All Wallets</option>
          <option value="demo">Demo Only</option>
          <option value="real">Real Money Only</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
          aria-label="Filter transactions"
          className="min-h-[42px] px-3.5 rounded-lg bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] text-sm font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
        >
          <option value="all">All Types</option>
          <option value="deposit">Deposits</option>
          <option value="withdraw">Withdrawals</option>
          <option value="bet_stake">Bets Placed</option>
          <option value="bet_win">Bet Wins</option>
          <option value="cash_out">Cash Outs</option>
          <option value="bet_void">Refunds</option>
          <option value="admin_adjust">Adjustments</option>
        </select>
      </div>

      {/* Ledger Table */}
      <div className="rounded-xl bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
            No transactions found yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-[#23282D] text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Reference</th>
                  <th className="py-3 px-4 hidden md:table-cell">Time</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-[#1F2429] text-sm">
                {filtered.map((tx) => {
                  const credit = isCredit(tx.type);
                  return (
                    <tr key={tx.id} className="hover:bg-neutral-50 dark:hover:bg-[#191D21]">
                      <td className="py-3 px-4 whitespace-nowrap font-semibold text-neutral-900 dark:text-neutral-100">
                        <div>{TX_LABELS[tx.type]}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">
                          {tx.mode === 'real' ? 'Real' : 'Demo'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-neutral-800 dark:text-neutral-200 text-xs sm:text-sm">
                          {tx.description}
                        </div>
                        {tx.methodLabel && (
                          <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {tx.methodLabel}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 hidden sm:table-cell font-mono text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                        {tx.reference}
                      </td>
                      <td className="py-3 px-4 hidden md:table-cell font-mono text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                        {formatRelativeTime(tx.timestamp)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap tabular-nums ${
                          credit || tx.type === 'admin_adjust'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {credit ? '+' : tx.type === 'admin_adjust' ? '' : '-'}
                        {formatUgx(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right hidden sm:table-cell font-mono text-xs text-neutral-600 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                        {formatUgx(tx.balanceAfter)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
