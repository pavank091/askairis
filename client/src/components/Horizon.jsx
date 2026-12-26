import { memo, useId } from "react";
import { AirisLogo } from "./AirisLogo.jsx";

// Two fans of fine lines frame the eye. The same artwork scales to the sign-in panel.
export const Horizon = memo(function Horizon() {
  const id = useId();
  return (
    <div className="horizon" aria-hidden="true">
      <svg viewBox="0 0 1000 220" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id}>
            <stop stopColor="#ab61ff" />
            <stop offset=".4" stopColor="#7853ff" />
            <stop offset=".6" stopColor="#637bff" />
            <stop offset="1" stopColor="#2ba6ff" />
          </linearGradient>
        </defs>
        <g stroke={`url(#${id})`} fill="none" strokeWidth=".8">
          {Array.from({ length: 36 }, (_, i) => (
            <path key={i} opacity={0.58 - i * 0.011}
              d={`M0 ${140 - i * 2.9} C185 ${-90 + i * 9}, 255 ${248 - i * 4}, 500 110 S790 ${8 + i * 6}, 1000 ${148 - i * 3.2}`}
            />
          ))}
        </g>
        <g fill={`url(#${id})`}>
          {Array.from({ length: 87 }, (_, i) => (
            <circle key={i} cx={(i * 211) % 1000} cy={20 + (i * i * 13) % 175}
              r={i % 3 === 0 ? 1.6 : 1} opacity={0.3 + (i % 6) * 0.1} />
          ))}
        </g>
      </svg>
      <AirisLogo bare size="lg" />
    </div>
  );
});
