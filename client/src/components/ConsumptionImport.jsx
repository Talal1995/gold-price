import { useMemo, useRef, useState } from 'react';
import { parseConsumptionCsv, summarizeConsumption } from '../utils/consumptionCsv';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const numberFormatter = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 3 });

export default function ConsumptionImport() {
  const [fileData, setFileData] = useState(null);
  const [fileName, setFileName] = useState('');
  const [energyColumn, setEnergyColumn] = useState('');
  const [dateColumn, setDateColumn] = useState('');
  const [unit, setUnit] = useState('');
  const [error, setError] = useState('');
  const fileVersion = useRef(0);

  const result = useMemo(() => {
    if (!fileData || energyColumn === '' || !unit) return null;
    try {
      return { summary: summarizeConsumption(fileData.rows, Number(energyColumn), unit), error: '' };
    } catch (err) {
      return { summary: null, error: err.message };
    }
  }, [fileData, energyColumn, unit]);

  const loadFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const version = ++fileVersion.current;
    setFileData(null);
    setFileName('');
    setEnergyColumn('');
    setDateColumn('');
    setUnit('');
    setError('');
    if (file.size > MAX_FILE_SIZE) {
      setError('The CSV is too large. Choose a file smaller than 5 MB.');
      return;
    }
    try {
      const parsed = parseConsumptionCsv(await file.text());
      if (version !== fileVersion.current) return;
      setFileData(parsed);
      setFileName(file.name);
    } catch (err) {
      if (version === fileVersion.current) setError(`Unable to import this file: ${err.message}`);
    }
  };

  const clearFile = () => {
    fileVersion.current += 1;
    setFileData(null);
    setFileName('');
    setEnergyColumn('');
    setDateColumn('');
    setUnit('');
    setError('');
  };

  return (
    <section className="electricity-dashboard consumption-import" aria-labelledby="consumption-title">
      <div className="consumption-import__heading">
        <div>
          <span className="electricity-eyebrow electricity-eyebrow--dark">YOUR ENERGY USE</span>
          <h2 id="consumption-title">See what you’ve used</h2>
          <p>Import a CSV of your E.ON meter readings to see your total consumption.</p>
        </div>
        <label className="consumption-import__upload">
          {fileData ? 'Choose another CSV' : 'Choose CSV file'}
          <input type="file" accept=".csv,text/csv" onChange={loadFile} />
        </label>
      </div>
      <p className="consumption-import__help">
        Download your consumption data as CSV from{' '}
        <a href="https://www.eon.se/mitt-e-on/din-forbrukning" target="_blank" rel="noreferrer">Mitt E.ON</a>.
        Choose the period you want to view. This is a manual import, not a live connection.
        Your file stays in this browser and is cleared when you leave or reload the page.
      </p>
      {error && <p className="consumption-import__error" role="alert">{error}</p>}
      {fileData && (
        <>
          <div className="consumption-import__file">
            <span>Imported file: <strong>{fileName}</strong></span>
            <button type="button" onClick={clearFile}>Clear file</button>
          </div>
          <p className="consumption-import__instructions">
            Select the column containing <strong>energy used</strong>, not power (kW), meter readings,
            production or cost. Confirm the unit shown in your file.
          </p>
          <div className="consumption-import__fields">
            <label>
              Consumption column
              <select value={energyColumn} onChange={(event) => setEnergyColumn(event.target.value)}>
                <option value="">Select a column</option>
                {fileData.headers.map((header, index) => <option key={index} value={index}>{header}</option>)}
              </select>
            </label>
            <label>
              Unit in the file
              <select value={unit} onChange={(event) => setUnit(event.target.value)}>
                <option value="">Select a unit</option>
                <option value="kWh">kWh</option>
                <option value="Wh">Wh</option>
              </select>
            </label>
            <label>
              Date or time column <span>(optional)</span>
              <select value={dateColumn} onChange={(event) => setDateColumn(event.target.value)}>
                <option value="">None</option>
                {fileData.headers.map((header, index) => <option key={index} value={index}>{header}</option>)}
              </select>
            </label>
          </div>
          {result?.error && <p className="consumption-import__error" role="alert">{result.error}</p>}
          {result?.summary && (
            <div className="consumption-import__result" aria-live="polite">
              <div>
                <span className="electricity-control-label">Total for imported rows</span>
                <strong>{numberFormatter.format(result.summary.total)} <small>kWh</small></strong>
                <p>{fileData.rows.length} measurements · the selected file period</p>
              </div>
              <div className="consumption-import__preview">
                <span className="electricity-control-label">First {Math.min(5, fileData.rows.length)} rows</span>
                <ul>
                  {fileData.rows.slice(0, 5).map((row, index) => (
                    <li key={index}>
                      <span>{dateColumn === '' ? `Row ${index + 1}` : row[Number(dateColumn)] || '(empty)'}</span>
                      <strong>{numberFormatter.format(result.summary.values[index])} kWh</strong>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
