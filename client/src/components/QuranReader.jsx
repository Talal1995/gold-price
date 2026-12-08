import { useEffect, useRef, useState } from 'react';
import { fetchQuranPage, fetchSurahFirstPage, fetchSurahs, QURAN_PAGES } from '../utils/quran';

const verseNumber = new Intl.NumberFormat('ar', { useGrouping: false });

export default function QuranReader() {
  const [surahs, setSurahs] = useState(null);
  const [surahError, setSurahError] = useState('');
  const [selectedSurah, setSelectedSurah] = useState('');
  const [surahLoading, setSurahLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pageData, setPageData] = useState(null);
  const [pageError, setPageError] = useState('');
  const [navigationError, setNavigationError] = useState('');
  const [targetSurah, setTargetSurah] = useState(null);
  const [surahRetry, setSurahRetry] = useState(0);
  const [pageRetry, setPageRetry] = useState(0);
  const surahRequest = useRef(null);
  const readerRef = useRef(null);
  const ayahs = pageData?.page === page ? pageData.ayahs : null;

  useEffect(() => {
    const controller = new AbortController();
    setSurahError('');
    fetchSurahs(controller.signal)
      .then(setSurahs)
      .catch((err) => { if (!controller.signal.aborted) setSurahError(err.message); });
    return () => controller.abort();
  }, [surahRetry]);

  useEffect(() => {
    const controller = new AbortController();
    setPageError('');
    fetchQuranPage(page, controller.signal)
      .then((ayahs) => setPageData({ page, ayahs }))
      .catch((err) => { if (!controller.signal.aborted) setPageError(err.message); });
    return () => controller.abort();
  }, [page, pageRetry]);

  useEffect(() => () => surahRequest.current?.abort(), []);

  useEffect(() => {
    if (ayahs && targetSurah) {
      readerRef.current?.querySelector(`[data-surah="${targetSurah}"]`)?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }, [ayahs, targetSurah]);

  const goToPage = (nextPage, surah = null) => {
    surahRequest.current?.abort();
    surahRequest.current = null;
    setSurahLoading(false);
    setNavigationError('');
    setSelectedSurah(surah ? String(surah) : '');
    setTargetSurah(surah);
    setPageInput(String(nextPage));
    setPage(nextPage);
  };

  const chooseSurah = async (value) => {
    surahRequest.current?.abort();
    setSelectedSurah(value);
    setNavigationError('');
    if (!value) {
      surahRequest.current = null;
      setSurahLoading(false);
      return;
    }
    const controller = new AbortController();
    surahRequest.current = controller;
    setSurahLoading(true);
    try {
      const surah = Number(value);
      const firstPage = await fetchSurahFirstPage(surah, controller.signal);
      if (!controller.signal.aborted) goToPage(firstPage, surah);
    } catch (err) {
      if (!controller.signal.aborted) setNavigationError(`Unable to find the surah: ${err.message}`);
    } finally {
      if (surahRequest.current === controller) {
        surahRequest.current = null;
        setSurahLoading(false);
      }
    }
  };

  const submitPage = (event) => {
    event.preventDefault();
    const value = Number(pageInput);
    if (!Number.isInteger(value) || value < 1 || value > QURAN_PAGES) {
      setNavigationError(`Enter a page number from 1 to ${QURAN_PAGES}.`);
      return;
    }
    goToPage(value);
  };

  const groups = [];
  ayahs?.forEach((ayah) => {
    if (groups.at(-1)?.surah.number !== ayah.surah.number) groups.push({ surah: ayah.surah, ayahs: [] });
    groups.at(-1).ayahs.push(ayah);
  });

  return (
    <section className="quran-reader" aria-labelledby="quran-reader-title">
      <div className="quran-reader__heading">
        <div><p className="prayer-section-label">Read and reflect</p><h3 id="quran-reader-title">The Quran</h3><p>Arabic Uthmani text · 604-page layout</p></div>
        <span className="quran-reader__page-label">Page {page} / {QURAN_PAGES}</span>
      </div>
      <div className="quran-reader__controls">
        <label>Choose a surah
          <select value={selectedSurah} onChange={(event) => chooseSurah(event.target.value)} disabled={!surahs}>
            <option value="">Select a surah</option>
            {surahs?.map((surah) => <option value={surah.number} key={surah.number}>{surah.number}. {surah.englishName} — {surah.name}</option>)}
          </select>
        </label>
        <form onSubmit={submitPage} noValidate>
          <label htmlFor="quran-page">Go to page</label>
          <div><input id="quran-page" type="number" inputMode="numeric" min="1" max={QURAN_PAGES} value={pageInput} onChange={(event) => setPageInput(event.target.value)} /><button type="submit">Go</button></div>
        </form>
      </div>
      {surahError && <p className="local-page__error" role="alert">Unable to load surahs: {surahError} <button type="button" onClick={() => setSurahRetry((value) => value + 1)}>Retry</button></p>}
      {surahLoading && <p role="status">Finding the surah...</p>}
      {navigationError && <p className="local-page__error" role="alert">{navigationError}</p>}
      <div className="quran-reader__paper" ref={readerRef}>
        {pageError ? <p className="local-page__error" role="alert">Unable to load page: {pageError} <button type="button" onClick={() => setPageRetry((value) => value + 1)}>Retry</button></p> :
          !ayahs ? <p className="prayer-schedule__status" role="status">Loading Quran page...</p> :
            groups.map(({ surah, ayahs: verses }) => (
              <section className="quran-reader__surah" key={surah.number} data-surah={surah.number}>
                <h4><span lang="ar" dir="rtl">{surah.name}</span><small>{surah.englishName}</small></h4>
                <p lang="ar" dir="rtl" className="quran-reader__verses">
                  {verses.map((ayah) => <span key={ayah.number}>{ayah.text} <span className="quran-reader__verse-number" aria-label={`verse ${ayah.numberInSurah}`}>۝{verseNumber.format(ayah.numberInSurah)}</span>{' '}</span>)}
                </p>
              </section>
            ))}
      </div>
      <div className="quran-reader__pagination">
        <button type="button" disabled={page === 1} onClick={() => goToPage(page - 1)}>← Previous page</button>
        <span>Page {page} of {QURAN_PAGES}</span>
        <button type="button" disabled={page === QURAN_PAGES} onClick={() => goToPage(page + 1)}>Next page →</button>
      </div>
      <p className="quran-reader__source">Arabic text: <a href="https://tanzil.net/" target="_blank" rel="noreferrer">Tanzil Project</a>, © 2007–2021, <a href="https://tanzil.net/docs/text_license" target="_blank" rel="noreferrer">CC BY 3.0 and text license</a>. Provided by <a href="https://alquran.cloud/" target="_blank" rel="noreferrer">Al Quran Cloud</a>. Page numbers follow its 604-page edition; text is displayed as supplied.</p>
    </section>
  );
}
