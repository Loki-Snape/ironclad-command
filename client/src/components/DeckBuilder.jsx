import { useEffect, useState } from 'react';
import { getDeck, saveDeck } from '../api/auth';
import { getUnitMeta } from '../config/unitMeta';
import UnitIcon from './UnitIcon';

export default function DeckBuilder() {
  const [slots, setSlots] = useState([null, null, null]);
  const [saved, setSaved] = useState([]);
  const [available, setAvailable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let isMounted = true;
    getDeck()
      .then((data) => {
        if (!isMounted) return;
        setSlots(data.deck);
        setSaved(data.deck);
        setAvailable(data.available);
      })
      .catch((err) => {
        if (isMounted) setMessage({ ok: false, text: err.message });
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const toggleUnit = (type) => {
    setMessage(null);
    if (slots.includes(type)) {
      setSlots(slots.map((s) => (s === type ? null : s)));
      return;
    }
    const empty = slots.indexOf(null);
    if (empty === -1) {
      setMessage({ ok: false, text: 'Your deck is full. Remove a unit first.' });
      return;
    }
    setSlots(slots.map((s, i) => (i === empty ? type : s)));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const deck = await saveDeck(slots);
      setSaved(deck);
      setMessage({ ok: true, text: 'Deck saved.' });
    } catch (err) {
      setMessage({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const complete = slots.every((s) => s !== null);
  const changed = slots.join() !== saved.join();
  const canSave = complete && changed && !saving;

  if (loading) {
    return <p className="text-[#00D2FF] text-center mt-8">Loading deck...</p>;
  }

  return (
    <div className="max-w-2xl mx-auto mt-8 px-2">
      <h3 className="text-xl font-semibold text-[#00D2FF] text-center">BATTLE DECK</h3>
      <p className="text-gray-400 text-sm text-center mb-4">
        Pick 3 different units. Click a unit to add or remove it.
      </p>

      <div className="grid grid-cols-3 gap-2 mb-4">
        {slots.map((type, i) => (
          <button
            key={i}
            disabled={!type}
            onClick={() => toggleUnit(type)}
            className="bg-[#0F1520] border border-cyan-500/20 rounded-lg p-3 min-h-[5.5rem] flex flex-col items-center justify-center gap-1"
          >
            <span className="text-gray-500 text-[10px]">SLOT {i + 1}</span>
            {type ? (
              <>
                <UnitIcon type={type} className="w-6 h-6 text-[#00D2FF]" />
                <span className="text-white text-sm">{getUnitMeta(type).label}</span>
              </>
            ) : (
              <span className="text-gray-500 text-sm">Empty</span>
            )}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {available.map((type) => {
          const meta = getUnitMeta(type);
          const picked = slots.includes(type);
          return (
            <button
              key={type}
              onClick={() => toggleUnit(type)}
              className={`bg-[#1A202C] border rounded-lg p-3 flex items-center gap-2 text-left hover:bg-[#252b3d] transition ${picked ? 'border-[#00FF66]' : 'border-cyan-500/20'}`}
            >
              <UnitIcon type={type} className="w-6 h-6 shrink-0 text-[#00D2FF]" />
              <span className="min-w-0">
                <span className="block text-white text-sm">{meta.label}</span>
                <span className="block text-gray-400 text-xs">{meta.role}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center mt-4 gap-2">
        <button
          disabled={!canSave}
          onClick={handleSave}
          className={`bg-[#00D2FF] text-[#0B0E14] font-semibold px-6 py-2 rounded-lg ${canSave ? 'hover:bg-[#00B2FF]' : 'opacity-40 cursor-not-allowed'}`}
        >
          {saving ? 'SAVING...' : 'SAVE DECK'}
        </button>
        {message && (
          <p className={message.ok ? 'text-[#00FF66] text-sm' : 'text-[#FF2E63] text-sm'}>{message.text}</p>
        )}
      </div>
    </div>
  );
}
