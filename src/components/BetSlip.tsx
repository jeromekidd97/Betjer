import { useState } from 'react';
import { Check, Lock, Trash2, X } from 'lucide-react';
import { BetslipItem, WalletMode } from '../types/betting';
import {
  calculateBetMath,
  formatOdds,
  formatUgx,
  MIN_STAKE_UGX,
} from '../utils/ugx';
import { TeamLogo } from './TeamLogo';

interface BetSlipProps {
  items: BetslipItem[];
  closedMatchIds?: Set<string>;
  walletMode: WalletMode;
  isSignedIn: boolean;
  accountFrozen: boolean;
  bettingEnabled: boolean;
  maxBonusCap: number;
  balance: number;
  stake: number;
  onStakeChange: (value: number) => void;
  onRemoveItem: (matchId: string) => void;
  onClearAll: () => void;
  onPlaceBet: (stake: number) => Promise<{ ok: boolean; error?: string; ticketCode?: string }>;
  onOpenAuth: () => void;
  onOpenDeposit: () => void;
  onViewMyBets: () => void;
  onCloseMobile?: () => void;
}

const QUICK_STAKES = [1000, 2000, 5000, 10000, 25000];

export function BetSlip({
  items,
  closedMatchIds,
  walletMode,
  isSignedIn,
  accountFrozen,
  bettingEnabled,
  maxBonusCap,
  balance,
  stake,
  onStakeChange,
  onRemoveItem,
  onClearAll,
  onPlaceBet,
  onOpenAuth,
  onOpenDeposit,
  onViewMyBets,
  onCloseMobile,
}: BetSlipProps) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successTicket, setSuccessTicket] = useState<string | null>(null);

  const math = calculateBetMath(
    stake,
    items.map((i) => i.odds),
    maxBonusCap
  );

  const handlePlace = async () => {
    setError(null);
    if (!isSignedIn) {
      onOpenAuth();
      return;
    }
    if (accountFrozen) {
      setError('Your account is currently suspended.');
      return;
    }
    if (!bettingEnabled) {
      setError('Bet placement is temporarily paused.');
      return;
    }
    if (items.length === 0) {
      setError('Select at least one match odd first.');
      return;
    }
    if (closedMatchIds && items.some((i) => closedMatchIds.has(i.matchId))) {
      setError('Remove passed/finished matches before placing your bet.');
      return;
    }
    if (stake < MIN_STAKE_UGX) {
      setError(`Minimum stake is ${formatUgx(MIN_STAKE_UGX)}.`);
      return;
    }
    if (stake > balance) {
      setError('Insufficient balance. Add funds with Card, Google Pay, or PayPal.');
      return;
    }
    setSubmitting(true);
    const result = await onPlaceBet(stake);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error || 'Could not place bet.');
      return;
    }
    setSuccessTicket(result.ticketCode || 'BJU-TICKET');
  };

  const neededForNextBonus = items.length < 3 ? 3 - items.length : null;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200 dark:border-[#23282D] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-display font-bold text-base text-neutral-900 dark:text-white whitespace-nowrap">
            Bet Slip
          </h2>
          <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            ({items.length})
          </span>
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
              walletMode === 'real'
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : 'bg-neutral-200 dark:bg-[#23282D] text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {walletMode === 'real' ? 'Real' : 'Demo'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSuccessTicket(null);
                setError(null);
                onClearAll();
              }}
              className="px-2 py-1 text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close bet slip"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {successTicket ? (
        <div className="p-6 flex flex-col items-center text-center gap-4 animate-scale-pop">
          <div className="w-12 h-12 rounded-full bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" className="animate-check-draw" />
            </svg>
          </div>
          <div className="space-y-1">
            <h3 className="font-display font-bold text-lg text-neutral-900 dark:text-white">
              Bet Placed
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Ticket ID <span className="font-mono font-semibold text-neutral-900 dark:text-neutral-200">{successTicket}</span>
            </p>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-[240px]">
            Your ticket is saved in your account. Open My Bets anytime to track, cash out, or settle.
          </p>
          <div className="flex flex-col w-full gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setSuccessTicket(null);
                onCloseMobile?.();
                onViewMyBets();
              }}
              className="w-full min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              View in My Bets
            </button>
            <button
              type="button"
              onClick={() => setSuccessTicket(null)}
              className="w-full min-h-[40px] rounded-lg border border-neutral-200 dark:border-[#2A3036] text-neutral-700 dark:text-neutral-300 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-[#1C2126] transition-colors cursor-pointer"
            >
              Build Another Slip
            </button>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="p-6 text-center space-y-2 my-auto">
          <div className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
            Your slip is empty
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-[230px] mx-auto">
            Pick odds from Football, NBA, Cricket, Rugby, NFL, NHL, MLB, Tennis, or MMA across any upcoming day.
          </p>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-[#20252A] max-h-[280px] lg:max-h-[340px]">
            {items.map((item) => (
              <div
                key={`${item.matchId}-${item.selectionId}`}
                className="px-4 py-3 animate-fade-slide-up flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="truncate">{item.marketName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums shrink-0">{item.kickoff}</span>
                  </div>
                  <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                    {item.selectionLabel}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 min-w-0">
                    {(item.homeLogo || item.awayLogo) && (
                      <span className="inline-flex items-center -space-x-1 shrink-0">
                        <TeamLogo src={item.homeLogo} name={item.homeTeam} size="xs" />
                        <TeamLogo src={item.awayLogo} name={item.awayTeam} size="xs" />
                      </span>
                    )}
                    <span className="truncate">
                      {item.homeTeam} vs {item.awayTeam}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.matchId)}
                    aria-label={`Remove ${item.homeTeam} vs ${item.awayTeam}`}
                    className="text-neutral-400 hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatOdds(item.odds)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="px-4 py-2 bg-neutral-50 dark:bg-[#101316] border-t border-neutral-200 dark:border-[#23282D] text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center justify-between gap-2">
            {neededForNextBonus ? (
              <span>
                Add <strong className="text-neutral-900 dark:text-white">{neededForNextBonus}</strong> more leg{neededForNextBonus > 1 ? 's' : ''} for Win Bonus
              </span>
            ) : (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <Check className="w-3.5 h-3.5" />
                +{math.bonusPercent}% Win Bonus active
              </span>
            )}
            <span className="font-mono font-semibold tabular-nums text-neutral-900 dark:text-neutral-200">
              {formatOdds(math.totalOdds)}
            </span>
          </div>

          <div className="p-4 border-t border-neutral-200 dark:border-[#23282D] space-y-3 shrink-0">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="bet-stake-input" className="font-medium text-neutral-600 dark:text-neutral-400">
                  Stake (UGX)
                </label>
                {isSignedIn && (
                  <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {walletMode === 'real' ? 'Real Bal' : 'Demo Bal'}: {formatUgx(balance, false)}
                  </span>
                )}
              </div>
              <input
                id="bet-stake-input"
                type="number"
                min={0}
                step={500}
                value={stake === 0 ? '' : stake}
                onChange={(e) => {
                  onStakeChange(Math.max(0, Math.floor(Number(e.target.value) || 0)));
                  setError(null);
                }}
                placeholder="Enter stake"
                className="w-full min-h-[44px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-sm font-bold text-neutral-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {QUICK_STAKES.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    onStakeChange(amt);
                    setError(null);
                  }}
                  className={`min-h-[34px] rounded-md text-[11px] font-mono font-semibold tabular-nums border transition-colors cursor-pointer ${
                    stake === amt
                      ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white'
                      : 'bg-neutral-100 dark:bg-[#1B2025] text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-[#2A3036]'
                  }`}
                >
                  {amt.toLocaleString('en-UG')}
                </button>
              ))}
              <button
                type="button"
                disabled={!isSignedIn}
                onClick={() => {
                  onStakeChange(Math.floor(balance));
                  setError(null);
                }}
                className="min-h-[34px] rounded-md text-[11px] font-mono font-semibold border border-neutral-200 dark:border-[#2A3036] bg-neutral-100 dark:bg-[#1B2025] text-emerald-600 dark:text-emerald-400 disabled:opacity-40 cursor-pointer"
              >
                Max
              </button>
            </div>

            <div className="space-y-1.5 pt-1 text-xs">
              <div className="flex justify-between text-neutral-500 dark:text-neutral-400">
                <span>Total odds</span>
                <span className="font-mono font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                  {formatOdds(math.totalOdds)}
                </span>
              </div>
              {math.bonusAmount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Win bonus ({math.bonusPercent}%)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    +{formatUgx(math.bonusAmount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-neutral-500 dark:text-neutral-400">
                <span>WHT tax (15%)</span>
                <span className="font-mono tabular-nums">-{formatUgx(math.whtAmount)}</span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-neutral-200 dark:border-[#23282D]">
                <span className="font-semibold text-neutral-900 dark:text-white">
                  Potential win
                </span>
                <span className="font-mono text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatUgx(math.potentialWin)}
                </span>
              </div>
            </div>

            {error && (
              <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <span>{error}</span>
                {isSignedIn && stake > balance && (
                  <button
                    type="button"
                    onClick={onOpenDeposit}
                    className="underline font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Deposit
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handlePlace}
              className="btn-shimmer w-full min-h-[48px] rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-60 text-white font-display font-bold text-sm tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              {!isSignedIn && <Lock className="w-4 h-4" />}
              <span>
                {!isSignedIn
                  ? 'Sign In to Place Bet'
                  : submitting
                    ? 'Placing Bet...'
                    : `Place ${walletMode === 'real' ? 'Real' : 'Demo'} Bet · ${formatUgx(stake)}`}
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
