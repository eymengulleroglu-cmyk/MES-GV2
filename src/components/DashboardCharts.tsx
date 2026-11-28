import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

export interface ChartProps {
  kind: "produced" | "status" | "oee" | "downtime";
  data: any[];
}

const tooltipStyle = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  color: "var(--text)",
  borderRadius: "12px",
  boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
};

export default function DashboardChart({ kind, data }: ChartProps) {
  if (kind === "produced") {
    return (
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
            <defs>
              <linearGradient id="prodGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.95} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.35} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              contentStyle={tooltipStyle}
              itemStyle={{ color: "var(--text)" }}
              labelStyle={{ color: "var(--accent)", fontWeight: 600 }}
            />
            <Bar dataKey="adet" name="Üretilen" fill="url(#prodGrad)" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (kind === "status") {
    const colors = ["#94a3b8", "#84cc16", "#22c55e", "#ef4444"];
    return (
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="adet" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">
              {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: "var(--text-muted)" }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (kind === "oee") {
    return (
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="machine" stroke="var(--text-muted)" fontSize={10} tickLine={false} axisLine={false} />
            <YAxis domain={[0, 100]} stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} unit="%" />
            <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`%${v}`, "OEE"]} />
            <Bar dataKey="oee" name="OEE" radius={[6, 6, 0, 0]}>
              {data.map((d, i) => <Cell key={i} fill={d.oee >= 75 ? "#22c55e" : d.oee >= 60 ? "#eab308" : "#ef4444"} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 8, left: 70, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
          <XAxis type="number" stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" stroke="var(--text-muted)" fontSize={10} tickLine={false} axisLine={false} width={130} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${v} dk`, "Süre"]} />
          <Bar dataKey="value" name="Dakika" radius={[0, 6, 6, 0]}>
            {data.map((_, i) => <Cell key={i} fill={i === 0 ? "#ef4444" : "#f59e0b"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
