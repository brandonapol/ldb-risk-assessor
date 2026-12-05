import { esc, pct, shortDate } from "./format";
import type { Contribution, DayPoint } from "./model";

export type CurveGeometry = {
  readonly svg: string;
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  readonly labels: readonly string[];
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
};

const W = 520;
const H = 290;
const M = { top: 14, right: 44, bottom: 30, left: 40 };

export const curveChart = (curve: readonly DayPoint[], startLabel: string): CurveGeometry => {
  const innerW = W - M.left - M.right;
  const innerH = H - M.top - M.bottom;
  const points = [
    { label: startLabel, mid: 1, lo: 1, hi: 1 },
    ...curve.map((p) => ({
      label: `End of ${shortDate(p.date)}`,
      mid: 1 - p.pOut,
      lo: 1 - p.hi,
      hi: 1 - p.lo,
    })),
  ];
  const n = points.length;
  const x = (i: number): number => M.left + (n > 1 ? (i / (n - 1)) * innerW : 0);
  const y = (v: number): number => M.top + (1 - v) * innerH;
  const xs = points.map((_, i) => x(i));
  const ys = points.map((p) => y(p.mid));
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.mid).toFixed(1)}`).join("");
  const band =
    points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.hi).toFixed(1)}`).join("") +
    points
      .map((p, i) => ({ p, i }))
      .reverse()
      .map(({ p, i }) => `L${x(i).toFixed(1)},${y(p.lo).toFixed(1)}`)
      .join("") +
    "Z";
  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map(
      (v) =>
        `<line class="grid" x1="${M.left}" x2="${W - M.right}" y1="${y(v)}" y2="${y(v)}"/>` +
        `<text x="${M.left - 8}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`,
    )
    .join("");
  const tickEvery = Math.max(1, Math.ceil((n - 1) / 4));
  const tickIdx = points.map((_, i) => i).filter((i) => i > 0 && (n - 1 - i) % tickEvery === 0);
  const ticks = tickIdx
    .map((i) => {
      const d = curve[i - 1]?.date;
      return d ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(shortDate(d))}</text>` : "";
    })
    .join("");
  const last = points[n - 1];
  const endLabel =
    last && n > 1
      ? `<text class="value" x="${x(n - 1) + 8}" y="${y(last.mid) + 4}">${pct(last.mid)}</text>`
      : "";
  const body =
    n > 1
      ? `<path class="band" d="${band}"/><path class="line" d="${path}"/>${endLabel}`
      : `<text class="empty" x="${W / 2}" y="${H / 2}" text-anchor="middle">No days left to plot</text>`;
  const svg =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chance of still being in the game, by day">` +
    `${grid}${ticks}${body}` +
    `<line class="cross" x1="0" x2="0" y1="${M.top}" y2="${H - M.bottom}" visibility="hidden"/>` +
    `<circle class="dot" r="5" visibility="hidden"/>` +
    `<rect class="hit" x="${M.left}" y="${M.top}" width="${innerW}" height="${innerH}"/>` +
    `</svg>`;
  return {
    svg,
    xs,
    ys,
    labels: points.map((p) => `${p.label}: ${pct(p.mid)} still in (80% range ${pct(p.lo)} to ${pct(p.hi)})`),
    top: M.top,
    bottom: H - M.bottom,
    width: W,
  };
};

export const barChart = (contributions: readonly Contribution[]): string => {
  const rows = contributions;
  const rowH = 40;
  const height = Math.max(rows.length * rowH + 6, 60);
  const labelPad = 52;
  const max = Math.max(...rows.map((r) => r.pFirst), 1e-9);
  const barW = (v: number): number => Math.max(2, (v / max) * (W - labelPad));
  const body = rows
    .map((r, i) => {
      const top = i * rowH;
      const w = barW(r.pFirst);
      return (
        `<g data-tip="${esc(`${r.label}: ${pct(r.pFirst)} chance this is what knocks you out`)}">` +
        `<rect class="hit" x="0" y="${top}" width="${W}" height="${rowH}"/>` +
        `<text class="cat" x="0" y="${top + 14}">${esc(r.label)}</text>` +
        `<path class="bar" d="M0,${top + 20}h${(w - 4).toFixed(1)}a4,4 0 0 1 4,4v4a4,4 0 0 1 -4,4h-${(w - 4).toFixed(1)}z"/>` +
        `<text class="value" x="${(w + 8).toFixed(1)}" y="${top + 31}">${pct(r.pFirst)}</text>` +
        `</g>`
      );
    })
    .join("");
  return rows.length
    ? `<svg viewBox="0 0 ${W} ${height}" role="img" aria-label="Chance each source knocks you out first">${body}</svg>`
    : `<svg viewBox="0 0 ${W} 60"><text class="empty" x="0" y="30">Nothing can get you. Suspicious.</text></svg>`;
};
