import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Landmark,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { PaymentMethodType, SavedPaymentMethod, WalletMode } from '../types/betting';
import {
  detectCardBrand,
  formatCardNumber,
  formatExpiryInput,
  formatUgx,
  maskEmail,
  MAX_DEPOSIT_UGX,
  MIN_TX_UGX,
  passesLuhn,
  PAYMENT_METHOD_META,
  validateExpiry,
} from '../utils/ugx';

interface TransactionModalProps {
  isOpen: boolean;
  initialMode: 'deposit' | 'withdraw';
  walletMode: WalletMode;
  onWalletModeChange: (mode: WalletMode) => void;
  demoBalance: number;
  realBalance: number;
  userId?: string;
  enabledMethods: PaymentMethodType[];
  savedMethods: SavedPaymentMethod[];
  paymentsEnabled: boolean;
  accountFrozen: boolean;
  onClose: () => void;
  onComplete: (params: {
    mode: 'deposit' | 'withdraw';
    walletMode: WalletMode;
    method: PaymentMethodType;
    amount: number;
    methodLabel: string;
    saveMeta?: {
      brand?: string;
      last4?: string;
      expiry?: string;
      label: string;
    };
  }) => Promise<{ ok: boolean; reference?: string; error?: string }>;
}

const PRESET_AMOUNTS = [5000, 10000, 25000, 50000, 100000, 250000];

