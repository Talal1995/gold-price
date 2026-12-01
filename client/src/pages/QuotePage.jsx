import { fetchCryptoHistory, fetchCryptoLive } from '../api';
import InstrumentPanel from '../components/InstrumentPanel';

// Detail view for an instrument chosen through global search. Crypto uses
// the CoinGecko endpoints; everything else uses the metals/stocks ones.
export default function QuotePage({ instrument, onClose }) {
  const isCrypto = instrument.type === 'crypto';

  return (
    <div className="quote-page">
      <button type="button" className="quote-page__back" onClick={onClose}>
        ← Back
      </button>
      <InstrumentPanel
        key={`${instrument.type}:${instrument.id}`}
        instrumentId={instrument.id}
        title={`${instrument.label} (${instrument.symbolLabel})`}
        defaultRange="1d"
        showMetalChange={instrument.type === 'metal'}
        favoriteItem={instrument}
        fetchLiveFn={isCrypto ? fetchCryptoLive : undefined}
        fetchHistoryFn={isCrypto ? fetchCryptoHistory : undefined}
      />
    </div>
  );
}
