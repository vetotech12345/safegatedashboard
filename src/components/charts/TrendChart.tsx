import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/feedback/States'
import { formatNumber } from '@/utils/format'

export interface TrendPoint {
  /** Axis label, e.g. "04 Nov" */
  label: string
  value: number
}

type Slot = 1 | 2 | 3 | 4 | 5 | 6

const axisTick = { fill: 'var(--muted-foreground)', fontSize: 11 }

/** Clean ticks: full numbers under 10,000, compact above. */
function tickFormat(v: number) {
  return v >= 10_000 ? `${Math.round(v / 1000)}K` : formatNumber(v)
}

interface TooltipPayloadItem {
  value?: number | string
}

/** Value leads, label follows; keyed with a short line in the series color. */
function TrendTooltip({
  active,
  payload,
  label,
  valueLabel,
  color,
}: {
  active?: boolean
  payload?: readonly TooltipPayloadItem[]
  label?: string | number
  valueLabel: string
  color: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <span className="h-0.5 w-3 rounded-full" style={{ background: color }} aria-hidden />
        <span className="tabular text-sm font-semibold text-heading">{formatNumber(Number(payload[0].value))}</span>
        <span className="text-muted-foreground">{valueLabel}</span>
      </div>
    </div>
  )
}

/**
 * One series over time. `area` = 2px line + 10% wash with a crosshair tooltip;
 * `column` = columns ≤ 24px with 4px rounded tops on a single baseline.
 * Single series: no legend box (the card title names it).
 */
export function TrendChart({
  data,
  kind = 'area',
  valueLabel,
  slot = 1,
  height = 260,
  emptyText = 'No activity in this period.',
  yAxisWidth = 44,
}: {
  data: TrendPoint[]
  kind?: 'area' | 'column'
  valueLabel: string
  slot?: Slot
  height?: number
  emptyText?: string
  /** Wider for amounts such as 4,602 (default fits counts). */
  yAxisWidth?: number
}) {
  const color = `var(--chart-${slot})`
  if (!data.length || data.every((d) => d.value === 0)) {
    return <EmptyState title={emptyText} className="py-10" />
  }
  const common = {
    data,
    margin: { top: 8, right: 8, bottom: 0, left: -12 },
    accessibilityLayer: true,
  }
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeWidth={1} />
      <XAxis
        dataKey="label"
        tick={axisTick}
        tickLine={false}
        axisLine={{ stroke: 'var(--chart-axis)' }}
        interval="preserveStartEnd"
        minTickGap={16}
      />
      <YAxis
        tick={axisTick}
        tickLine={false}
        axisLine={false}
        allowDecimals={false}
        width={yAxisWidth}
        tickFormatter={tickFormat}
      />
    </>
  )
  return (
    <ResponsiveContainer width="100%" height={height}>
      {kind === 'column' ? (
        <BarChart {...common}>
          {axes}
          <Tooltip
            cursor={{ fill: 'var(--surface-muted)' }}
            content={(p) => (
              <TrendTooltip
                active={p.active}
                payload={p.payload as readonly TooltipPayloadItem[]}
                label={p.label as string}
                valueLabel={valueLabel}
                color={color}
              />
            )}
          />
          <Bar dataKey="value" name={valueLabel} fill={color} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      ) : (
        <AreaChart {...common}>
          {axes}
          <Tooltip
            cursor={{ stroke: 'var(--chart-axis)', strokeWidth: 1 }}
            content={(p) => (
              <TrendTooltip
                active={p.active}
                payload={p.payload as readonly TooltipPayloadItem[]}
                label={p.label as string}
                valueLabel={valueLabel}
                color={color}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="value"
            name={valueLabel}
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.1}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)', fill: color }}
            isAnimationActive={false}
          />
        </AreaChart>
      )}
    </ResponsiveContainer>
  )
}
