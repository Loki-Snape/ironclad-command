import { useEffect, useState } from 'react';
import { BIO, LINKS, MAJOR, MINOR } from '../config/creator';

const STATUS = { Live: '#00FF66', 'Coming soon': '#FFB800', 'Dev mode install': '#00D2FF' };
const SITES = {
  Portfolio: ['#00D2FF', 'mridul-jha.me'],
  GitHub: ['#E5E7EB', 'Loki-Snape'],
  LinkedIn: ['#3B9EFF', 'mridul-jha'],
  'X (Twitter)': ['#9CA3AF', '@mridul_jha11'],
  LeetCode: ['#FFB800', 'Loki_Jaleel'],
  Codolio: ['#FF7A00', 'Loki-Snape'],
};
const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' };

function ProjectCard({ project }) {
  const color = STATUS[project.status];
  return (
    <article className="flex flex-col bg-[#1A202C] border border-cyan-500/20 border-t-4 rounded-lg p-4" style={{ borderTopColor: color }}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-white font-bold text-lg leading-tight">{project.name}</h3>
        <span className="text-[11px] border rounded-full px-2 py-0.5 whitespace-nowrap" style={{ color, borderColor: color }}>{project.status}</span>
      </div>
      <p className="text-gray-300 text-sm mt-2 flex-1">{project.line}</p>
      {project.tags && (
        <div className="flex flex-wrap gap-1 mt-3">
          {project.tags.split(', ').map((tag) => <span key={tag} className="text-[11px] text-gray-400 bg-[#0B0E14] rounded px-2 py-0.5">{tag}</span>)}
        </div>
      )}
      <div className="flex gap-2 mt-4">
        {project.live && <a href={project.live} {...NEW_TAB} className="flex-1 text-center text-sm font-semibold rounded py-1.5 bg-[#00D2FF] text-[#0B0E14] hover:bg-[#00B2FF] transition">Open live</a>}
        <a href={project.code} {...NEW_TAB} className="flex-1 text-center text-sm rounded py-1.5 border border-cyan-500/40 text-[#00D2FF] hover:bg-[#252b3d] transition">View code</a>
      </div>
    </article>
  );
}

export default function CreatorScreen({ onBack }) {
  const [showMore, setShowMore] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="board-bg min-h-screen px-4 pt-16 pb-10">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 shrink-0 rounded-lg bg-[#00D2FF] text-[#0B0E14] flex items-center justify-center text-xl font-bold">MJ</div>
            <div>
              <h1 className="text-2xl font-bold text-white">Mridul Jha</h1>
              <p className="text-sm text-[#00D2FF]">Creator of Ironclad Command</p>
            </div>
          </div>
          <p className="text-gray-300 text-sm leading-relaxed mt-4">{BIO}</p>
        </header>

        <nav className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {LINKS.map(([label, href]) => (
            <a key={label} href={href} {...NEW_TAB} className="bg-[#1A202C] border border-cyan-500/20 border-l-4 rounded-lg px-3 py-2 hover:bg-[#252b3d] transition" style={{ borderLeftColor: SITES[label][0] }}>
              <span className="block font-semibold text-sm" style={{ color: SITES[label][0] }}>{label}</span>
              <span className="block text-xs text-gray-400 truncate">{SITES[label][1]}</span>
            </a>
          ))}
        </nav>

        <h2 className="text-lg font-semibold text-[#00D2FF]">More from the creator</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {MAJOR.map((p) => <ProjectCard key={p.name} project={p} />)}
        </div>
        <button
          className="w-full bg-[#1A202C] border border-cyan-500/30 text-[#00D2FF] text-sm rounded-lg py-2 hover:bg-[#252b3d] transition"
          aria-expanded={showMore}
          onClick={() => setShowMore(!showMore)}
        >
          {showMore ? 'Show less' : `Show ${MINOR.length} more`}
        </button>
        {showMore && (
          <div className="grid gap-4 sm:grid-cols-2">
            {MINOR.map((p) => <ProjectCard key={p.name} project={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}
