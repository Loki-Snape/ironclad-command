import { useState } from 'react';
import { signup, login } from '../api/auth';

export default function AuthScreen({ onAuthSuccess, onHowToPlay, onAlmanac }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isSignup, setIsSignup] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = isSignup ? await signup(username, password) : await login(username, password);
      onAuthSuccess(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
      <div className="max-w-md w-full space-y-6 p-8 bg-[#1A202C] rounded-lg border border-cyan-500/20">
        <h1 className="text-3xl font-bold text-center text-[#00D2FF]">IRONCLAD COMMAND</h1>
        <p className="text-center text-[#FF2E63]">Tactical 3v3 Mech Squad Warfare</p>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full px-4 py-2 bg-[#1A202C] border border-cyan-500/20 rounded text-white focus:outline-none"
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2 bg-[#1A202C] border border-cyan-500/20 rounded text-white focus:outline-none"
            required
          />
          {error && <div className="text-[#FF2E63] text-sm">{error}</div>}
          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2 rounded text-[#0B0E14] font-semibold ${loading ? 'bg-cyan-400' : 'bg-[#00D2FF]'} hover:bg-[#00B2FF] transition`}
          >
            {loading ? 'Loading...' : isSignup ? 'Sign Up' : 'Log In'}
          </button>
        </form>
        <div className="text-center text-sm text-[#00D2FF] cursor-pointer" onClick={() => setIsSignup(!isSignup)}>
          {isSignup ? 'Already have an account? Log in' : "Don't have an account? Sign up"}
        </div>
        <button type="button" className="block w-full text-center text-sm text-gray-400 underline hover:text-[#00D2FF]" onClick={onHowToPlay}>
          New here? How to play
        </button>
        <button type="button" className="block w-full text-center text-sm text-gray-400 underline hover:text-[#00D2FF]" onClick={onAlmanac}>
          Unit almanac
        </button>
      </div>
    </div>
  );
}
