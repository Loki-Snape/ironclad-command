import { useState } from 'react';
import { signup, login } from '../api/auth';
import UnitIcon from './UnitIcon';

export default function AuthScreen({ onAuthSuccess, onHowToPlay, onAlmanac, onCreator }) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignup, setIsSignup] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = isSignup ? await signup(username, email, password) : await login(username, password);
      onAuthSuccess(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const field = 'w-full px-4 py-2.5 bg-[#0B0E14] border border-cyan-500/30 rounded text-white focus:outline-none focus:border-[#00D2FF]';
  const extra = 'bg-[#0B0E14] border border-cyan-500/20 rounded py-2 px-1 text-xs text-[#00D2FF] hover:bg-[#252b3d] transition';

  return (
    <div className="board-bg min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-4xl grid gap-8 md:grid-cols-2 md:items-center">
        <div className="text-center md:text-left">
          <h1 className="text-4xl lg:text-5xl font-bold text-[#00D2FF] leading-tight">IRONCLAD COMMAND</h1>
          <p className="text-[#FF2E63] mt-2 text-lg">Tactical 3v3 Mech Squad Warfare</p>
          <p className="text-gray-400 text-sm mt-3">Pick 3 mechs, outplay your rival on an 11x11 board and climb the ladder.</p>
          <div className="flex flex-wrap justify-center md:justify-start gap-2 mt-5">
            {['Assault', 'Sniper', 'Support', 'SuicideBomber', 'Doctor', 'Protector'].map((type) => (
              <div key={type} className="w-11 h-11 bg-[#1A202C] border border-cyan-500/30 rounded flex items-center justify-center">
                <UnitIcon type={type} className="w-6 h-6 text-[#00D2FF]" />
              </div>
            ))}
          </div>
        </div>

        <div className="w-full max-w-sm mx-auto bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-6 space-y-4">
          <h2 className="text-xl font-semibold text-white">{isSignup ? 'Create your account' : 'Log in'}</h2>
          <form className="space-y-3" onSubmit={handleSubmit}>
            <input type="text" aria-label={isSignup ? 'Username' : 'Username or email'} placeholder={isSignup ? 'Username' : 'Username or email'} value={username} onChange={(e) => setUsername(e.target.value)} className={field} maxLength={isSignup ? 50 : 254} required />
            {isSignup && (
              <input type="email" aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} maxLength={254} required />
            )}
            <input type="password" aria-label="Password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} required />
            {error && <div className="text-[#FF2E63] text-sm">{error}</div>}
            <button
              type="submit"
              disabled={loading}
              className={`w-full py-2.5 rounded text-[#0B0E14] font-semibold ${loading ? 'bg-cyan-400' : 'bg-[#00D2FF]'} hover:bg-[#00B2FF] transition`}
            >
              {loading ? 'Loading...' : isSignup ? 'Sign Up' : 'Log In'}
            </button>
          </form>
          <button type="button" className="w-full text-sm text-[#00D2FF] hover:underline" onClick={() => { setIsSignup(!isSignup); setError(''); }}>
            {isSignup ? 'Already have an account? Log in' : "Don't have an account? Sign up"}
          </button>
          <div className="grid grid-cols-3 gap-2 border-t border-cyan-500/20 pt-4">
            <button type="button" className={extra} onClick={onHowToPlay}>How to play</button>
            <button type="button" className={extra} onClick={onAlmanac}>Unit almanac</button>
            <button type="button" className={extra} onClick={onCreator}>The creator</button>
          </div>
        </div>
      </div>
    </div>
  );
}
