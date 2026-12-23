// Copy button of the install commands, and the live 3D office in the hero.
for (const button of document.querySelectorAll('[data-copy]')) {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(button.dataset.copy); } catch { return; }
    button.textContent = button.dataset.done;
    setTimeout(() => { button.textContent = label; }, 1800);
  });
}

// The still picture stays on phones, with reduced motion, on data saving and where 3D is not available.
const host = document.querySelector('[data-office]');
const has3d = () => { try { return Boolean(document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })); } catch { return false; } };
const wanted = host && matchMedia('(min-width: 1024px) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
if (wanted) {
  const load = () => { if (has3d()) import('/assets/office/office.js').then(({ mount }) => mount(host)).catch(() => {}); };
  if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 1500 }); else setTimeout(load, 300);
}

// Marks the menu link of the section on screen.
const links = new Map([...document.querySelectorAll('.nav__item > .nav__link')].map((link) => [link.hash.slice(1), link]));
const spy = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) links.get(target.id)?.setAttribute('aria-current', 'page');
    else links.get(target.id)?.removeAttribute('aria-current');
  }
}, { rootMargin: '-45% 0px -54% 0px' });
for (const id of links.keys()) spy.observe(document.getElementById(id));
