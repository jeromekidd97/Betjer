import { Loader2, RefreshCw, WifiOff } from 'lucide-react';

interface OfflineOverlayProps {
  visible: boolean;
  retrying: boolean;
  onRetry: () => void;
}

export function OfflineOverlay({ visible, retrying, onRetry }: OfflineOverlayProps) {
  if (!visible) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="No internet connection"
      className="fixed inset-0 z-[100] bg-white/95 dark:bg-[#0B0D0F]/95 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in"
    >
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 dark:border-[#23282D] bg-white dark:bg-[#14171A] p-8 text-center shadow-2xl space-y-5">
        <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin" />
          <span className="absolute inset-2.5 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 animate-pulse" />
          <WifiOff className="relative w-8 h-8 text-emerald-600 dark:text-emerald-400" />
        </div>

        <div className="space-y-2">
          <h2 className="font-display font-extrabold text-xl text-neutral-900 dark:text-white">
            Connect to the internet
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Waiting for a network connection to load live scores, fixtures, and odds.
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
          <span>{retrying ? 'Checking connection...' : 'Trying to reconnect...'}</span>
        </div>

        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
        >
          <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
          {retrying ? 'Checking...' : 'Retry Connection'}
        </button>
      </div>
    </div>
  );
}
