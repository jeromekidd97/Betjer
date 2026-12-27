import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Newspaper, Play, RefreshCw, X } from 'lucide-react';
import { NewsItem } from '../types/betting';
import { formatRelativeTime } from '../utils/ugx';
import fallbackStadiumImg from '../assets/images/hero_stadium_night_1798301071822.jpg';

const NEWS_FILTERS = [
  { id: 'all', label: 'All News' },
  { id: 'football', label: 'Football' },
  { id: 'basketball', label: 'NBA' },
  { id: 'cricket', label: 'Cricket' },
  { id: 'american_football', label: 'NFL' },
];

export function NewsView() {
  const [sport, setSport] = useState('all');
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeVideo, setActiveVideo] = useState<NewsItem | null>(null);
  const [brokenImgs, setBrokenImgs] = useState<Record<string, boolean>>({});

  const fetchNews = useCallback(async (targetSport: string, force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ sport: targetSport });
      if (force) qs.set('refresh', '1');
      const res = await fetch(`/api/news?${qs.toString()}`);
      if (!res.ok) throw new Error('Unable to load latest sports news.');
      const data = (await res.json()) as { items?: NewsItem[] };
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load latest news.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNews(sport, false);
  }, [sport, fetchNews]);

  useEffect(() => {
    if (!activeVideo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveVideo(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeVideo]);

  const hero = items[0] || null;
  const rest = items.slice(1);

  return (
    <div className="space-y-5 animate-fade-slide-up">
      {/* Header + Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-xl sm:text-2xl text-neutral-900 dark:text-white flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Sports News &amp; Highlights
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Breaking stories and match highlights — watch right inside Betjer.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => fetchNews(sport, true)}
          className="self-start sm:self-auto min-h-[36px] px-3 rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-white dark:bg-[#14171A] text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh News
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-200/75 dark:bg-[#14171A] border border-neutral-200 dark:border-[#23282D] overflow-x-auto">
        {NEWS_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setSport(f.id)}
            className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              sport === f.id
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-neutral-700 dark:text-neutral-300 hover:bg-white/70 dark:hover:bg-[#1E2329]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Inline Featured Video Player (never leaves Betjer) */}
      {activeVideo?.youtubeVideoId && (
        <section
          aria-label="In-app highlight video player"
          className="rounded-2xl overflow-hidden bg-[#0F1215] border border-emerald-500/40 shadow-xl animate-fade-slide-up"
        >
          <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-white/10">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Now Playing · {activeVideo.category}
              </div>
              <h2 className="font-display font-bold text-sm sm:text-base text-white truncate">
                {activeVideo.youtubeTitle || activeVideo.headline}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveVideo(null)}
              aria-label="Close video player"
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="aspect-video bg-black">
            <iframe
              key={activeVideo.youtubeVideoId}
              src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeVideoId}?autoplay=1&rel=0&modestbranding=1`}
              title={activeVideo.youtubeTitle || activeVideo.headline}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        </section>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <div className="space-y-4">
          <div className="h-64 sm:h-80 rounded-2xl bg-neutral-200 dark:bg-[#14171A] animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-64 rounded-xl bg-neutral-200 dark:bg-[#14171A] animate-pulse" />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-200">{error}</p>
          <button
            type="button"
            onClick={() => fetchNews(sport, true)}
            className="min-h-[38px] px-4 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 dark:border-[#23282D] bg-white dark:bg-[#14171A] p-10 text-center text-sm text-neutral-500">
          No news stories available right now for this sport.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Editorial Hero Story */}
          {hero && (
            <article className="relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-[#23282D] bg-[#0B1110] grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] group">
              <div
                onClick={() => {
                  if (hero.youtubeVideoId) setActiveVideo(hero);
                }}
                role={hero.youtubeVideoId ? 'button' : undefined}
                tabIndex={hero.youtubeVideoId ? 0 : undefined}
                onKeyDown={(e) => {
                  if (hero.youtubeVideoId && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setActiveVideo(hero);
                  }
                }}
                className={`relative aspect-[16/10] lg:aspect-auto lg:min-h-[290px] overflow-hidden bg-neutral-900 ${
                  hero.youtubeVideoId ? 'cursor-pointer' : ''
                }`}
              >
                <img
                  src={!brokenImgs[hero.id] && hero.imageUrl ? hero.imageUrl : fallbackStadiumImg}
                  alt={hero.headline}
                  referrerPolicy="no-referrer"
                  onError={() => setBrokenImgs((prev) => ({ ...prev, [hero.id]: true }))}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
                {hero.youtubeVideoId && (
                  <div className="absolute inset-0 bg-black/25 hover:bg-black/40 transition-colors flex items-center justify-center">
                    <span className="w-14 h-14 rounded-full bg-rose-600/95 text-white flex items-center justify-center shadow-2xl group-hover:scale-105 transition-transform">
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    </span>
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-6 bg-white dark:bg-[#14171A] flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider text-[10px]">
                      Top Story · {hero.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatRelativeTime(hero.publishedAt)}
                    </span>
                  </div>
                  <h2
                    onClick={() => {
                      if (hero.youtubeVideoId) setActiveVideo(hero);
                    }}
                    className={`font-display font-extrabold text-xl sm:text-2xl text-neutral-900 dark:text-white leading-snug text-balance ${
                      hero.youtubeVideoId ? 'cursor-pointer hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors' : ''
                    }`}
                  >
                    {hero.headline}
                  </h2>
                  {hero.summary && (
                    <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed line-clamp-3">
                      {hero.summary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-neutral-200 dark:border-[#23282D]">
                  {hero.youtubeVideoId ? (
                    <button
                      type="button"
                      onClick={() => setActiveVideo(hero)}
                      className="min-h-[40px] px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Watch Highlights
                    </button>
                  ) : (
                    <a
                      href={hero.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-4 rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-neutral-100/80 dark:bg-[#1B2025] text-neutral-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Find Video
                    </a>
                  )}
                </div>
              </div>
            </article>
          )}

          {/* Grid of Attention-Grabbing Sports Stories (Play inline inside Betjer) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rest.map((item) => {
              const isPlaying = activeVideo?.id === item.id;
              return (
                <article
                  key={item.id}
                  onClick={() => {
                    if (item.youtubeVideoId) setActiveVideo(item);
                  }}
                  role={item.youtubeVideoId ? 'button' : undefined}
                  tabIndex={item.youtubeVideoId ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (item.youtubeVideoId && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setActiveVideo(item);
                    }
                  }}
                  className={`rounded-xl overflow-hidden border bg-white dark:bg-[#14171A] flex flex-col transition-all ${
                    isPlaying
                      ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                      : 'border-neutral-200 dark:border-[#23282D] hover:border-emerald-500/50'
                  } ${item.youtubeVideoId ? 'cursor-pointer group' : ''}`}
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-neutral-900">
                    <img
                      src={!brokenImgs[item.id] && item.imageUrl ? item.imageUrl : fallbackStadiumImg}
                      alt={item.headline}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setBrokenImgs((prev) => ({ ...prev, [item.id]: true }))}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    {item.youtubeVideoId && (
                      <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                        <span className="w-11 h-11 rounded-full bg-rose-600/95 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-neutral-500 dark:text-neutral-400">
                        <span className="text-emerald-600 dark:text-emerald-400 uppercase tracking-wider font-bold">
                          {item.category}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(item.publishedAt)}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm text-neutral-900 dark:text-white leading-snug line-clamp-2 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        {item.headline}
                      </h3>
                      {item.summary && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-2">
                          {item.summary}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-neutral-100 dark:border-[#20252A]">
                      {item.youtubeVideoId ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveVideo(item);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`w-full min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            isPlaying
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600/12 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white'
                          }`}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          {isPlaying ? 'Playing Above' : 'Watch Highlights'}
                        </button>
                      ) : (
                        <a
                          href={item.youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full min-h-[34px] px-2.5 rounded-lg border border-neutral-200 dark:border-[#2A3036] bg-neutral-50 dark:bg-[#1B2025] text-neutral-800 dark:text-neutral-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Find Video
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
