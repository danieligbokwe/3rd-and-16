/** The site's mark: a football with three laces, for third down, in the brand blue. Matches app/icon.svg. */
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="40" height="40" aria-hidden="true">
      <g
        transform="rotate(-34 16 16)"
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path
          d="M-1.4 16C4.6 9.1 7.3 5.8 16 5.8S27.4 9.1 33.4 16C27.4 22.9 24.7 26.2 16 26.2S4.6 22.9-1.4 16z"
          fill="#0b57f0"
          stroke="#0b57f0"
        />
        <path
          d="M-1.4 16C5 20.4 10 21.5 16 21.5S27 20.4 33.4 16C27.4 22.9 24.7 26.2 16 26.2S4.6 22.9-1.4 16z"
          fill="#083fb0"
          stroke="#083fb0"
        />
        <path
          d="M8.6 14.2h14.8M11.5 10.5v7.4M16 10.5v7.4M20.5 10.5v7.4"
          fill="none"
          stroke="#fff"
          strokeWidth="2.4"
        />
      </g>
    </svg>
  );
}
