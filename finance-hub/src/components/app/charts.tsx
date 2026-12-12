"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend, Cell, ReferenceLine } from "recharts";
import { formatBRL } from "@/lib/finance/money";
import { formatMonthLabel } from "@/lib/finance/dates";

const axis = { stroke: "var(--muted-foreground)", fontSize: 11, tickLine: false, axisLine: false } as const;
const compact = (cents: number) => {
  const v = cents / 100;
  if (Math.abs(v) >= 1000) return `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
};

function TooltipBox({ active, payload, label, labelFormatter }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string; dataKey: string }>; label?: string; labelFormatter?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium">{labelFormatter ? labelFormatter(String(label)) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 tabular">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto pl-3 font-medium">{formatBRL(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

const monthTick = (m: string) => formatMonthLabel(m, "short");

/** Barras agrupadas por mês (ex.: receitas x despesas, fixas x variáveis). */
export function MonthlyBars({ data, series, stacked = false, height = 260 }: { data: Array<Record<string, number | string | boolean>>; series: Array<{ key: string; name: string; color: string }>; stacked?: boolean; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} barGap={2} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="month" tickFormatter={monthTick} {...axis} />
        <YAxis tickFormatter={compact} width={52} {...axis} />
        <Tooltip content={<TooltipBox labelFormatter={(l) => formatMonthLabel(l)} />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.name}
            fill={s.color}
            stackId={stacked ? "a" : undefined}
            radius={stacked ? (i === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]) : [4, 4, 0, 0]}
            maxBarSize={22}
            stroke={stacked ? "var(--card)" : undefined}
            strokeWidth={stacked ? 2 : 0}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BalanceLine({ data, height = 240, name = "Saldo no fim do mês" }: { data: Array<{ month: string; balance: number }>; height?: number; name?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="month" tickFormatter={monthTick} {...axis} />
        <YAxis tickFormatter={compact} width={52} {...axis} />
        <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
        <Tooltip content={<TooltipBox labelFormatter={(l) => formatMonthLabel(l)} />} />
        <Line type="monotone" dataKey="balance" name={name} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "var(--card)", fill: "var(--series-1)" }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Barras horizontais: uma cor (magnitude). Melhor que pizza para comparar categorias. */
export function CategoryBars({ data, height }: { data: Array<{ name: string; value: number; planned?: number }>; height?: number }) {
  const h = height ?? Math.max(160, data.length * 34 + 20);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barGap={2}>
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis type="number" tickFormatter={compact} {...axis} />
        <YAxis type="category" dataKey="name" width={130} {...axis} tick={{ fill: "var(--foreground)", fontSize: 12 }} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} />
        {data.some((d) => d.planned !== undefined) ? <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} /> : null}
        {data.some((d) => d.planned !== undefined) ? <Bar dataKey="planned" name="Planejado" fill="var(--series-muted)" radius={[0, 4, 4, 0]} maxBarSize={12} /> : null}
        <Bar dataKey="value" name="Realizado + comprometido" fill="var(--series-1)" radius={[0, 4, 4, 0]} maxBarSize={12}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.planned !== undefined && d.planned > 0 && d.value > d.planned ? "var(--negative)" : "var(--series-1)"} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/**
 * Projeção de caixa: saldo total e saldo livre (após aportes). Com cenário, as linhas do
 * cenário aparecem tracejadas na mesma cor — a cor segue a grandeza, o traço indica "simulado".
 */
export function ProjectionLines({
  data,
  withScenario,
  height = 280,
}: {
  data: Array<{ month: string; balance: number; free: number; sBalance?: number; sFree?: number }>;
  withScenario: boolean;
  height?: number;
}) {
  const dot = (color: string) => ({ r: 3, strokeWidth: 2, stroke: "var(--card)", fill: color });
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="month" tickFormatter={monthTick} {...axis} />
        <YAxis tickFormatter={compact} width={52} {...axis} />
        <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
        <Tooltip content={<TooltipBox labelFormatter={(l) => formatMonthLabel(l)} />} />
        <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12 }} />
        <Line type="monotone" dataKey="balance" name="Saldo total" stroke="var(--series-1)" strokeWidth={2} dot={dot("var(--series-1)")} activeDot={{ r: 5 }} />
        <Line type="monotone" dataKey="free" name="Livre (após aportes)" stroke="var(--series-2)" strokeWidth={2} dot={dot("var(--series-2)")} activeDot={{ r: 5 }} />
        {withScenario ? (
          <>
            <Line isAnimationActive={false} type="monotone" dataKey="sBalance" name="Saldo total — cenário" stroke="var(--series-1)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 5 }} />
            <Line isAnimationActive={false} type="monotone" dataKey="sFree" name="Livre — cenário" stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 5 }} />
          </>
        ) : null}
      </LineChart>
    </ResponsiveContainer>
  );
}
