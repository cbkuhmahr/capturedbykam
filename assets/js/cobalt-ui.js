/* Presentation-only enhancements, independent of booking, checkout and admin APIs. */
(() => {
  for (const menu of document.querySelectorAll('.cobalt-mobile-menu')) {
    menu.addEventListener('click', e => { if (e.target.closest('nav a')) menu.open = false; });
    menu.addEventListener('keydown', e => { if (e.key === 'Escape') { menu.open = false; menu.querySelector('summary')?.focus(); } });
  }
  const viewer = document.querySelector('.cobalt-viewer');
  const tiles = [...document.querySelectorAll('[data-portfolio-photo]')];
  if (!viewer || !tiles.length) return;
  let index = 0, origin, touchStart;
  const image = viewer.querySelector('img');
  const show = i => {
    index = (i + tiles.length) % tiles.length;
    const source = tiles[index].querySelector('img');
    image.src = source.getAttribute('src');
    image.alt = source.alt;
    viewer.querySelector('output').textContent = `${index + 1} / ${tiles.length}`;
    if (!viewer.open) { origin = document.activeElement; viewer.showModal(); viewer.querySelector('[data-close]').focus(); }
  };
  tiles.forEach((tile, i) => tile.addEventListener('click', () => show(i)));
  viewer.querySelector('[data-previous]').addEventListener('click', () => show(index - 1));
  viewer.querySelector('[data-next]').addEventListener('click', () => show(index + 1));
  viewer.querySelector('[data-close]').addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => origin?.focus());
  viewer.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
  });
  viewer.addEventListener('touchstart', e => { touchStart = e.changedTouches[0].clientX; }, { passive: true });
  viewer.addEventListener('touchend', e => { if (touchStart == null) return; const dx = touchStart - e.changedTouches[0].clientX; touchStart = null; if (Math.abs(dx) > 50) show(index + Math.sign(dx)); }, { passive: true });
})();
