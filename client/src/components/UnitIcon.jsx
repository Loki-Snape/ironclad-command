export default function UnitIcon({ type, className = 'w-4 h-4 text-white' }) {
  const shapes = {
    Assault: (
      <path d="M12 2 L20 6 L20 12 C20 17 16.5 20.5 12 22 C7.5 20.5 4 17 4 12 L4 6 Z" />
    ),
    Sniper: (
      <>
        <circle cx="12" cy="12" r="8" />
        <line x1="12" y1="4" x2="12" y2="20" />
        <line x1="4" y1="12" x2="20" y2="12" />
      </>
    ),
    Support: (
      <>
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </>
    ),
    SuicideBomber: (
      <>
        <circle cx="11" cy="14" r="7" />
        <line x1="16" y1="9" x2="19" y2="6" />
        <line x1="20" y1="3" x2="20" y2="7" />
        <line x1="18" y1="5" x2="22" y2="5" />
      </>
    ),
    Doctor: (
      <path d="M12 21 C5 15 3 11 3 8.5 C3 6 5 4 7.5 4 C9.5 4 11 5 12 6.5 C13 5 14.5 4 16.5 4 C19 4 21 6 21 8.5 C21 11 19 15 12 21 Z" />
    ),
    Protector: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {Object.prototype.hasOwnProperty.call(shapes, type) ? (
        shapes[type]
      ) : (
        <circle cx="12" cy="12" r="6" />
      )}
    </svg>
  );
}
