const API_BASE = 'https://api.alquran.cloud/v1';
export const QURAN_PAGES = 604;
export const QURAN_SURAHS = 114;

async function getQuranData(path, signal) {
  const response = await fetch(`${API_BASE}${path}`, { signal });
  if (!response.ok) throw new Error(`Quran service returned ${response.status}`);
  const payload = await response.json();
  if (payload.code !== 200 || !payload.data) throw new Error('Invalid Quran service response');
  return payload.data;
}

function validNumber(number, max) {
  return Number.isInteger(number) && number >= 1 && number <= max;
}

export async function fetchSurahs(signal) {
  const surahs = await getQuranData('/surah', signal);
  if (!Array.isArray(surahs) || surahs.length !== QURAN_SURAHS || surahs.some((surah, index) =>
    surah.number !== index + 1 || typeof surah.name !== 'string' || typeof surah.englishName !== 'string'
  )) throw new Error('Invalid surah list');
  return surahs;
}

export async function fetchSurahFirstPage(surah, signal) {
  if (!validNumber(surah, QURAN_SURAHS)) throw new Error('Invalid surah number');
  const ayah = await getQuranData(`/ayah/${surah}:1/quran-uthmani`, signal);
  if (ayah.surah?.number !== surah || ayah.numberInSurah !== 1 || !validNumber(ayah.page, QURAN_PAGES)) {
    throw new Error('Invalid surah page response');
  }
  return ayah.page;
}

export async function fetchQuranPage(page, signal) {
  if (!validNumber(page, QURAN_PAGES)) throw new Error('Invalid page number');
  const data = await getQuranData(`/page/${page}/quran-uthmani`, signal);
  if (data.number !== page || data.edition?.identifier !== 'quran-uthmani' ||
      !Array.isArray(data.ayahs) || !data.ayahs.length || data.ayahs.some((ayah) =>
        ayah.page !== page || !validNumber(ayah.number, 6236) ||
        typeof ayah.text !== 'string' || !ayah.text.trim() ||
        !validNumber(ayah.surah?.number, QURAN_SURAHS) || typeof ayah.surah.name !== 'string' ||
        typeof ayah.surah.englishName !== 'string' ||
        !Number.isInteger(ayah.numberInSurah) || ayah.numberInSurah < 1
      )) throw new Error('Invalid Quran page response');
  return data.ayahs;
}
