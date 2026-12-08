import { useState, useEffect, useRef } from 'react';
import './App.css';
import Tabs from './components/Tabs';
import Login from './components/Login';
import Portfolio from './components/Portfolio';
import MetalsPage from './pages/MetalsPage';
import StocksPage from './pages/StocksPage';
import CryptoPage from './pages/CryptoPage';
import ElectricityPage from './pages/ElectricityPage';
import PrayerPage from './pages/PrayerPage';
import { DEFAULT_PRAYER_LOCATION } from './utils/localServices';
import MarketChat from './components/MarketChat';
import GlobalSearch from './components/GlobalSearch';
import MarketSummaryStrip from './components/MarketSummaryStrip';
import QuotePage from './pages/QuotePage';
import WatchlistPage from './pages/WatchlistPage';
import useFavorites from './hooks/useFavorites';
import { FavoritesContext } from './context/FavoritesContext';
import { logoutSession, verifySession } from './api';

const TABS = [
  { key: 'electricity', label: 'Electricity' },
  { key: 'portfolio', label: 'My Portfolio' },
  { key: 'watchlist', label: 'Watchlist' },
  { key: 'metals', label: 'Metals' },
  { key: 'stocks', label: 'Stocks' },
  { key: 'crypto', label: 'Crypto' },
  { key: 'prayer', label: 'Prayer Times' },
];

const SIGNED_IN_ONLY = new Set(['portfolio', 'watchlist']);

const PAGES = {
  electricity: ElectricityPage,
  portfolio: Portfolio,
  watchlist: WatchlistPage,
  metals: MetalsPage,
  stocks: StocksPage,
  crypto: CryptoPage,
  prayer: PrayerPage,
};