export function TransactionModal({
  isOpen,
  initialMode,
  walletMode,
  onWalletModeChange,
  demoBalance,
  realBalance,
  userId,
  enabledMethods,
  savedMethods,
  paymentsEnabled,
  accountFrozen,
  onClose,
  onComplete,
}: TransactionModalProps) {
  const safeMethods: PaymentMethodType[] =
    enabledMethods.length > 0 ? enabledMethods : ['card', 'google_pay', 'paypal', 'bank_credit'];
  const activeBalance = walletMode === 'real' ? realBalance : demoBalance;

  const [mode, setMode] = useState<'deposit' | 'withdraw'>(initialMode);
  const [method, setMethod] = useState<PaymentMethodType>(safeMethods[0]);
  const [amount, setAmount] = useState<number>(25000);

  // Card inputs (kept only in ephemeral component state — never stored raw!)
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [selectedSavedId, setSelectedSavedId] = useState<string>('');
  const [saveCard, setSaveCard] = useState(true);

  // Wallet / PayPal / Bank inputs
  const [walletEmail, setWalletEmail] = useState('');
  const [bankRef, setBankRef] = useState('');

  const [step, setStep] = useState<'form' | 'processing' | 'done'>('form');
  const [error, setError] = useState<string | null>(null);
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptLabel, setReceiptLabel] = useState('');
  const [gatewayReady, setGatewayReady] = useState<Record<string, boolean>>({});
  const [gatewayLoaded, setGatewayLoaded] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setStep('form');
      setError(null);
      setReceiptRef('');
      setReceiptLabel('');
      setCvv('');
      if (!safeMethods.includes(method)) {
        setMethod(safeMethods[0]);
      }
      fetch('/api/payments/config')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { methods?: Record<string, boolean> } | null) => {
          if (d?.methods) setGatewayReady(d.methods);
        })
        .catch(() => {})
        .finally(() => setGatewayLoaded(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const detectedBrand = detectCardBrand(cardNumber);
  const rawDigits = cardNumber.replace(/\D/g, '');
  const savedForMethod = savedMethods.filter((m) => m.type === method);
  const activeSaved = savedForMethod.find((m) => m.id === selectedSavedId);
  const fee = mode === 'withdraw' ? Math.max(0, Math.min(2500, Math.round(amount * 0.01))) : 0;
  const realMethodConnected = Boolean(gatewayReady[method]);

  const handleSubmit = async () => {
    setError(null);
    if (accountFrozen) {
      setError('Your account is currently suspended. Contact support for help.');
      return;
    }
    if (!paymentsEnabled) {
      setError('Deposits and withdrawals are temporarily paused.');
      return;
    }
    if (amount < MIN_TX_UGX) {
      setError(`Minimum ${mode} is ${formatUgx(MIN_TX_UGX)}.`);
      return;
    }
    if (mode === 'deposit' && amount > MAX_DEPOSIT_UGX) {
      setError(`Maximum single deposit is ${formatUgx(MAX_DEPOSIT_UGX)}.`);
      return;
    }
    if (mode === 'withdraw' && amount > activeBalance) {
      setError(`Insufficient ${walletMode === 'real' ? 'real money' : 'demo'} wallet balance for this withdrawal.`);
      return;
    }

    // Real Money mode routes through the server-side payment gateway (never fakes charges)
    if (walletMode === 'real') {
      setStep('processing');
      setCvv('');
      setCardNumber('');
      try {
        const res = await fetch('/api/payments/real-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ method, mode, amount, userId }),
        });
        const data = (await res.json()) as { ok?: boolean; message?: string };
        if (!res.ok || !data.ok) {
          setError(
            data.message ||
              'Live payment gateway is not configured on the server yet. Switch to Demo mode to test instantly.'
          );
          setStep('form');
          return;
        }
      } catch {
        setError('Unable to reach payment gateway right now. Please try again.');
        setStep('form');
        return;
      }
    }

    let methodLabel = PAYMENT_METHOD_META[method].name;
    let saveMeta:
      | { brand?: string; last4?: string; expiry?: string; label: string }
      | undefined;

    if (method === 'card') {
      if (activeSaved) {
        methodLabel = activeSaved.label;
      } else {
        if (cardHolder.trim().length < 2) {
          setError('Enter the cardholder name.');
          return;
        }
        if (!passesLuhn(rawDigits)) {
          setError('Enter a valid card number (try test Visa 4242 4242 4242 4242).');
          return;
        }
        if (!validateExpiry(expiry)) {
          setError('Enter a valid future expiry date (MM/YY).');
          return;
        }
        if (mode === 'deposit' && (cvv.length < 3 || cvv.length > 4)) {
          setError('Enter a valid 3- or 4-digit CVV.');
          return;
        }
        const last4 = rawDigits.slice(-4);
        methodLabel = `${detectedBrand} •••• ${last4}`;
        if (saveCard) {
          saveMeta = {
            brand: detectedBrand,
            last4,
            expiry,
            label: methodLabel,
          };
        }
      }
    } else if (method === 'paypal') {
      if (activeSaved) {
        methodLabel = activeSaved.label;
      } else {
        if (!walletEmail.includes('@') || !walletEmail.includes('.')) {
          setError('Enter a valid PayPal email address.');
          return;
        }
        const masked = maskEmail(walletEmail.trim());
        methodLabel = `PayPal (${masked})`;
        saveMeta = { brand: 'PayPal', label: methodLabel };
      }
    } else if (method === 'bank_credit') {
      if (bankRef.trim().length < 4 && !activeSaved) {
        setError('Enter a bank account alias or virtual credit voucher ID.');
        return;
      }
      if (activeSaved) {
        methodLabel = activeSaved.label;
      } else {
        const tail = bankRef.trim().slice(-4).toUpperCase();
        methodLabel = `Bank Credit •••• ${tail}`;
        saveMeta = { brand: 'Bank Credit', last4: tail, label: methodLabel };
      }
    } else if (method === 'google_pay') {
      methodLabel = 'Google Pay Express';
    } else if (method === 'apple_pay') {
      methodLabel = 'Apple Pay Express';
    }

    setStep('processing');
    // Immediately clear raw card details from memory
    setCvv('');
    setCardNumber('');

    const result = await onComplete({
      mode,
      walletMode,
      method,
      amount,
      methodLabel,
      saveMeta,
    });

    if (!result.ok) {
      setError(result.error || 'Transaction could not be completed.');
      setStep('form');
      return;
    }

    setReceiptRef(result.reference || 'BJU-REF');
    setReceiptLabel(methodLabel);
    setStep('done');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="w-full sm:max-w-[480px] max-h-[92vh] overflow-y-auto bg-white dark:bg-[#14171A] border border-neutral-200 dark:border-[#252A30] rounded-t-2xl sm:rounded-2xl animate-sheet-up sm:animate-scale-pop shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-[#23282D] sticky top-0 bg-white dark:bg-[#14171A] z-10">
          <div>
            <h2
              id="tx-modal-title"
              className="font-display font-bold text-lg text-neutral-900 dark:text-white"
            >
              Betjer Wallet
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {walletMode === 'real'
                ? 'Real Money account · Cards, Google Pay & PayPal'
                : 'Demo Wallet · Instant play funds'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#1E2329] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'form' && (
          <div className="p-5 space-y-4">
            {/* Real Money / Demo Wallet switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#0E1013] border border-neutral-200 dark:border-[#23282D]">
              <button
                type="button"
                onClick={() => {
                  onWalletModeChange('demo');
                  setError(null);
                }}
                className={`min-h-[34px] rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  walletMode === 'demo'
                    ? 'bg-white dark:bg-[#23282E] text-neutral-900 dark:text-white shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                Demo Wallet
              </button>
              <button
                type="button"
                onClick={() => {
                  onWalletModeChange('real');
                  setError(null);
                }}
                className={`min-h-[34px] rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  walletMode === 'real'
                    ? 'bg-amber-500 text-neutral-950 shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                Real Money
              </button>
            </div>

            {walletMode === 'real' && gatewayLoaded && !realMethodConnected && (
              <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                <strong>Gateway setup pending:</strong> Live merchant credentials for{' '}
                {PAYMENT_METHOD_META[method].name} are not connected on the server yet. Add your Stripe,
                PayPal, or Google Pay keys in server environment variables to process real money, or
                switch to <strong>Demo Wallet</strong> above to play right away.
              </div>
            )}
            {/* Deposit / Withdraw switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-[#0E1013]">
              <button
                type="button"
                onClick={() => {
                  setMode('deposit');
                  setError(null);
                }}
                className={`min-h-[38px] rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'deposit'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                Deposit
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('withdraw');
                  setError(null);
                }}
                className={`min-h-[38px] rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'withdraw'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Withdraw
              </button>
            </div>

            {/* Payment method selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                Payment method
              </div>
              <div className="grid grid-cols-2 gap-2">
                {safeMethods.map((m) => {
                  const meta = PAYMENT_METHOD_META[m];
                  const active = method === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMethod(m);
                        setSelectedSavedId('');
                        setError(null);
                      }}
                      className={`min-h-[54px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500'
                          : 'border-neutral-200 dark:border-[#2A3036] bg-neutral-50 dark:bg-[#1B2025] hover:border-neutral-400 dark:hover:border-neutral-600'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[10px] font-bold ${
                          m === 'google_pay'
                            ? 'bg-white text-neutral-900 border border-neutral-200'
                            : m === 'paypal'
                              ? 'bg-[#003087] text-white'
                              : m === 'apple_pay'
                                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                                : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {m === 'card' ? (
                          <CreditCard className="w-4 h-4" />
                        ) : m === 'bank_credit' ? (
                          <Landmark className="w-4 h-4" />
                        ) : m === 'google_pay' ? (
                          'G'
                        ) : m === 'paypal' ? (
                          'PP'
                        ) : (
                          <Wallet className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                          {meta.name}
                        </div>
                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                          {meta.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Amount */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="tx-amount" className="font-medium text-neutral-600 dark:text-neutral-400">
                  Amount (UGX)
                </label>
                <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {walletMode === 'real' ? 'Real Bal' : 'Demo Bal'}: {formatUgx(activeBalance)}
                </span>
              </div>
              <input
                id="tx-amount"
                type="number"
                min={MIN_TX_UGX}
                step={1000}
                value={amount === 0 ? '' : amount}
                onChange={(e) => {
                  setAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)));
                  setError(null);
                }}
                className="w-full min-h-[44px] px-3.5 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-base font-bold text-neutral-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                {PRESET_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setAmount(val);
                      setError(null);
                    }}
                    className={`min-h-[34px] rounded-md font-mono text-[11px] font-semibold tabular-nums border transition-colors cursor-pointer ${
                      amount === val
                        ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white'
                        : 'bg-neutral-100 dark:bg-[#1B2025] text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-[#2A3036]'
                    }`}
                  >
                    {val.toLocaleString('en-UG')}
                  </button>
                ))}
              </div>
            </div>

            {/* Saved methods picker */}
            {savedForMethod.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                  Saved {PAYMENT_METHOD_META[method].name}
                </div>
                <div className="space-y-1.5">
                  {savedForMethod.map((sm) => (
                    <button
                      key={sm.id}
                      type="button"
                      onClick={() => setSelectedSavedId(selectedSavedId === sm.id ? '' : sm.id)}
                      className={`w-full min-h-[40px] px-3 rounded-lg border text-left text-xs font-mono flex items-center justify-between cursor-pointer ${
                        selectedSavedId === sm.id
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                          : 'border-neutral-200 dark:border-[#2A3036] text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      <span>{sm.label}</span>
                      {sm.expiry && <span className="opacity-70">{sm.expiry}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Dynamic Method Inputs */}
            {method === 'card' && !activeSaved && (
              <div className="space-y-3">
                {/* Sleek Card Preview */}
                <div className="rounded-xl p-4 bg-gradient-to-br from-neutral-900 via-[#15201A] to-emerald-950 text-white border border-white/10 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="opacity-70">
                      Betjer · {walletMode === 'real' ? 'Real Money Card' : 'Demo Card'}
                    </span>
                    <span className="font-display font-bold tracking-wide text-emerald-300">
                      {detectedBrand}
                    </span>
                  </div>
                  <div className="font-mono text-base sm:text-lg tracking-[0.14em] tabular-nums">
                    {cardNumber || '•••• •••• •••• ••••'}
                  </div>
                  <div className="flex items-center justify-between text-[11px] opacity-85">
                    <span className="truncate max-w-[65%]">
                      {cardHolder.trim() ? cardHolder.toUpperCase() : 'CARDHOLDER NAME'}
                    </span>
                    <span className="font-mono tabular-nums">{expiry || 'MM/YY'}</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="card-holder" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    Cardholder name
                  </label>
                  <input
                    id="card-holder"
                    type="text"
                    autoComplete="off"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="e.g. Jordan Kato"
                    className="w-full min-h-[42px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="card-number" className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
                      Card number
                    </label>
                    {walletMode === 'demo' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCardNumber('4242 4242 4242 4242');
                          setExpiry('12/29');
                          setCvv('424');
                          if (!cardHolder) setCardHolder('Demo Player');
                          setError(null);
                        }}
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Fill test Visa
                      </button>
                    )}
                  </div>
                  <input
                    id="card-number"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={cardNumber}
                    onChange={(e) => {
                      setCardNumber(formatCardNumber(e.target.value));
                      setError(null);
                    }}
                    placeholder="4242 4242 4242 4242"
                    className="w-full min-h-[42px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-sm tabular-nums text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="card-expiry" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Expiry
                    </label>
                    <input
                      id="card-expiry"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={expiry}
                      onChange={(e) => setExpiry(formatExpiryInput(e.target.value))}
                      placeholder="MM/YY"
                      className="w-full min-h-[42px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-sm tabular-nums text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="card-cvv" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      CVV {mode === 'withdraw' ? '(optional)' : ''}
                    </label>
                    <input
                      id="card-cvv"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      autoComplete="off"
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="•••"
                      className="w-full min-h-[42px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveCard}
                    onChange={(e) => setSaveCard(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  Save masked card (last 4 digits only) to my account
                </label>
              </div>
            )}

            {method === 'paypal' && !activeSaved && (
              <div>
                <label htmlFor="paypal-email" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  PayPal email address
                </label>
                <input
                  id="paypal-email"
                  type="email"
                  value={walletEmail}
                  onChange={(e) => setWalletEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}

            {method === 'bank_credit' && !activeSaved && (
              <div>
                <label htmlFor="bank-ref" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                  Bank account alias or credit voucher ID
                </label>
                <input
                  id="bank-ref"
                  type="text"
                  value={bankRef}
                  onChange={(e) => setBankRef(e.target.value)}
                  placeholder="e.g. STANBIC-9021 or CREDIT-8840"
                  className="w-full min-h-[42px] px-3 rounded-lg bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] font-mono text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            )}

            {(method === 'google_pay' || method === 'apple_pay') && (
              <div className="rounded-xl p-3.5 bg-neutral-100 dark:bg-[#1B2025] border border-neutral-200 dark:border-[#2A3036] text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                Uses express simulated <strong>{PAYMENT_METHOD_META[method].name}</strong> confirmation. No real card or bank account is charged.
              </div>
            )}

            {mode === 'withdraw' && (
              <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 px-1">
                <span>Simulated processing fee (1%, max UGX 2,500)</span>
                <span className="font-mono tabular-nums">{formatUgx(fee)}</span>
              </div>
            )}

            {error && (
              <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              className={`btn-shimmer w-full min-h-[48px] rounded-lg font-display font-bold text-sm transition-all active:scale-[0.98] cursor-pointer ${
                method === 'google_pay'
                  ? 'bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-neutral-900'
                  : method === 'paypal'
                    ? 'bg-[#0070BA] hover:bg-[#005ea6] text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {mode === 'deposit'
                ? method === 'google_pay'
                  ? `Pay with Google Pay · ${formatUgx(amount)}`
                  : method === 'paypal'
                    ? `Continue with PayPal · ${formatUgx(amount)}`
                    : `Deposit ${formatUgx(amount)}`
                : `Withdraw ${formatUgx(amount)}`}
            </button>

            <p className="text-[11px] text-center text-neutral-500 dark:text-neutral-400 leading-relaxed">
              {walletMode === 'real'
                ? 'Real-money card processing goes through your connected payment gateway. Full card numbers and CVV are never stored by Betjer.'
                : 'Demo Wallet uses instant play funds only — never enter real credit card credentials. Full card numbers and CVV are never stored.'}
            </p>
          </div>
        )}

        {step === 'processing' && (
          <div className="py-12 px-6 flex flex-col items-center text-center gap-4 animate-fade-in">
            <div className="w-14 h-14 rounded-full border-4 border-neutral-200 dark:border-[#252A30] border-t-emerald-500 animate-spin" />
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-neutral-900 dark:text-white">
                Processing {PAYMENT_METHOD_META[method].name}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                {formatUgx(amount)}
              </p>
            </div>
            <div className="w-full max-w-[240px] h-1.5 rounded-full bg-neutral-200 dark:bg-[#252A30] overflow-hidden">
              <div className="h-full bg-emerald-500 animate-progress-grow" />
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="p-6 flex flex-col items-center text-center gap-4 animate-scale-pop">
            <div className="w-14 h-14 rounded-full bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" className="animate-check-draw" />
              </svg>
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-xl text-neutral-900 dark:text-white">
                {mode === 'deposit' ? 'Deposit Confirmed' : 'Withdrawal Submitted'}
              </h3>
              <p className="font-mono text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {mode === 'deposit' ? '+' : '-'}{formatUgx(amount)}
              </p>
            </div>

            <div className="w-full rounded-xl bg-neutral-50 dark:bg-[#0F1215] border border-neutral-200 dark:border-[#23282D] divide-y divide-neutral-200 dark:divide-[#23282D] text-xs">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-neutral-500 dark:text-neutral-400">Reference</span>
                <span className="font-mono font-semibold text-neutral-900 dark:text-white">
                  {receiptRef}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-neutral-500 dark:text-neutral-400">Method</span>
                <span className="font-mono text-neutral-900 dark:text-neutral-200">
                  {receiptLabel}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-neutral-500 dark:text-neutral-400">New balance</span>
                <span className="font-mono font-bold text-neutral-900 dark:text-white tabular-nums">
                  {formatUgx(activeBalance)}
                </span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-neutral-500 dark:text-neutral-400">Wallet</span>
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {walletMode === 'real' ? 'Real Money' : 'Demo Wallet'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
