import { repo } from './content.mjs';

const site = 'https://framecrew.flagraph.com';
const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const arrow = '<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg>';
const chev = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const mark = '<svg class="crew-mark" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M16 2a14 14 0 1 0 0 28 14 14 0 0 0 0-28m0 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8m-7 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8m14 0a4 4 0 1 1 0 8 4 4 0 0 1 0-8m-7 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6"/></svg>';
const commands = ['git clone https://github.com/celikkalper/framecrew.git', 'cd framecrew', 'npm run office'];

export function page(lang, c) {
  const { nav, mega, hero, office, steps, crew, channels, tools, install, faq, close, footer } = c;
  const megaLink = (id) => `<a href="#${id}">${esc(mega.items[id][0])}<span>${esc(mega.items[id][1])}</span></a>`;
  const room = (id) => `
          <article class="card card--row card--open m-nolift span-4">
            <h3>${esc(crew.rooms[id][0])}</h3>
            <p>${esc(crew.rooms[id][1])}</p>
            <div class="panel"><img class="frame__img" src="/assets/img/room-${id}.webp" alt="" width="870" height="522" loading="lazy"></div>
          </article>`;
  return `<!doctype html>
<html lang="${lang}" data-type="software" data-radius="soft" data-buttons="tonal" data-motion>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.description)}">
<meta name="site-kind" content="software">
<meta name="page-type" content="software">
<link rel="canonical" href="${site}${c.path}">
<link rel="alternate" hreflang="en" href="${site}/">
<link rel="alternate" hreflang="tr" href="${site}/tr/">
<link rel="alternate" hreflang="x-default" href="${site}/">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(c.title)}">
<meta property="og:description" content="${esc(c.description)}">
<meta property="og:url" content="${site}${c.path}">
<meta property="og:image" content="${site}/assets/img/share-${lang}.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/onest-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/system.css">
<link rel="stylesheet" href="/assets/ui/cards.css">
<link rel="stylesheet" href="/assets/motion/motion.css">
<link rel="stylesheet" href="/assets/backgrounds/backgrounds.css">
<link rel="stylesheet" href="/assets/layout/layout.css">
<link rel="stylesheet" href="/assets/icons/icon.css">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<!-- kind: software
     deal: hero collage (its window is the live office), nav nav-mega, close close-word, footer footer-columns, rhythm surface-pairs, buttons tonal; palette the office's own; type onest
     screens: hero 1, office 1, steps 1, crew 2, channels 1, tools 1, install 1, questions 1, closing 1 -->
<header class="nav">
  <div class="wrap nav__bar">
    <a class="skip" href="#top">${esc(c.skip)}</a>
    <a class="nav__logo" href="#top">${mark}Framecrew</a>
    <nav class="nav__links" aria-label="${esc(c.menu)}">
      <div class="nav__item">
        <a class="nav__link" href="#office">${esc(nav.office)} ${chev}</a>
        <div class="nav__menu"><div class="wrap grid">
          <div class="menu-col span-3"><p class="t-label">${esc(mega.produce)}</p>${megaLink('steps')}${megaLink('crew')}</div>
          <div class="menu-col span-3"><p class="t-label">${esc(mega.run)}</p>${megaLink('channels')}${megaLink('tools')}${megaLink('install')}</div>
          <a class="menu-card span-3 start-10" href="/demo/">
            <div class="panel"><img class="frame__img" src="/assets/img/office.webp" alt="" width="1320" height="840" loading="lazy"></div>
            <span class="t-card">${esc(mega.card[0])}</span><span class="t-small muted">${esc(mega.card[1])}</span>
          </a>
        </div></div>
      </div>
      <div class="nav__item"><a class="nav__link" href="#steps">${esc(nav.steps)}</a></div>
      <div class="nav__item"><a class="nav__link" href="#crew">${esc(nav.crew)}</a></div>
      <div class="nav__item"><a class="nav__link" href="#tools">${esc(nav.tools)}</a></div>
      <div class="nav__item"><a class="nav__link" href="#questions">${esc(nav.questions)}</a></div>
    </nav>
    <div class="nav__actions">
      <a class="nav__link" href="${c.other.path}" hreflang="${c.other.lang}" lang="${c.other.lang}">${c.other.label}</a>
      <a class="btn btn--primary" href="#install">${esc(c.main)}</a>
    </div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="${esc(c.menu)}">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
    </button>
  </div>
</header>

<main id="top">
  <section class="hero hero--collage" aria-labelledby="hero-h">
    <div class="wrap"><div class="hero-text grid hero__grid">
      <div class="hero__text span-6">
        <h1 id="hero-h">${esc(hero.h1)}</h1>
        <p class="hero__lead">${esc(hero.lead)}</p>
        <div class="btn-row"><a class="btn btn--primary" href="#install">${esc(c.main)}${arrow}</a><a class="btn btn--secondary" href="/demo/">${esc(hero.demo)}</a></div>
        <p class="hero__proof">${esc(hero.proof)}</p>
      </div>
      <div class="hero__art span-6 start-7" data-office data-visual>
        <img class="hero__still" src="/assets/img/office.webp" alt="${esc(hero.art)}" width="1320" height="840" fetchpriority="high">
      </div>
    </div></div>
  </section>

  <section class="section" id="office" aria-labelledby="office-h">
    <div class="wrap">
      <div class="section-head"><h2 id="office-h">${esc(office.h2)}</h2><p>${esc(office.p)}</p></div>
      <a class="frame frame--photo fill m-zoom screen" href="/demo/" aria-label="${esc(hero.demo)}">
        <img class="frame__img" src="/assets/img/office-${lang}.webp" srcset="/assets/img/office-${lang}-1280.webp 1280w, /assets/img/office-${lang}.webp 2560w" sizes="(min-width: 1440px) 1280px, 92vw" alt="${esc(office.alt)}" width="2560" height="1156" loading="lazy">
      </a>
    </div>
  </section>

  <section class="section ground-surface" id="steps" aria-labelledby="steps-h">
    <div class="wrap">
      <div class="section-head"><h2 id="steps-h">${esc(steps.h2)}</h2><p>${esc(steps.p)}</p></div>
      <ol class="flow fill">
        ${steps.flow.map((row, index) => `<li><h3>${esc(steps.rows[index])}</h3><ol>${row.map((item) => `<li${item.you ? ' class="is-you"' : ` data-room="${item.department}"`}>${esc(item.text)}</li>`).join('')}</ol></li>`).join('\n        ')}
      </ol>
    </div>
  </section>

  <section class="section ground-surface g2" id="crew" aria-labelledby="crew-h">
    <div class="wrap">
      <div class="group">
        <div class="section-head"><h2 id="crew-h">${esc(crew.h2)}</h2></div>
        <div class="grid">${['strategy', 'content', 'production'].map(room).join('')}
        </div>
      </div>
      <div class="grid">${['design', 'publishing', 'analysis'].map(room).join('')}
      </div>
    </div>
  </section>

  <section class="section" id="channels" aria-labelledby="channels-h">
    <div class="wrap">
      <div class="grid grid--top fill">
        <div class="span-6 split-col">
          <h2 id="channels-h">${esc(channels.h2)}</h2>
          <p class="t-lead">${esc(channels.p)}</p>
          <ul class="facts">${channels.facts.map((fact) => `<li>${esc(fact)}</li>`).join('')}</ul>
        </div>
        <div class="frame frame--fill span-6 start-7 phone-frame"><img src="/assets/img/phone-${lang}.webp" alt="${esc(channels.alt)}" width="780" height="1688" loading="lazy"></div>
      </div>
    </div>
  </section>

  <section class="section" id="tools" aria-labelledby="tools-h">
    <div class="wrap">
      <div class="section-head"><h2 id="tools-h">${esc(tools.h2)}</h2><p>${esc(tools.p)}</p></div>
      <div class="grid">${[tools.ai, tools.accounts].map(({ title, text, rows }) => `
        <article class="card card--row card--open m-nolift span-6"><h3>${esc(title)}</h3><p>${esc(text)}</p>
          <ul class="tools">${rows.map(([id, name, note]) => `<li><img src="/assets/icons/${id}.svg" alt="" width="28" height="28" loading="lazy"><b>${esc(name)}</b><span>${esc(note)}</span></li>`).join('')}</ul></article>`).join('')}
      </div>
    </div>
  </section>

  <section class="section ground-surface" id="install" aria-labelledby="install-h">
    <div class="wrap">
      <div class="section-head section-head--split"><div><h2 id="install-h">${esc(install.h2)}</h2></div><a class="btn btn--secondary" href="${repo}">${esc(install.source)}</a></div>
      <div class="grid">
        ${install.steps.map(([title, text], index) => `<article class="card card--row m-nolift span-4"><span class="step-num">${index + 1}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>
          ${index === 0
    ? `<div class="panel panel--flush terminal"><pre><code>${commands.map((line) => `<span>${esc(line).replace('celikkalper/', 'celikkalper/<wbr>')}</span>`).join('\n')}</code></pre><button type="button" class="copy" data-copy="${esc(commands.join('\n'))}" data-done="${esc(install.copied)}">${esc(install.copy)}</button></div>`
    : `<div class="panel panel--flush chat"><p class="chat__me">${esc(install.chat[index - 1][0])}</p><p class="chat__crew">${esc(install.chat[index - 1][1])}</p></div>`}
        </article>`).join('\n        ')}
      </div>
    </div>
  </section>

  <section class="section" id="questions" aria-labelledby="questions-h">
    <div class="wrap">
      <div class="grid grid--top">
        <div class="span-6 stack-4"><h2 id="questions-h">${esc(faq.h2)}</h2><p class="t-lead muted">${esc(faq.p)}</p>
          <div class="frame frame--photo founder"><img class="frame__img" src="/assets/img/founder.webp" alt="${esc(faq.alt)}" width="1280" height="800" loading="lazy"></div></div>
        <div class="faq span-6 start-7">${faq.items.map(([q, a]) => `<div class="faq__item"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('')}</div>
      </div>
    </div>
  </section>
