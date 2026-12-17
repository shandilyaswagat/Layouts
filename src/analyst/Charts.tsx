import { useIsDark } from "../lib/theme";
import { useEffect, useRef } from "react";
import { init, use, graphic, type EChartsCoreOption } from "echarts/core";
import { LineChart, BarChart, PieChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { money, months, regions } from "./data.ts";
use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  CanvasRenderer,
]);
// Keep region colors consistent across views, independent of the UI accent.
export function useChartPalette() {
  return useIsDark()
    ? { colors: ["#77b3df", "#e29b76", "#69bea7", "#bc99ce"], axis: "#b0afa9", line: "#41413f" }
    : { colors: ["#397baf", "#b3643d", "#388575", "#89619c"], axis: "#696862", line: "#e9e9e7" };
}
function fill(color: string) {
  return new graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: color + "41" },
    { offset: 1, color: color + "02" },
  ]);
}
export function Chart({
  option,
  click,
  label,
}: {
  option: EChartsCoreOption;
  click?: (i: number) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    let chart: ReturnType<typeof init> | undefined;
    // A draft stays mounted while the user visits other reports.
    const observer = new ResizeObserver(([entry]) => {
      if (!entry.contentRect.width || !entry.contentRect.height) return;
      if (chart) {
        chart.resize();
        return;
      }
      chart = init(el);
      chart.setOption({
        animation: false,
        textStyle: { fontFamily: "Work Sans Variable, sans-serif" },
        ...option,
      });
      if (click) chart.on("click", (p) => click(p.dataIndex));
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      chart?.dispose();
    };
  }, [option, click]);
  return (
    <div ref={ref} className="h-full w-full" role="img" aria-label={label} />
  );
}
export function Spark({ data, index }: { data: number[]; index: number }) {
  const { colors } = useChartPalette();
  const color = colors[index];
  return (
    <div className="spark">
      <Chart
        label="Period trend"
        option={{
          grid: { left: 1, right: 1, bottom: 0, top: 4 },
          xAxis: { type: "category", show: false, boundaryGap: false },
          yAxis: { show: false, scale: true },
          series: [
            {
              type: "line",
              smooth: 0.32,
              data,
              symbol: "none",
              lineStyle: { color, width: 2 },
              areaStyle: { color: fill(color) },
              silent: true,
            },
          ],
        }}
      />
    </div>
  );
}
const tip = {
  backgroundColor: "#202124",
  borderWidth: 0,
  textStyle: { color: "white", fontSize: 13 },
  confine: true,
};
export function Trend({
  current,
  prior,
  month,
  bar,
  compare,
  choose,
}: {
  current: number[];
  prior: number[];
  month: number;
  bar: boolean;
  compare: boolean;
  choose: (n: number) => void;
}) {
  const { colors, axis, line } = useChartPalette();
  const format = (x: number) =>
    x >= 100000
      ? "$" + +(x / 100000).toFixed(1) + "k"
      : "$" + (x / 100).toLocaleString();
  const labels =
    month < 0 ? months : current.map((_, i) => months[month] + " " + (i + 1));
  return (
    <Chart
      label="Sales over time in dollars"
      click={month < 0 ? choose : undefined}
      option={{
        grid: { left: 54, right: 18, top: 17, bottom: 31 },
        tooltip: {
          ...tip,
          trigger: "axis",
          valueFormatter: money,
          axisPointer: {
            type: "line",
            lineStyle: { color: "#aaa", type: "dashed" },
          },
        },
        xAxis: {
          type: "category",
          data: labels,
          boundaryGap: bar,
          axisTick: { show: false },
          axisLine: { show: false },
          axisLabel: { margin: 15, color: axis, hideOverlap: true },
        },
        yAxis: {
          type: "value",
          splitNumber: 4,
          axisLabel: { formatter: format, color: axis, margin: 12 },
          splitLine: { lineStyle: { color: line, type: "dashed" } },
        },
        series: [
          {
            name: "2026",
            data: current,
            type: bar ? "bar" : "line",
            barMaxWidth: 32,
            itemStyle: { color: colors[0], borderRadius: [4, 4, 0, 0] },
            showSymbol: false,
            symbol: "circle",
            symbolSize: 9,
            smooth: 0.31,
            lineStyle: { width: 3 },
            areaStyle: { color: fill(colors[0]) },
          },
          ...(compare
            ? [
                {
                  name: "2025",
                  type: "line",
                  data: prior,
                  showSymbol: false,
                  smooth: 0.31,
                  itemStyle: { color: axis },
                  lineStyle: { width: 2, type: "dashed" },
                },
              ]
            : []),
        ],
      }}
    />
  );
}
export function Ring({
  values,
  total,
  choose,
}: {
  values: number[];
  total: number;
  choose: (r: string) => void;
}) {
  const { colors } = useChartPalette();
  return (
    <div className="donut">
      <Chart
        label="Regional shares of sales"
        click={(i) => choose(regions[i])}
        option={{
          tooltip: { ...tip, valueFormatter: money },
          color: colors,
          series: [
            {
              type: "pie",
              radius: ["73%", "96%"],
              padAngle: 2,
              label: { show: false },
              emphasis: { scaleSize: 3 },
              data: values.map((value, i) => ({ value, name: regions[i] })),
            },
          ],
        }}
      />
      <div className="center">
        <span>Total sales</span>
        <strong>
          {total >= 1000000
            ? "$" + (total / 100000).toFixed(1) + "k"
            : money(total)}
        </strong>
      </div>
    </div>
  );
}
