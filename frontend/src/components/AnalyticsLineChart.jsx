import { useId, useMemo, useState } from "react";

const CHART_WIDTH = 760;
const CHART_HEIGHT = 320;
const MARGIN = { top: 24, right: 24, bottom: 52, left: 72 };
const PLOT_WIDTH = CHART_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;
const Y_INTERVALS = 4;

const currencyFormatter = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	maximumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	notation: "compact",
	maximumFractionDigits: 1,
});

const dayFormatter = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
});

const fullDateFormatter = new Intl.DateTimeFormat("en-US", {
	year: "numeric",
	month: "long",
	day: "numeric",
});

function parseDate(value) {
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

	if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
		const [year, month, day] = value.split("-").map(Number);
		const localDate = new Date(year, month - 1, day);
		return Number.isNaN(localDate.getTime()) ? null : localDate;
	}

	try {
		const parsed = new Date(value);
		return Number.isNaN(parsed.getTime()) ? null : parsed;
	} catch {
		return null;
	}
}

function formatDate(value, index, long = false) {
	if (value === undefined || value === null || value === "") return `Day ${index + 1}`;

	const parsed = parseDate(value);
	if (!parsed) return String(value);
	return (long ? fullDateFormatter : dayFormatter).format(parsed);
}

function formatCurrency(value, compact = false) {
	if (compact || Math.abs(value) >= 1000) return compactCurrencyFormatter.format(value);
	return currencyFormatter.format(value);
}

function toFiniteNumber(value) {
	if (
		value === null
		|| value === undefined
		|| typeof value === "boolean"
		|| (typeof value === "string" && value.trim() === "")
	) return null;

	const number = Number(value);
	return Number.isFinite(number) ? number : null;
}

function niceNumber(value, round) {
	if (!Number.isFinite(value) || value <= 0) return 1;

	const exponent = Math.floor(Math.log10(value));
	const fraction = value / (10 ** exponent);
	let niceFraction;

	if (round) {
		if (fraction < 1.5) niceFraction = 1;
		else if (fraction < 3) niceFraction = 2;
		else if (fraction < 7) niceFraction = 5;
		else niceFraction = 10;
	} else if (fraction <= 1) niceFraction = 1;
	else if (fraction <= 2) niceFraction = 2;
	else if (fraction <= 5) niceFraction = 5;
	else niceFraction = 10;

	return niceFraction * (10 ** exponent);
}

function createScale(values) {
	const rawMin = Math.min(0, ...values);
	const rawMax = Math.max(0, ...values);

	if (rawMin === rawMax) {
		return { min: 0, max: 1, step: 0.25 };
	}

	const range = niceNumber(rawMax - rawMin, false);
	const step = niceNumber(range / Y_INTERVALS, true);
	const min = Math.floor(rawMin / step) * step;
	const max = Math.ceil(rawMax / step) * step;

	return { min, max: max === min ? min + step : max, step };
}

function getXAxisIndexes(length, maximumTicks = 6) {
	if (length <= maximumTicks) return Array.from({ length }, (_, index) => index);

	const indexes = new Set([0, length - 1]);
	const interval = (length - 1) / (maximumTicks - 1);

	for (let index = 1; index < maximumTicks - 1; index += 1) {
		indexes.add(Math.round(index * interval));
	}

	return Array.from(indexes).sort((a, b) => a - b);
}

