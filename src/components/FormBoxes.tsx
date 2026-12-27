import { FormResult } from '../types/betting';

interface FormBoxesProps {
  form: FormResult[];
  size?: 'xs' | 'sm' | 'md';
  max?: number;
  emptyLabel?: string;
}

const BOX_SIZE: Record<NonNullable<FormBoxesProps['size']>, string> = {
  xs: 'w-3.5 h-3.5 text-[8px] rounded-[3px]',
  sm: 'w-5 h-5 text-[10px] rounded-[4px]',
  md: 'w-7 h-7 text-xs rounded-md',
};

const BOX_STYLE: Record<FormResult, string> = {
  W: 'bg-emerald-600 text-white shadow-xs',
  D: 'bg-amber-500 text-neutral-950 shadow-xs',
  L: 'bg-rose-600 text-white shadow-xs',
};

const BOX_TITLE: Record<FormResult, string> = {
  W: 'Win',
  D: 'Draw',
  L: 'Loss',
};

export function parseFormString(raw?: string): FormResult[] {
  if (!raw) return [];
  const out: FormResult[] = [];
  for (const ch of raw.toUpperCase()) {
    if (ch === 'W' || ch === 'D' || ch === 'L') out.push(ch);
  }
  return out;
}

export function summarizeForm(form: FormResult[]): string {
  const w = form.filter((x) => x === 'W').length;
  const d = form.filter((x) => x === 'D').length;
  const l = form.filter((x) => x === 'L').length;
  const parts: string[] = [];
  if (w > 0) parts.push(`${w} ${w === 1 ? 'Win' : 'Wins'}`);
  if (d > 0) parts.push(`${d} ${d === 1 ? 'Draw' : 'Draws'}`);
  if (l > 0) parts.push(`${l} ${l === 1 ? 'Loss' : 'Losses'}`);
  return parts.length ? parts.join(' · ') : 'No recent games';
}

export function FormBoxes({ form, size = 'sm', max = 5, emptyLabel }: FormBoxesProps) {
  const items = form.slice(-max);
  if (items.length === 0) {
    return emptyLabel ? (
      <span className="text-[11px] text-neutral-400 dark:text-neutral-500">{emptyLabel}</span>
    ) : null;
  }

  return (
    <span
      className="inline-flex items-center gap-1 shrink-0"
      aria-label={`Recent form: ${items.map((r) => BOX_TITLE[r]).join(', ')}`}
    >
      {items.map((res, idx) => (
        <span
          key={`${res}-${idx}`}
          title={BOX_TITLE[res]}
          className={`inline-flex items-center justify-center font-mono font-bold leading-none select-none ${BOX_SIZE[size]} ${BOX_STYLE[res]}`}
        >
          {res}
        </span>
      ))}
    </span>
  );
}
