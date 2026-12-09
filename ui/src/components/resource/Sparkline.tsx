const WIDTH = 80;
const HEIGHT = 24;

/** A trend line in the current text colour, scaled from the lowest to the highest point; decoration only. */
export function Sparkline({ points }: { points: number[] }) {
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const line = points
    .map((value, i) => {
      const x = (i / (points.length - 1)) * WIDTH;
      const y = HEIGHT - 1 - ((value - min) / span) * (HEIGHT - 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      aria-hidden="true"
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="text-accent-text"
    >
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