function AnalyticsLineChart({
	data = [],
	title = "Daily revenue",
	description = "Revenue from completed orders by day.",
}) {
	const reactId = useId();
	const chartId = `analytics-line-chart-${reactId.replace(/:/g, "")}`;
	const [activeIndex, setActiveIndex] = useState(null);
	const points = useMemo(() => {
		if (!Array.isArray(data)) return [];

		return data.reduce((validPoints, record, index) => {
			const revenue = toFiniteNumber(record?.revenue);
			if (revenue === null) return validPoints;

			const sales = toFiniteNumber(record?.sales);
			validPoints.push({
				key: `${String(record?.date ?? "day")}-${index}`,
				label: formatDate(record?.date, index),
				fullLabel: formatDate(record?.date, index, true),
				revenue,
				sales: sales !== null && sales >= 0 ? sales : null,
			});

			return validPoints;
		}, []);
	}, [data]);

	const totalRevenue = points.reduce((total, point) => total + point.revenue, 0);
	const totalSales = points.reduce((total, point) => total + (point.sales ?? 0), 0);
	const hasSales = points.some((point) => point.sales !== null);

	if (points.length === 0) {
		return (
			<figure
				className="analytics-line-chart analytics-line-chart--empty"
				aria-labelledby={`${chartId}-title`}
				aria-describedby={`${chartId}-description`}
			>
				<figcaption className="analytics-line-chart__header">
					<div className="analytics-line-chart__heading">
						<p className="analytics-line-chart__eyebrow">Revenue / Daily</p>
						<h3 id={`${chartId}-title`}>{title}</h3>
						<p id={`${chartId}-description`}>{description}</p>
					</div>
				</figcaption>
				<div className="analytics-line-chart__empty-state" role="status">
					<span className="analytics-line-chart__empty-mark" aria-hidden="true">—</span>
					<strong>No revenue data yet</strong>
					<span>Completed orders will appear here.</span>
				</div>
			</figure>
		);
	}

	const scale = createScale(points.map((point) => point.revenue));
	const yRange = scale.max - scale.min;
	const xPosition = (index) => (
		points.length === 1
			? MARGIN.left + (PLOT_WIDTH / 2)
			: MARGIN.left + ((index / (points.length - 1)) * PLOT_WIDTH)
	);
	const yPosition = (value) => MARGIN.top + (((scale.max - value) / yRange) * PLOT_HEIGHT);
	const baselineY = yPosition(Math.min(scale.max, Math.max(scale.min, 0)));
	const chartPoints = points.map((point, index) => ({
		...point,
		x: xPosition(index),
		y: yPosition(point.revenue),
	}));
	const linePath = chartPoints.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
	const areaPath = points.length > 1
		? `M ${chartPoints[0].x} ${baselineY} L ${chartPoints.map((point) => `${point.x} ${point.y}`).join(" L ")} L ${chartPoints.at(-1).x} ${baselineY} Z`
		: "";
	const yTicks = [];
	for (let value = scale.min; value <= scale.max + (scale.step / 100); value += scale.step) {
		yTicks.push(Number(value.toPrecision(12)));
	}
	const xTickIndexes = getXAxisIndexes(points.length);
	const activePoint = activeIndex === null ? null : chartPoints[activeIndex];
	const tooltipWidth = 176;
	const tooltipHeight = hasSales ? 68 : 50;
	const tooltipX = activePoint
		? Math.min(
			Math.max(activePoint.x - (tooltipWidth / 2), MARGIN.left),
			CHART_WIDTH - MARGIN.right - tooltipWidth,
		)
		: 0;
	const tooltipY = activePoint
		? (activePoint.y - tooltipHeight - 12 >= MARGIN.top
			? activePoint.y - tooltipHeight - 12
			: activePoint.y + 12)
		: 0;

	return (
		<figure
			className="analytics-line-chart"
			aria-labelledby={`${chartId}-title`}
			aria-describedby={`${chartId}-description`}
		>
			<figcaption className="analytics-line-chart__header">
				<div className="analytics-line-chart__heading">
					<p className="analytics-line-chart__eyebrow">Revenue / Daily</p>
					<h3 id={`${chartId}-title`}>{title}</h3>
					<p id={`${chartId}-description`}>{description}</p>
				</div>
				<div className="analytics-line-chart__summary" aria-label={`Total revenue ${formatCurrency(totalRevenue)}${hasSales ? ` from ${totalSales} sales` : ""}`}>
					<span>Period total</span>
					<strong>{formatCurrency(totalRevenue)}</strong>
					{hasSales && <small>{totalSales.toLocaleString("en-US")} sales</small>}
				</div>
			</figcaption>

			<div className="analytics-line-chart__plot" style={{ overflowX: "auto" }}>
				<svg
					className="analytics-line-chart__svg"
					viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
					style={{ display: "block", width: "100%", height: "auto", minWidth: "32rem" }}
					role="img"
					aria-labelledby={`${chartId}-svg-title ${chartId}-svg-description`}
				>
					<title id={`${chartId}-svg-title`}>{title}</title>
					<desc id={`${chartId}-svg-description`}>
						{`${points.length} daily revenue ${points.length === 1 ? "point" : "points"}, totaling ${formatCurrency(totalRevenue)}.`}
					</desc>
					<defs>
						<linearGradient id={`${chartId}-fill`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="var(--cobalt, #f36b21)" stopOpacity="0.2" />
							<stop offset="100%" stopColor="var(--cobalt, #f36b21)" stopOpacity="0" />
						</linearGradient>
					</defs>

					<g className="analytics-line-chart__grid" aria-hidden="true">
						{yTicks.map((value) => {
							const y = yPosition(value);
							return (
								<g key={value}>
									<line
										x1={MARGIN.left}
										x2={CHART_WIDTH - MARGIN.right}
										y1={y}
										y2={y}
										stroke="var(--line, #dededb)"
										strokeDasharray={value === 0 ? undefined : "3 5"}
										vectorEffect="non-scaling-stroke"
									/>
									<text
										className="analytics-line-chart__axis-label"
										x={MARGIN.left - 12}
										y={y}
										textAnchor="end"
										dominantBaseline="middle"
										fill="var(--ink-faint, #989898)"
										fontSize="11"
									>
										{formatCurrency(value, true)}
									</text>
								</g>
							);
						})}
					</g>

					{xTickIndexes.map((index) => (
						<text
							key={chartPoints[index].key}
							className="analytics-line-chart__axis-label analytics-line-chart__axis-label--x"
							x={chartPoints[index].x}
							y={CHART_HEIGHT - 17}
							textAnchor="middle"
							fill="var(--ink-faint, #989898)"
							fontSize="11"
						>
							{chartPoints[index].label}
						</text>
					))}

					{areaPath && (
						<path
							className="analytics-line-chart__area"
							d={areaPath}
							fill={`url(#${chartId}-fill)`}
							aria-hidden="true"
						/>
					)}
					<path
						className="analytics-line-chart__line"
						d={linePath}
						fill="none"
						stroke="var(--cobalt, #f36b21)"
						strokeWidth="3"
						strokeLinecap="round"
						strokeLinejoin="round"
						vectorEffect="non-scaling-stroke"
						aria-hidden="true"
					/>

					{chartPoints.map((point, index) => {
						const pointLabel = `${point.fullLabel}: ${formatCurrency(point.revenue)} revenue${point.sales !== null ? ` from ${point.sales} sales` : ""}`;
						return (
							<g
								key={point.key}
								className="analytics-line-chart__point"
								role="img"
								aria-label={pointLabel}
								tabIndex="0"
								onMouseEnter={() => setActiveIndex(index)}
								onMouseLeave={() => setActiveIndex(null)}
								onFocus={() => setActiveIndex(index)}
								onBlur={() => setActiveIndex(null)}
							>
								<title>{pointLabel}</title>
								<circle cx={point.x} cy={point.y} r="15" fill="transparent" />
								<circle
									cx={point.x}
									cy={point.y}
									r={activeIndex === index ? 6 : 4}
									fill="var(--paper, #ffffff)"
									stroke="var(--cobalt, #f36b21)"
									strokeWidth="3"
									vectorEffect="non-scaling-stroke"
								/>
							</g>
						);
					})}

					{activePoint && (
						<g
							className="analytics-line-chart__tooltip"
							transform={`translate(${tooltipX} ${tooltipY})`}
							aria-hidden="true"
							pointerEvents="none"
						>
							<rect width={tooltipWidth} height={tooltipHeight} rx="2" fill="var(--ink, #111111)" />
							<text x="12" y="19" fill="var(--paper, #ffffff)" fontSize="10">
								{activePoint.fullLabel}
							</text>
							<text x="12" y="39" fill="var(--coral, #ff914d)" fontSize="14" fontWeight="700">
								{formatCurrency(activePoint.revenue)}
							</text>
							{activePoint.sales !== null && (
								<text x="12" y="57" fill="var(--paper, #ffffff)" opacity="0.68" fontSize="10">
									{`${activePoint.sales.toLocaleString("en-US")} sales`}
								</text>
							)}
						</g>
					)}
				</svg>
			</div>
		</figure>
	);
}

export default AnalyticsLineChart;
