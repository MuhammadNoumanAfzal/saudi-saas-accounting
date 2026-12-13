import { useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function todayIsoDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function parseIsoDate(iso?: string): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}

export interface ResponsiveDatePickerProps {
  value: string;
  onChange: (next: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  todayLabel?: string;
  clearLabel?: string;
  allowClear?: boolean;
  className?: string;
}

export function ResponsiveDatePicker({
  value,
  onChange,
  min,
  max,
  placeholder = 'Select date',
  todayLabel = 'Today',
  clearLabel = 'Clear',
  allowClear = false,
  className,
}: ResponsiveDatePickerProps) {
  const [open, setOpen] = useState(false);
  const initialDate = parseIsoDate(value) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (open) {
      const d = parseIsoDate(value) ?? new Date();
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  }, [open, value]);

  const minDate = min ? parseIsoDate(min) : undefined;
  const maxDate = max ? parseIsoDate(max) : undefined;
  const todayIso = todayIsoDate();

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  const cells: { date: Date; iso: string; outside: boolean }[] = [];
  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const d = new Date(viewYear, viewMonth - 1, daysInPrevMonth - i);
    cells.push({ date: d, iso: formatIsoDate(d), outside: true });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(viewYear, viewMonth, day);
    cells.push({ date: d, iso: formatIsoDate(d), outside: false });
  }
  while (cells.length % 7 !== 0) {
    const nextDay = cells.length - firstDayOfMonth - daysInMonth + 1;
    const d = new Date(viewYear, viewMonth + 1, nextDay);
    cells.push({ date: d, iso: formatIsoDate(d), outside: true });
  }

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => Math.max(2020, y - 1));
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => Math.min(2035, y + 1));
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const years = Array.from({ length: 16 }, (_, i) => 2020 + i);
  const display = formatDisplayDate(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'h-10 w-full rounded-xl border border-border bg-background px-3 text-xs sm:text-sm font-semibold focus:ring-2 focus:ring-primary/20 outline-none flex items-center justify-between gap-2 text-foreground hover:border-primary/40 transition-colors cursor-pointer',
            !display && 'text-muted-foreground font-normal',
            className
          )}
        >
          <span className="tabular-nums truncate">{display || placeholder}</span>
          <Calendar size={14} className="text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="center"
        sideOffset={8}
        collisionPadding={12}
        className="w-[310px] sm:w-[324px] max-w-[calc(100vw-1.5rem)] p-0 rounded-2xl border border-border bg-card shadow-[0_20px_50px_-14px_rgba(11,19,32,0.28)] overflow-hidden z-[60]"
      >
        <div className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5 border-b border-border/60 bg-muted/20">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="h-8 w-8 shrink-0 rounded-xl border border-border bg-background hover:bg-emerald-50 hover:text-[#027C45] hover:border-[#027C45]/40 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="flex items-center gap-1.5">
            <select
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-bold text-foreground focus:border-[#027C45] focus:outline-none cursor-pointer"
            >
              {MONTHS_SHORT.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-background px-2 text-xs font-bold text-foreground focus:border-[#027C45] focus:outline-none cursor-pointer"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="h-8 w-8 shrink-0 rounded-xl border border-border bg-background hover:bg-emerald-50 hover:text-[#027C45] hover:border-[#027C45]/40 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="p-3">
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-extrabold text-muted-foreground uppercase py-1 select-none"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              const isDisabled =
                (minDate && cell.date < minDate) || (maxDate && cell.date > maxDate);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={Boolean(isDisabled)}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  className={cn(
                    'h-9 w-full rounded-xl text-[13.5px] font-semibold tabular-nums flex items-center justify-center transition-all select-none',
                    isDisabled
                      ? 'opacity-30 cursor-not-allowed'
                      : 'cursor-pointer hover:bg-emerald-50 hover:text-[#027C45]',
                    cell.outside && !isSelected && 'text-muted-foreground/45 font-normal',
                    isToday && !isSelected && 'ring-1 ring-[#027C45]/50 bg-emerald-50/70 text-[#027C45] font-bold',
                    isSelected &&
                      'bg-[#027C45] text-white font-extrabold shadow-[0_4px_12px_-2px_rgba(2,124,69,0.55)] hover:bg-[#02693a] hover:text-white'
                  )}
                >
                  {cell.date.getDate()}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border px-3.5 py-2.5 bg-muted/20">
          {allowClear && value ? (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {clearLabel}
            </button>
          ) : (
            <span className="text-xs font-bold text-foreground tabular-nums">
              {display || placeholder}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if ((!min || todayIso >= min) && (!max || todayIso <= max)) {
                onChange(todayIso);
              }
              setOpen(false);
            }}
            className="rounded-lg bg-[#027C45]/10 hover:bg-[#027C45] text-[#027C45] hover:text-white px-3 py-1 text-xs font-bold transition-colors cursor-pointer"
          >
            {todayLabel}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