</main>

<footer class="footer closing" id="contact" aria-labelledby="close-h">
  <div class="wrap">
    <div class="closing__cta close--word">
      <div class="section-head--split">
        <div><h2 id="close-h">${esc(close.h2)}</h2><p class="t-lead">${esc(close.p)}</p></div>
        <a class="btn btn--primary" href="#install">${esc(c.main)}${arrow}</a>
      </div>
      <p class="close__word" aria-hidden="true">Framecrew</p>
    </div>
    <div class="closing__links">
      <div class="grid">
        <div class="span-6 stack-4"><a class="nav__logo" href="#top">${mark}Framecrew</a><p class="footer__lede">${esc(footer.lede)}</p></div>
        <div class="span-3 footer__col"><h4>${esc(footer.product)}</h4><ul><li><a href="#steps">${esc(nav.steps)}</a></li><li><a href="#crew">${esc(nav.crew)}</a></li><li><a href="/demo/">${esc(footer.links.demo)}</a></li></ul></div>
        <div class="span-3 footer__col"><h4>${esc(footer.project)}</h4><ul><li><a href="${repo}">${esc(footer.links.github)}</a></li><li><a href="${repo}/releases">${esc(footer.links.releases)}</a></li><li><a href="${repo}/blob/main/PRIVACY.md">${esc(footer.links.privacy)}</a></li></ul></div>
      </div>
      <div class="footer__legal"><span>&copy; 2026 Framecrew &nbsp; <a href="${repo}/blob/main/LICENSE">${esc(footer.links.license)}</a></span><span>${esc(footer.legal)}</span></div>
    </div>
  </div>
</footer>

<script type="module" src="/assets/system.js"></script>
<script type="module" src="/assets/motion/motion.js"></script>
<script type="module" src="/assets/layout/layout.js"></script>
<script type="module" src="/assets/site.js"></script>
</body>
</html>
`;
}