function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('electricity');
  const [loading, setLoading] = useState(true);
  const [showLogin, setShowLogin] = useState(false);
  const [pickedInstrument, setPickedInstrument] = useState(null);
  const [sessionError, setSessionError] = useState(null);
  const [sessionRetry, setSessionRetry] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [prayerLocation, setPrayerLocation] = useState(DEFAULT_PRAYER_LOCATION);
  const sessionEpoch = useRef(0);

  const selectTab = (key) => {
    setPickedInstrument(null);
    setActiveTab(key);
  };

  useEffect(() => {
    let cancelled = false;
    const epoch = sessionEpoch.current;
    const checkSession = async () => {
      try {
        const saved = localStorage.getItem('user_session') || sessionStorage.getItem('user_session');
        if (!saved) {
          setSessionError(null);
          return;
        }
        const session = JSON.parse(saved);
        if (typeof session.token !== 'string' || !session.token) throw new Error('Invalid saved session');
        const verified = await verifySession(session.token);
        if (cancelled || epoch !== sessionEpoch.current) return;
        if (typeof verified.email !== 'string' || !verified.email) throw new Error('Invalid session response');
        localStorage.setItem('user_session', JSON.stringify({ email: verified.email, token: session.token }));
        sessionStorage.removeItem('user_session');
        setUser({ email: verified.email, token: session.token });
        setActiveTab('portfolio');
        setSessionError(null);
      } catch (err) {
        if (cancelled || epoch !== sessionEpoch.current) return;
        if (err.status === 401) {
          try {
            localStorage.removeItem('user_session');
            sessionStorage.removeItem('user_session');
          } catch (storageError) {
            setSessionError(`Unable to clear the expired session: ${storageError.message}`);
            return;
          }
          setSessionError('Your previous session is no longer valid. Please sign in again.');
        } else {
          setSessionError(`Unable to restore your session: ${err.message}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    checkSession();
    return () => { cancelled = true; };
  }, [sessionRetry]);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === 'user_session' && event.newValue === null) {
        sessionEpoch.current += 1;
        try {
          sessionStorage.removeItem('user_session');
        } catch (err) {
          setSessionError(`Unable to clear the session in this tab: ${err.message}`);
        }
        setUser(null);
        setPickedInstrument(null);
        setActiveTab('electricity');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleLogin = (email, token) => {
    setUser({ email, token });
    setActiveTab('portfolio');
    setShowLogin(false);
    setSessionError(null);
  };

  const clearSession = () => {
    localStorage.removeItem('user_session');
    sessionStorage.removeItem('user_session');
    setUser(null);
    setPickedInstrument(null);
    setActiveTab('electricity');
  };

  const handleUnauthorized = () => {
    try {
      clearSession();
      setSessionError('Your session is no longer valid. Please sign in again.');
    } catch (err) {
      setUser(null);
      setPickedInstrument(null);
      setActiveTab('electricity');
      setSessionError(`Unable to clear the expired session: ${err.message}`);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutSession(user.token);
      try {
        clearSession();
        setSessionError(null);
      } catch (err) {
        setUser(null);
        setPickedInstrument(null);
        setActiveTab('electricity');
        setSessionError(`Signed out on the server, but unable to clear the saved session: ${err.message}`);
      }
    } catch (err) {
      setSessionError(`Unable to log out: ${err.message}`);
    } finally {
      setLoggingOut(false);
    }
  };

  const favorites = useFavorites(user?.token, user?.email, handleUnauthorized);

  if (loading) {
    return <div className="app__loading">Loading...</div>;
  }

  if (!user && showLogin) {
    return <Login onLogin={handleLogin} onBack={() => setShowLogin(false)} />;
  }

  const ActivePage = PAGES[activeTab];
  const isElectricityPage = activeTab === 'electricity' && !pickedInstrument;

  return (
    <FavoritesContext.Provider value={favorites}>
    <div className="app">
      <header className="app__header">
        <div className="header-content">
          <div>
            <h1>{isElectricityPage ? 'Electricity prices' : 'Markets Tracker'}</h1>
            <p className="app__subtitle">
              {isElectricityPage ? 'A clearer view of your power day' : 'Live prices & historical charts'}
            </p>
          </div>
          {!isElectricityPage && <GlobalSearch onPick={setPickedInstrument} />}
          <div className="header-user">
            {user ? (
              <>
                <span className="user-email">{user.email}</span>
                <button onClick={handleLogout} className="logout-btn" disabled={loggingOut}>Logout</button>
              </>
            ) : (
              <button onClick={() => setShowLogin(true)} className="logout-btn">Log in</button>
            )}
          </div>
        </div>
        {!isElectricityPage && <MarketSummaryStrip onOpenMetals={() => selectTab('metals')} />}
      </header>

      <Tabs
        tabs={user ? TABS : TABS.filter((tab) => !SIGNED_IN_ONLY.has(tab.key))}
        active={pickedInstrument ? null : activeTab}
        onSelect={selectTab}
      />

      {sessionError && (
        <div className="favorites-error" role="alert">
          {sessionError}
          {!user && <button type="button" className="watchlist__retry" onClick={() => { setLoading(true); setSessionRetry((count) => count + 1); }}>Retry</button>}
        </div>
      )}
      {favorites.error && (
        <div className="favorites-error" role="alert">
          {favorites.error}
          {!favorites.ready && <button type="button" className="watchlist__retry" onClick={favorites.retry}>Retry</button>}
        </div>
      )}
      {pickedInstrument ? (
        <QuotePage instrument={pickedInstrument} onClose={() => setPickedInstrument(null)} />
      ) : (
        <ActivePage onOpenQuote={setPickedInstrument} location={prayerLocation} onLocationChange={setPrayerLocation} />
      )}

      {!isElectricityPage && <MarketChat />}

      <footer className="app__footer">
        {isElectricityPage ? (
          <>
            Electricity spot prices: data provided by{' '}
            <a href="https://www.elprisetjustnu.se" target="_blank" rel="noreferrer">Elpriset just nu</a>.
            Prices are before VAT, energy tax, grid charges and supplier markups.
          </>
        ) : (
          <>Precious metals: live spot price via{' '}
        <a href="https://www.gold-api.com" target="_blank" rel="noreferrer">gold-api.com</a>, history
        via Yahoo Finance futures (GC=F / SI=F). Stocks &amp; indices: live quotes and history via
        Yahoo Finance. Crypto: live quotes and history via{' '}
        <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">CoinGecko</a>.</>
        )}
      </footer>
    </div>
    </FavoritesContext.Provider>
  );
}

export default App;
