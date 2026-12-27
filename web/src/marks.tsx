export function Wordmark() {
  return (
    <p className="wordmark">
      <svg viewBox="0 0 40 28" aria-hidden="true">
        <path d="M0 28v-6l5-8 4 6 7-20 6 16 4-7 5 11 4-4 5 7v5z" />
      </svg>
      Ringtrue
    </p>
  );
}

export function Microphone() {
  return (
    <svg className="sign" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="1" width="8" height="13" rx="4" fill="currentColor" />
      <path d="M4 10.5a8 8 0 0 0 16 0M12 18.5V23" fill="none" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

export function Play() {
  return (
    <svg className="sign" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 2l16 10L5 22z" fill="currentColor" />
    </svg>
  );
}
