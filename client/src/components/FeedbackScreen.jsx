import { useState } from 'react';
import { sendFeedback } from '../api/auth';

const TYPES = [
  { id: 'bug', label: 'Report a bug', hint: 'What did you do, and what went wrong?' },
  { id: 'feedback', label: 'Give feedback', hint: 'What would make the game better?' },
];

export default function FeedbackScreen({ onBack }) {
  const [type, setType] = useState('bug');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState(null);

  const length = message.trim().length;
  const canSend = length >= 10 && !sending;

  const handleSend = async () => {
    setSending(true);
    setStatus(null);
    try {
      await sendFeedback(type, message);
      setMessage('');
      setStatus({ ok: true, text: 'Sent. Thank you!' });
    } catch (err) {
      setStatus({ ok: false, text: err.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="board-bg min-h-screen px-3 pt-16 pb-10">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <div className="max-w-md mx-auto space-y-4 bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-5">
        <h1 className="text-3xl font-bold text-[#00D2FF] text-center">BUGS AND FEEDBACK</h1>
        <div className="grid grid-cols-2 gap-2">
          {TYPES.map((t) => (
            <button
              key={t.id}
              aria-pressed={type === t.id}
              className={`py-2 rounded border text-sm ${type === t.id ? 'bg-[#00D2FF] text-[#0B0E14] border-[#00D2FF] font-semibold' : 'bg-[#1A202C] text-[#00D2FF] border-cyan-500/20'}`}
              onClick={() => { setType(t.id); setStatus(null); }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="block text-gray-300 text-sm">
          {TYPES.find((t) => t.id === type).hint}
          <textarea
            value={message}
            onChange={(e) => { setMessage(e.target.value); setStatus(null); }}
            maxLength={2000}
            rows={7}
            className="mt-2 w-full px-3 py-2 bg-[#0B0E14] border border-cyan-500/20 rounded text-white focus:outline-none focus:border-[#00D2FF]"
          />
        </label>
        <div className="text-xs space-y-1">
          <p className={length > 0 && length < 10 ? 'text-[#FFB800]' : 'text-gray-500'}>
            {length < 10 ? `At least ${10 - length} more needed to send.` : 'Ready to send.'} {message.length} / 2000 characters
          </p>
        </div>
        <button
          disabled={!canSend}
          onClick={handleSend}
          className={`w-full py-2 rounded bg-[#00D2FF] text-[#0B0E14] font-semibold ${canSend ? 'hover:bg-[#00B2FF]' : 'opacity-40 cursor-not-allowed'}`}
        >
          {sending ? 'Sending...' : 'Send'}
        </button>
        {status && (
          <p role="status" className={`text-sm text-center ${status.ok ? 'text-[#00FF66]' : 'text-[#FF2E63]'}`}>
            {status.text}
          </p>
        )}
      </div>
    </div>
  );
}
