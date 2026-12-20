export default function CircularStreamLoader({
  progress = 0,
  size = 84,
  strokeWidth = 6,
  label = "",
}) {
  const clamped = Math.max(0, Math.min(100, Number(progress) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const center = size / 2;

  return (
    <div
      className="flex flex-col items-center justify-center gap-2.5 select-none"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="rgba(255, 255, 255, 0.18)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="#148477"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-200 ease-out"
          />
        </svg>

        <span className="absolute inset-0 flex items-center justify-center text-white font-bold text-base tabular-nums">
          {Math.round(clamped)}%
        </span>
      </div>

      {label ? (
        <span className="text-xs sm:text-sm text-gray-300 font-medium">
          {label}
        </span>
      ) : null}
    </div>
  );
}

