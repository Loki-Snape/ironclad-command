import { useState } from 'react';
import AuthScreen from './components/AuthScreen';

function App() {
  const [user, setUser] = useState(null);

  return (
    <div className="min-h-screen bg-[#0B0E14] flex items-center justify-center">
      {user ? (
        <div className="text-center text-[#00D2FF]">
          <h1 className="text-4xl font-bold">Welcome, {user.username}!</h1>
          <p className="mt-2">ELO: {user.elo_rating}</p>
        </div>
      ) : (
        <AuthScreen onAuthSuccess={setUser} />
      )}
    </div>
  );
}

export default App;
