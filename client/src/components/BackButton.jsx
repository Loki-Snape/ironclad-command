// Slim "Back" pill that sits above the page content, lined up with its left edge.
export default function BackButton({ onClick, width }) {
  return (
    <div className={`w-full mx-auto mb-3 ${width}`}>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm pl-2.5 pr-3.5 py-1 rounded-full transition hover:border-[#00D2FF] hover:shadow-[0_0_12px_rgba(0,210,255,0.45)]"
      >
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M13 8H3M7 4L3 8l4 4" />
        </svg>
        Back
      </button>
    </div>
  );
}
