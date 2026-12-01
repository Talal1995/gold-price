import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { askMarketAssistant, fetchCryptoList, fetchInstruments } from '../api';
import { formatCurrency } from '../utils/format';
import '../styles/MarketChat.css';

const SUGGESTED_PROMPTS = [
  'Why is gold down today?',
  'Compare BTC and gold',
  'Show the strongest movers',
];

export default function MarketChat() {
  const [open, setOpen] = useState(false);
  const [assetType, setAssetType] = useState('general');
  const [assetId, setAssetId] = useState('');
  const [markets, setMarkets] = useState([]);
  const [coins, setCoins] = useState([]);
  const [listError, setListError] = useState('');
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [quote, setQuote] = useState(null);
  const launcherRef = useRef(null);
  const inputRef = useRef(null);
  const logRef = useRef(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!open || assetType === 'general') return;
    let cancelled = false;
    const fetchList = assetType === 'crypto' ? fetchCryptoList : fetchInstruments;
    fetchList().then((items) => {
      if (cancelled) return;
      if (assetType === 'crypto') setCoins(items);
      else setMarkets(items);
      setListError('');
    }).catch((err) => {
      if (!cancelled) setListError(`Unable to load assets: ${err.message}`);
    });
    return () => { cancelled = true; };
  }, [open, assetType]);

  // Focus the composer on open and hand focus back to the launcher on close.
  useEffect(() => {
    if (open) inputRef.current?.focus();
    else if (wasOpen.current) launcherRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, loading]);

  const changeAsset = (type, id) => {
    setAssetType(type);
    setAssetId(id);
    setListError('');
    setMessages([]);
    setQuote(null);
    setError('');
  };

  const newChat = () => {
    setMessages([]);
    setQuote(null);
    setError('');
    inputRef.current?.focus();
  };

  const needsAsset = assetType !== 'general' && (!assetId || !!listError);

  const send = async (rawText) => {
    const text = rawText.trim();
    if (!text || loading || needsAsset) return;
    const nextMessages = [...messages, { role: 'user', content: text }]
      .slice(-6)
      .map((message) => message.role === 'assistant' ? { ...message, content: message.content.slice(0, 3000) } : message);
    setMessages(nextMessages);
    setQuestion('');
    setError('');
    setLoading(true);
    try {
      const result = await askMarketAssistant(assetType, assetId, nextMessages);
      setQuote(result.quote);
      setMessages((current) => [...current, { role: 'assistant', content: result.answer }]);
    } catch (err) {
      setMessages(messages);
      setQuestion(text);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    send(question);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(question);
    }
  };

  const assets = assetType === 'crypto' ? coins : markets;

  return (
    <section className="market-chat" aria-label="Market assistant">
      {!open && (
        <button ref={launcherRef} type="button" className="market-chat__launcher" aria-expanded="false" aria-controls="market-chat-panel" onClick={() => setOpen(true)}>
          <span className="market-chat__launcher-icon" aria-hidden="true">✦</span>
          <span className="market-chat__launcher-label">Ask the market assistant</span>
        </button>
      )}
      {open && (
        <div
          id="market-chat-panel"
          className="market-chat__panel"
          role="dialog"
          aria-labelledby="market-chat-title"
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
        >
          <header className="market-chat__header">
            <span className="market-chat__avatar" aria-hidden="true">✦</span>
            <div className="market-chat__heading">
              <h2 id="market-chat-title">Market assistant</h2>
              <p>Grounded in this dashboard’s live prices</p>
            </div>
            {messages.length > 0 && (
              <button type="button" className="market-chat__icon-btn" onClick={newChat} disabled={loading}>New chat</button>
            )}
            <button type="button" className="market-chat__icon-btn market-chat__close" aria-label="Close market assistant" onClick={() => setOpen(false)}>×</button>
          </header>

          <div className="market-chat__context">
            <label>
              <span>Focus</span>
              <select value={assetType} disabled={loading} onChange={(e) => changeAsset(e.target.value, e.target.value === 'market' ? 'gold' : '')}>
                <option value="general">Whole market</option>
                <option value="market">Metals &amp; stocks</option>
                <option value="crypto">Crypto</option>
              </select>
            </label>
            {assetType !== 'general' && (
              <label>
                <span>Asset</span>
                <select value={assetId} disabled={loading || !assets.length} onChange={(e) => changeAsset(assetType, e.target.value)}>
                  <option value="">Select an asset</option>
                  {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.label} ({asset.symbolLabel})</option>)}
                </select>
              </label>
            )}
          </div>
          {listError && <p className="market-chat__error" role="alert">{listError}</p>}

          <div ref={logRef} className="market-chat__log" role="log" aria-live="polite" aria-busy={loading}>
            {messages.length === 0 ? (
              <div className="market-chat__welcome">
                <p className="market-chat__welcome-title">What would you like to know?</p>
                <p className="market-chat__welcome-text">Ask about today’s moves across metals, stocks and crypto, or explore what-if scenarios.</p>
                <div className="market-chat__prompts" aria-label="Suggested questions">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button key={prompt} type="button" className="market-chat__prompt" disabled={loading || needsAsset} onClick={() => send(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => (
                <div key={index} className={`market-chat__message market-chat__message--${message.role}`}>
                  <span className="visually-hidden">{message.role === 'user' ? 'You:' : 'Assistant:'}</span>
                  {message.role === 'assistant' ? (
                    <div className="market-chat__markdown">
                      <Markdown remarkPlugins={[remarkGfm]}>{message.content}</Markdown>
                    </div>
                  ) : (
                    <p>{message.content}</p>
                  )}
                </div>
              ))
            )}
            {loading && (
              <div className="market-chat__message market-chat__message--assistant market-chat__typing">
                <span className="visually-hidden">Assistant is thinking…</span>
                <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
              </div>
            )}
          </div>

          {quote && (
            <p className="market-chat__quote">
              {quote.asset} {formatCurrency(quote.price, quote.currency)} · {quote.source} · {quote.updatedAt === 'unknown' ? 'time unavailable' : new Date(quote.updatedAt).toLocaleTimeString()}
            </p>
          )}
          {error && <p className="market-chat__error" role="alert">{error}</p>}

          <form className="market-chat__composer" onSubmit={handleSubmit}>
            <label htmlFor="market-question" className="visually-hidden">Your question</label>
            <textarea
              ref={inputRef}
              id="market-question"
              rows={1}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={500}
              placeholder={messages.length ? 'Ask a follow-up…' : 'Ask about any market…'}
              disabled={loading}
              required
            />
            <button type="submit" className="market-chat__send" aria-label="Send question" disabled={loading || needsAsset || !question.trim()}>
              <span aria-hidden="true">↑</span>
            </button>
          </form>
          <p className="market-chat__disclaimer">Answers come from Groq and may be wrong. Scenarios are hypothetical, not financial advice. Don’t share personal information.</p>
        </div>
      )}
    </section>
  );
}
