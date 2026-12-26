/** The site's mark: three downs, then the line to gain. Matches app/icon.svg. */
export function Logo() {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <rect width="32" height="32" rx="3" fill="#0b110f" />
      <path d="M5 8.5h10M5 16h10M5 23.5h10" stroke="#f4f1e8" strokeWidth="3" />
      <path d="M22 0v32" stroke="#ffd21f" strokeWidth="5" />
    </svg>
  );
}
