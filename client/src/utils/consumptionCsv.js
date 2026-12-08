import Papa from 'papaparse';

export function parseConsumptionCsv(text) {
  const parsed = Papa.parse(text.replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t'],
  });
  if (parsed.errors.length) {
    throw new Error(`Could not read the CSV: ${parsed.errors[0].message}`);
  }
  const [headers, ...rows] = parsed.data;
  if (!headers || headers.length < 2 || !rows.length) {
    throw new Error('The CSV needs a header row and at least one data row.');
  }
  if (rows.some((row) => row.length !== headers.length)) {
    throw new Error('Some rows have a different number of columns. Check the CSV format.');
  }
  return { headers: headers.map((header, index) => header.trim() || `Column ${index + 1}`), rows };
}

export function summarizeConsumption(rows, column, unit) {
  if (!Number.isInteger(column) || column < 0 || !['kWh', 'Wh'].includes(unit)) {
    throw new Error('Select the consumption column and its unit.');
  }
  const values = rows.map((row, index) => {
    const raw = row[column]?.trim();
    if (!raw || !/^\d+(?:[.,]\d+)?$/.test(raw)) {
      throw new Error(`Invalid or missing consumption value in data row ${index + 1}.`);
    }
    const value = Number(raw.replace(',', '.'));
    if (!Number.isFinite(value)) {
      throw new Error(`Invalid consumption value in data row ${index + 1}.`);
    }
    return unit === 'Wh' ? value / 1000 : value;
  });
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(total)) throw new Error('The total consumption is too large to calculate.');
  return { total, values };
}
