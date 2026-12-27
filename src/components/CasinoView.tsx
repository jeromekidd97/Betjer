import { useState } from 'react';
import {
  Clock,
  Club,
  Dice5,
  Disc3,
  Gamepad2,
  Gem,
  Plane,
  Spade,
  Sparkles,
  X,
} from 'lucide-react';

interface CasinoPreview {
  id: string;
  name: string;
  category: string;
  tagline: string;
  accent: string;
  icon: typeof Plane;
}

const CASINO_GAMES: CasinoPreview[] = [
  {
    id: 'crash-flight',
    name: 'Jet Crash',
    category: 'Crash Games',
    tagline: 'Cash out before the multiplier flies away.',
    accent: 'from-rose-600 via-orange-600 to-amber-500',
    icon: Plane,
  },
  {
    id: 'live-roulette',
    name: 'Live Roulette',
    category: 'Table Games',
    tagline: 'European single-zero wheel with live dealers.',
    accent: 'from-emerald-700 via-teal-600 to-emerald-500',
    icon: Disc3,
  },
  {
    id: 'blackjack-vip',
    name: 'Blackjack Classic',
    category: 'Card Tables',
    tagline: 'Hit 21 against the house at classic tables.',
    accent: 'from-slate-800 via-zinc-700 to-neutral-600',
    icon: Spade,
  },
  {
    id: 'diamond-slots',
    name: 'Royal Diamonds',
    category: 'Slots',
    tagline: 'High-energy reels with multiplier bonus rounds.',
    accent: 'from-violet-700 via-purple-600 to-fuchsia-500',
    icon: Gem,
  },
  {
    id: 'lucky-dice',
    name: 'Turbo Dice',
    category: 'Instant Win',
    tagline: 'Pick over or under and roll in seconds.',
    accent: 'from-sky-700 via-blue-600 to-cyan-500',
    icon: Dice5,
  },
  {
    id: 'poker-stud',
    name: 'Hold’em Rooms',
    category: 'Card Tables',
    tagline: 'Head-to-head tables and fast sit-and-go games.',
    accent: 'from-amber-700 via-yellow-600 to-orange-500',
    icon: Club,
  },
];

export function CasinoView() {
  const [selected, setSelected] = useState<CasinoPreview | null>(null);

  return (
    <div className="space-y-5 animate-fade-slide-up">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-neutral-200 dark:border-[#23282D] bg-gradient-to-br from-[#0F1715] via-[#13191D] to-[#1A151D] p-6 sm:p-8 text-white">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
        <div className="relative max-w-xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-400/35 text-amber-300 text-[11px] font-bold uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5" />
            Coming Soon
          </span>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight flex items-center gap-2.5">
            <Gamepad2 className="w-7 h-7 text-emerald-400 shrink-0" />
            Betjer Casino
          </h1>
          <p className="text-sm text-neutral-300 leading-relaxed">
            Crash games, live roulette, blackjack, slots, and instant wins are on the way.
            Sports betting stays live while we prepare the casino lobby.
          </p>
        </div>
      </section>

      {/* Realistic Preview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CASINO_GAMES.map((game) => {
          const Icon = game.icon;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => setSelected(game)}
              className="group text-left rounded-2xl overflow-hidden border border-neutral-200 dark:border-[#23282D] bg-white dark:bg-[#14171A] hover:border-emerald-500/50 transition-all cursor-pointer shadow-sm"
            >
              <div
                className={`relative h-36 bg-gradient-to-br ${game.accent} p-4 flex flex-col justify-between overflow-hidden`}
              >
                <div className="absolute -right-6 -bottom-6 opacity-20 transition-transform duration-300 group-hover:scale-110">
                  <Icon className="w-28 h-28 text-white" />
                </div>
                <div className="relative flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/90 bg-black/30 backdrop-blur-sm px-2 py-0.5 rounded">
                    {game.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-200 bg-black/45 backdrop-blur-sm px-2 py-0.5 rounded border border-amber-300/30">
                    <Clock className="w-3 h-3" />
                    Coming Soon
                  </span>
                </div>
                <div className="relative flex items-center gap-2.5 text-white">
                  <span className="w-10 h-10 rounded-xl bg-black/30 backdrop-blur-sm border border-white/20 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="font-display font-extrabold text-lg leading-tight drop-shadow-sm">
                    {game.name}
                  </span>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between gap-3">
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {game.tagline}
                </p>
                <span className="shrink-0 text-[11px] font-bold text-neutral-400 dark:text-neutral-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                  Preview
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Coming Soon Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={`${selected.name} coming soon`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-neutral-200 dark:border-[#23282D] bg-white dark:bg-[#14171A] overflow-hidden shadow-2xl animate-fade-slide-up">
            <div className={`h-24 bg-gradient-to-br ${selected.accent} p-4 flex items-start justify-between`}>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/40 border border-white/20 text-white text-[11px] font-bold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                Coming Soon
              </span>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close preview"
                className="w-8 h-8 rounded-lg bg-black/35 hover:bg-black/55 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-3">
              <h2 className="font-display font-extrabold text-xl text-neutral-900 dark:text-white">
                {selected.name} — Coming Soon
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                This casino game is launching soon on Betjer. No bets are accepted here yet.
              </p>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer mt-2"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
