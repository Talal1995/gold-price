import InstrumentPanel from '../components/InstrumentPanel';

const GOLD = { id: 'gold', type: 'metal', label: 'Gold', symbolLabel: 'XAU/USD' };
const SILVER = { id: 'silver', type: 'metal', label: 'Silver', symbolLabel: 'XAG/USD' };

export default function MetalsPage() {
  return (
    <div className="metals-grid">
      <InstrumentPanel instrumentId="gold" title="Gold" defaultRange="1d" showMetalChange favoriteItem={GOLD} />
      <InstrumentPanel instrumentId="silver" title="Silver" defaultRange="1d" showMetalChange favoriteItem={SILVER} />
    </div>
  );
}
