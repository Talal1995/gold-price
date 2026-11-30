import { useId } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  usePlotArea,
  useXAxisScale,
  useYAxisScale,
} from 'recharts';
import { formatCurrency, formatTimestamp } from '../utils/format';

function ChartTooltip({ active, payload, range, currency, chartType }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip__time">{formatTimestamp(point.time, range)}</div>
      {chartType === 'candles' ? (
        <dl className="chart-tooltip__ohlc">
          <div><dt>O</dt><dd>{formatCurrency(point.open, currency)}</dd></div>
          <div><dt>H</dt><dd>{formatCurrency(point.high, currency)}</dd></div>
          <div><dt>L</dt><dd>{formatCurrency(point.low, currency)}</dd></div>
          <div><dt>C</dt><dd>{formatCurrency(point.close, currency)}</dd></div>
        </dl>
      ) : (
        <div className="chart-tooltip__price">{formatCurrency(point.price, currency)}</div>
      )}
    </div>
  );
}

function CandlestickLayer({ candles }) {
  const xScale = useXAxisScale();
  const yScale = useYAxisScale();
  const plotArea = usePlotArea();

  if (!xScale || !yScale || !plotArea) return null;

  const candleWidth = Math.max(1, Math.min(12, (plotArea.width / candles.length) * 0.65));

  return (
    <g className="candlestick-layer" pointerEvents="none">
      {candles.map((candle) => {
        const x = xScale(candle.time);
        const high = yScale(candle.high);
        const low = yScale(candle.low);
        const open = yScale(candle.open);
        const close = yScale(candle.close);

        if (![x, high, low, open, close].every(Number.isFinite)) return null;

        const rising = candle.close >= candle.open;
        const color = rising ? '#197451' : '#bd4a4a';
        const bodyTop = Math.min(open, close);
        const bodyHeight = Math.max(Math.abs(close - open), 1.5);

        return (
          <g key={candle.time} className={rising ? 'candlestick candlestick--up' : 'candlestick candlestick--down'}>
            <line
              x1={x}
              x2={x}
              y1={high}
              y2={low}
              stroke={color}
              strokeWidth={1.2}
            />
            <rect
              x={x - candleWidth / 2}
              y={bodyTop}
              width={candleWidth}
              height={bodyHeight}
              fill={color}
              stroke={color}
              strokeWidth={0.75}
            />
          </g>
        );
      })}
    </g>
  );
}

function ChartTypeToggle({ chartType, onChartTypeChange }) {
  return (
    <div className="chart-type-control">
      <div className="chart-type-toggle" role="group" aria-label="Chart type">
        <button
          type="button"
          className={`chart-type-button${chartType === 'line' ? ' active' : ''}`}
          aria-pressed={chartType === 'line'}
          onClick={() => onChartTypeChange?.('line')}
        >
          Line
        </button>
        <button
          type="button"
          className={`chart-type-button${chartType === 'candles' ? ' active' : ''}`}
          aria-pressed={chartType === 'candles'}
          onClick={() => onChartTypeChange?.('candles')}
        >
          Candles
        </button>
      </div>
    </div>
  );
}

export default function PriceChart({
  points,
  candles = [],
  range,
  currency,
  loading,
  error,
  candlesLoading = false,
  candlesError = null,
  chartType = 'line',
  onChartTypeChange,
}) {
  const gradientId = `price-gradient-${useId().replaceAll(':', '')}`;
  const chartData = chartType === 'candles' ? candles : points;
  const status = error
    ? `Unable to load chart data. ${error}`
    : loading || (chartType === 'candles' && candlesLoading)
      ? 'Loading chart…'
      : chartType === 'candles' && candlesError
        ? `Unable to load candlestick data. ${candlesError}`
        : !chartData?.length
          ? chartType === 'candles'
            ? 'No candlestick data available for this range.'
            : 'No chart data available for this range.'
          : null;

  if (status) {
    return (
      <>
        <ChartTypeToggle chartType={chartType} onChartTypeChange={onChartTypeChange} />
        <div className={`chart-status${error || (chartType === 'candles' && candlesError) ? ' chart-status--error' : ''}`}>
          {status}
        </div>
      </>
    );
  }

  const bounds = chartType === 'candles'
    ? chartData.flatMap((candle) => [candle.low, candle.high])
    : chartData.map((point) => point.price);
  const min = Math.min(...bounds);
  const max = Math.max(...bounds);
  const padding = max === min
    ? Math.max(Math.abs(max) * 0.02, Number.EPSILON)
    : (max - min) * 0.1;
  const firstPrice = chartType === 'candles' ? chartData[0].close : chartData[0].price;
  const lastPrice = chartType === 'candles'
    ? chartData[chartData.length - 1].close
    : chartData[chartData.length - 1].price;
  const trendUp = lastPrice >= firstPrice;
  const lineColor = trendUp ? '#197451' : '#bd4a4a';

  return (
    <>
      <ChartTypeToggle chartType={chartType} onChartTypeChange={onChartTypeChange} />
      <ResponsiveContainer width="100%" height={380}>
        <AreaChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={lineColor} stopOpacity={0.25} />
              <stop offset="95%" stopColor={lineColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e9eeeb" />
          <XAxis
            dataKey="time"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(value) => formatTimestamp(value, range)}
            stroke="#8d9aa2"
            minTickGap={40}
          />
          <YAxis
            domain={[min - padding, max + padding]}
            tickFormatter={(value) => formatCurrency(value, currency)}
            stroke="#8d9aa2"
            width={90}
          />
          <Tooltip
            content={<ChartTooltip range={range} currency={currency} chartType={chartType} />}
          />
          <Area
            type="monotone"
            dataKey="price"
            stroke={chartType === 'line' ? lineColor : 'transparent'}
            strokeWidth={2}
            fill={chartType === 'line' ? `url(#${gradientId})` : 'transparent'}
            dot={false}
            activeDot={chartType === 'line'}
            isAnimationActive={false}
          />
          {chartType === 'candles' && <CandlestickLayer candles={chartData} />}
        </AreaChart>
      </ResponsiveContainer>
    </>
  );
}
