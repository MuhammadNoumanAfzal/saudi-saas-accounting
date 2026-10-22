import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation, formatCurrency, cn } from '@/lib/utils';
import { BarChart3, TrendingUp, Activity, Layers } from 'lucide-react';
import type { ExecutiveDashboardAnalytics } from '@workspace/api-client-react';

interface TrendChartProps {
  analytics?: ExecutiveDashboardAnalytics;
  isRtl: boolean;
}

export function TrendChart({ analytics, isRtl }: TrendChartProps) {
  const { t } = useTranslation();
  const [activeView, setActiveView] = useState<'bars' | 'line' | 'profit'>('bars');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const trends = analytics?.monthlyTrends || [];

  // Max value calculation for proportional chart scaling
  const maxVal = Math.max(
    ...trends.map((pt) =>
      Math.max(Number(pt.revenue || 0), Number(pt.expenses || (pt as any).expense || 0))
    ),
    1000
  );

  const activePoint = hoveredIdx !== null ? trends[hoveredIdx] : trends[trends.length - 1];
  const activeRev = Number(activePoint?.revenue || 0);
  const activeExp = Number(activePoint?.expenses || (activePoint as any)?.expense || 0);
  const activeNet = activeRev - activeExp;
  const activeMargin = activeRev > 0 ? Math.round((activeNet / activeRev) * 100) : 0;
  const activeMonthLabel = activePoint
    ? (isRtl ? activePoint.monthNameAr : activePoint.monthNameEn) || (activePoint as any).month || 'Month'
    : '';

  // SVG Chart Dimensions
  const svgWidth = 600;
  const svgHeight = 210;
  const paddingX = 35;
  const paddingY = 25;

  const pointsRev = trends.map((pt, i) => {
    const x = paddingX + (i / Math.max(1, trends.length - 1)) * (svgWidth - paddingX * 2);
    const rev = Number(pt.revenue || 0);
    const y = svgHeight - paddingY - (rev / maxVal) * (svgHeight - paddingY * 2);
    return { x, y, val: rev };
  });

  const pointsExp = trends.map((pt, i) => {
    const x = paddingX + (i / Math.max(1, trends.length - 1)) * (svgWidth - paddingX * 2);
    const exp = Number(pt.expenses || (pt as any).expense || 0);
    const y = svgHeight - paddingY - (exp / maxVal) * (svgHeight - paddingY * 2);
    return { x, y, val: exp };
  });

  const revPathStr = pointsRev.reduce(
    (acc, p, i) => (i === 0 ? `M ${p.x},${p.y}` : `${acc} L ${p.x},${p.y}`),
    ''
  );
  const expPathStr = pointsExp.reduce(
    (acc, p, i) => (i === 0 ? `M ${p.x},${p.y}` : `${acc} L ${p.x},${p.y}`),
    ''
  );
  const revAreaStr =
    pointsRev.length > 0
      ? `${revPathStr} L ${pointsRev[pointsRev.length - 1].x},${svgHeight - paddingY} L ${pointsRev[0].x},${svgHeight - paddingY} Z`
      : '';

  return (
    <Card className="border-border bg-card rounded-2xl shadow-xs hover:shadow-md transition-shadow">
      <CardHeader className="pb-4 border-b border-border bg-muted/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
            <BarChart3 className="w-4.5 h-4.5 text-primary" />
            <span>{t('Monthly Financial Performance', 'الأداء المالي الشهري')}</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('Revenue, expenses, and net profit trends across the past 6 months.', 'مقارنة شهرية للإيرادات والمصروفات وصافي الأرباح.')}
          </p>
        </div>

        {/* View Switcher Controls */}
        <div className="flex items-center gap-1 bg-muted p-1 rounded-xl border border-border/80">
          <button
            type="button"
            onClick={() => setActiveView('bars')}
            className={cn(
              'px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer',
              activeView === 'bars'
                ? 'bg-card text-foreground shadow-xs ring-1 ring-border'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('Bar Chart', 'أعمدة بيانية')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('line')}
            className={cn(
              'px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer',
              activeView === 'line'
                ? 'bg-card text-primary shadow-xs ring-1 ring-border'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{t('Line & Area', 'منحنى بياني')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('profit')}
            className={cn(
              'px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer',
              activeView === 'profit'
                ? 'bg-card text-foreground shadow-xs ring-1 ring-border'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <TrendingUp className="w-3.5 h-3.5 text-primary" />
            <span>{t('Net Margin', 'صافي الهامش')}</span>
          </button>
        </div>
      </CardHeader>

      <CardContent className="p-6 space-y-5">
        {/* Dynamic Tooltip Bar */}
        <div className="p-3.5 sm:p-4 rounded-xl bg-muted/40 border border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-xs font-bold text-foreground">
              {hoveredIdx !== null
                ? `${t('Month:', 'الشهر:')} ${activeMonthLabel}`
                : `${t('Latest Month:', 'الشهر الحالي:')} ${activeMonthLabel}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs font-mono">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-muted-foreground font-sans text-xs">{t('Revenue:', 'الإيراد:')}</span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatCurrency(activeRev, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
              <span className="text-muted-foreground font-sans text-xs">{t('Expenses:', 'المصروف:')}</span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400">
                {formatCurrency(activeExp, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
              </span>
            </div>

            <div className="flex items-center gap-1.5 border-l border-border pl-4 rtl:pl-0 rtl:pr-4 rtl:border-r">
              <span className="text-muted-foreground font-sans text-xs">{t('Net:', 'الصافي:')}</span>
              <span className={cn('font-black', activeNet >= 0 ? 'text-primary' : 'text-destructive')}>
                {formatCurrency(activeNet, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
              </span>
              <span className="text-[10px] font-sans font-bold px-1.5 py-0.2 rounded bg-muted text-foreground ml-1">
                {activeMargin}%
              </span>
            </div>
          </div>
        </div>

        {/* VIEW 1: DUAL VERTICAL BAR CHART */}
        {activeView === 'bars' && (
          <div className="space-y-3 pt-2">
            <div className="h-56 w-full flex items-end justify-between gap-2 sm:gap-4 px-2 pb-2 border-b border-border">
              {trends.map((pt, idx) => {
                const rev = Number(pt.revenue || 0);
                const exp = Number(pt.expenses || (pt as any).expense || 0);
                const revHeight = Math.max(4, Math.round((rev / maxVal) * 190));
                const expHeight = Math.max(4, Math.round((exp / maxVal) * 190));
                const monthName =
                  (isRtl ? pt.monthNameAr : pt.monthNameEn) || (pt as any).month || `M${idx + 1}`;
                const isHovered = hoveredIdx === idx;

                return (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                  >
                    {/* Bar Columns Container */}
                    <div className="w-full max-w-[50px] flex items-end justify-center gap-1 sm:gap-1.5 transition-all">
                      {/* Revenue Bar */}
                      <div
                        className={cn(
                          'w-1/2 rounded-t-md bg-emerald-500 transition-all duration-300 relative group-hover:brightness-110 shadow-xs',
                          isHovered && 'ring-2 ring-emerald-400'
                        )}
                        style={{ height: `${revHeight}px` }}
                      >
                        {isHovered && rev > 0 && (
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-card px-1 rounded shadow-xs border whitespace-nowrap">
                            {formatCurrency(rev, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                          </div>
                        )}
                      </div>

                      {/* Expense Bar */}
                      <div
                        className={cn(
                          'w-1/2 rounded-t-md bg-amber-500 transition-all duration-300 relative group-hover:brightness-110 shadow-xs',
                          isHovered && 'ring-2 ring-amber-400'
                        )}
                        style={{ height: `${expHeight}px` }}
                      />
                    </div>

                    {/* Month Label */}
                    <span
                      className={cn(
                        'text-[11px] font-bold mt-2.5 transition-colors',
                        isHovered ? 'text-primary font-black' : 'text-muted-foreground'
                      )}
                    >
                      {monthName}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Bar Chart Legend */}
            <div className="flex items-center justify-center gap-6 pt-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-emerald-500" />
                <span className="font-semibold text-foreground">{t('Revenue', 'الإيرادات')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-amber-500" />
                <span className="font-semibold text-foreground">{t('Expenses', 'المصروفات')}</span>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: SMOOTH LINE & AREA CHART */}
        {activeView === 'line' && (
          <div className="relative w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-56 overflow-visible cursor-pointer"
            >
              <defs>
                <linearGradient id="revAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0.25, 0.5, 0.75].map((pct, i) => (
                <line
                  key={i}
                  x1={paddingX}
                  y1={svgHeight - paddingY - pct * (svgHeight - paddingY * 2)}
                  x2={svgWidth - paddingX}
                  y2={svgHeight - paddingY - pct * (svgHeight - paddingY * 2)}
                  stroke="currentColor"
                  className="text-border/50"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
              ))}

              {/* Area Fill */}
              {revAreaStr && <path d={revAreaStr} fill="url(#revAreaGradient)" />}

              {/* Expense Line */}
              {expPathStr && (
                <path
                  d={expPathStr}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Revenue Line */}
              {revPathStr && (
                <path
                  d={revPathStr}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Interactive Nodes */}
              {pointsRev.map((p, i) => {
                const expP = pointsExp[i];
                const isHovered = hoveredIdx === i;
                const monthName =
                  (isRtl ? trends[i]?.monthNameAr : trends[i]?.monthNameEn) ||
                  (trends[i] as any)?.month ||
                  '';

                return (
                  <g
                    key={i}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    {isHovered && (
                      <line
                        x1={p.x}
                        y1={paddingY}
                        x2={p.x}
                        y2={svgHeight - paddingY}
                        stroke="#10b981"
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                    )}

                    {/* Expense Node */}
                    <circle
                      cx={expP.x}
                      cy={expP.y}
                      r={isHovered ? 6 : 4}
                      fill="#f59e0b"
                      className="transition-all"
                    />

                    {/* Revenue Node */}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 7 : 5}
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="2"
                      className="transition-all shadow-md"
                    />

                    {/* Month Label */}
                    <text
                      x={p.x}
                      y={svgHeight - 6}
                      textAnchor="middle"
                      className={cn(
                        'text-[11px] font-bold',
                        isHovered ? 'fill-primary font-black' : 'fill-muted-foreground'
                      )}
                    >
                      {monthName}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Line Chart Legend */}
            <div className="flex items-center justify-center gap-6 pt-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-3 h-0.5 bg-emerald-500 rounded-full" />
                <span className="font-semibold text-foreground">{t('Revenue', 'الإيرادات')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-0.5 bg-amber-500 rounded-full" />
                <span className="font-semibold text-foreground">{t('Expenses', 'المصروفات')}</span>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: MONTHLY NET PROFIT GRID */}
        {activeView === 'profit' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {trends.map((pt, idx) => {
              const rev = Number(pt.revenue || 0);
              const exp = Number(pt.expenses || (pt as any).expense || 0);
              const net = rev - exp;
              const margin = rev > 0 ? Math.round((net / rev) * 100) : 0;
              const label =
                (isRtl ? pt.monthNameAr : pt.monthNameEn) || (pt as any).month || 'Month';
              const isHovered = hoveredIdx === idx;

              return (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={cn(
                    'p-4 rounded-xl border border-border bg-card transition-all cursor-pointer flex flex-col justify-between space-y-2',
                    isHovered
                      ? 'border-primary shadow-xs bg-primary/5'
                      : 'hover:border-border/80'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">{label}</span>
                    <span
                      className={cn(
                        'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                        net >= 0
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200'
                      )}
                    >
                      {margin}%
                    </span>
                  </div>

                  <div
                    className={cn(
                      'text-lg font-black font-mono',
                      net >= 0 ? 'text-primary' : 'text-destructive'
                    )}
                  >
                    {formatCurrency(net, 'SAR', isRtl ? 'ar-SA' : 'en-US')}
                  </div>

                  <div className="text-[11px] text-muted-foreground flex items-center justify-between border-t border-border/60 pt-2 font-mono">
                    <span>{t('Rev', 'إيراد')} {formatCurrency(rev, 'SAR', isRtl ? 'ar-SA' : 'en-US')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
