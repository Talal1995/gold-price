// On single-column (phone) layouts the detail chart sits below a long list, so
// a selection would otherwise change something the user can't see.
export function revealOnSingleColumn(element) {
  if (!element || !window.matchMedia('(max-width: 760px)').matches) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => {
    element.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  });
}
