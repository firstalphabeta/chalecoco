// ===== CONFIG =====
const WHATSAPP = '233531014722';            // 0531014722 in international format
const API = 'https://script.google.com/macros/s/AKfycbz3VNlJM_djryzGkxG2g-oXGPGbXYJQLyOVov2NRWsb9KGJt2t9ba9yioSuIaqKTJhwZg/exec';
const SOCIAL_LINKS = {
  instagram: 'https://www.instagram.com/chalecocogh?jplx=MTIyM2dtMXhyMWZ1NQ%3D%3D&utm_source=qr',
  facebook: 'https://www.facebook.com/share/1EnE5HpKDB/?mibextid=wwXIfr',
  tiktok: 'https://www.tiktok.com/@chalecocogh?_r=1&_t=ZS-9BxeVDvFhDg'
};
// ==================
const $ = (s, r = document) => r.querySelector(s), stage = $('#stage');
let whatsapp = WHATSAPP;
const wa = (t) => `https://wa.me/${whatsapp}?text=${encodeURIComponent(t)}`;

function applySiteSettings(settings = {}) {
  whatsapp = /^\d{8,15}$/.test(settings.whatsapp || '') ? settings.whatsapp : WHATSAPP;
  document.querySelectorAll('[data-wa]').forEach(a => a.href = wa("Hi ChaleCoco! I'd like to place an order."));
  const phone = document.querySelector('.num a[href^="tel:"]');
  if (phone) {
    phone.href = `tel:+${whatsapp}`;
    phone.textContent = whatsapp.startsWith('233') ? `0${whatsapp.slice(3)}` : `+${whatsapp}`;
  }
  document.querySelectorAll('[data-social]').forEach(link => {
    const url = settings[link.dataset.social] || SOCIAL_LINKS[link.dataset.social] || '';
    const validUrl = (() => {
      try { return new URL(url).protocol === 'https:'; } catch { return false; }
    })();
    if (validUrl) {
      link.href = url;
      link.removeAttribute('aria-disabled');
      link.setAttribute('aria-label', link.dataset.social);
    } else {
      link.href = '#';
      link.setAttribute('aria-disabled', 'true');
      link.setAttribute('aria-label', `${link.dataset.social} (coming soon)`);
    }
  });
}

function track(event, productId = '') {
  if (!API) return;
  let sessionId = sessionStorage.getItem('chalecoco-session');
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    sessionStorage.setItem('chalecoco-session', sessionId);
  }
  const endpoint = new URL(API);
  endpoint.searchParams.set('track', event);
  endpoint.searchParams.set('sid', sessionId);
  endpoint.searchParams.set('referrer', document.referrer ? new URL(document.referrer).hostname : 'Direct');
  endpoint.searchParams.set('path', location.pathname);
  if (productId) endpoint.searchParams.set('product', productId);
  new Image().src = endpoint.href;
}

track('page_view');

// Products (from Google Sheet via Apps Script, or local file)
function loadProductsJsonp() {
  return new Promise((resolve, reject) => {
    const callback = `__chaleCoco_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement('script');
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      delete window[callback];
      script.remove();
    };
    window[callback] = data => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('The Apps Script product request failed.'));
    };
    script.src = `${API}?action=list&callback=${callback}`;
    timer = setTimeout(() => {
      cleanup();
      reject(new Error('The Apps Script product request timed out.'));
    }, 12000);
    document.head.appendChild(script);
  });
}

async function loadProducts() {
  try {
    let j;
    if (API) {
      j = await loadProductsJsonp();
    } else {
      const r = await fetch('products.json', { cache: 'no-store' });
      if (!r.ok) throw new Error(`Product request failed: ${r.status}`);
      j = await r.json();
    }
    return {
      products: (j.products || j).filter(p => p.active !== false && p.active !== 'FALSE'),
      settings: j.settings || {}
    };
  } catch (e) {
    if (!API) throw e;
    console.warn('Using the local product list after the Apps Script request failed.', e);
    const r = await fetch('products.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(`Local product request failed: ${r.status}`);
    const j = await r.json();
    return { products: (j.products || j).filter(p => p.active !== false && p.active !== 'FALSE'), settings: {} };
  }
}
loadProducts().then(({ products, settings }) => {
  applySiteSettings(settings);
  $('#list').innerHTML = products.map(p => `<article class="product-card" data-product="${esc(p.id)}">
    <div class="product-photo">
      <img src="${esc(p.image || '')}" alt="${esc(p.name)}" draggable="false" onerror="this.hidden=true;this.parentElement.classList.add('missing')">
      <span class="qty">${esc(p.qty || '')}</span><svg class="photo-fallback" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="10" width="26" height="18" rx="2"></rect><path d="M11 10V6h10v4M3 16h26M13 16v3h6v-3"></path></svg>
    </div>
    <div class="product-info">
      <h3>${esc(p.name)}</h3><p class="product-tagline">${esc(p.tagline || '')}</p>
      <p class="product-desc">${esc(p.desc || '')}</p>
      <div class="product-order">${p.price ? `<span class="price">GH₵ ${esc(p.price)}</span>` : ''}<a target="_blank" rel="noopener" href="${esc(wa(`Hi ChaleCoco! I'd like to order: ${p.name}`))}">Order &rarr;</a></div>
    </div>
  </article>`).join('');
}).catch(e => {
  console.error('Could not load products.', e);
  $('#list').textContent = 'Products could not be loaded. Please try again later.';
});

function trackProductLinks() {
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="https://wa.me/"]');
    if (!link) return;
    track('whatsapp_click', link.closest('[data-product]')?.dataset.product || '');
  });
}
trackProductLinks();
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Stepped scenes: one gesture = one scene
const N = 5, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; let s = 0, lock = 0, acc = 0, last = 0, lastDelta = 0, introActive = true;
const nav = $('nav'), menuToggle = $('.menu-toggle');
const benefitSvg = $('.benefit-lines'), benefitCoconut = $('.coco'), benefitCards = [...document.querySelectorAll('.benefit')];
let benefitTimer = 0, benefitRefreshTimer = 0;
function positionBenefitLines() {
  const area = stage.getBoundingClientRect();
  const coconutRect = benefitCoconut.getBoundingClientRect();
  const coconut = {
    left: coconutRect.left - area.left,
    right: coconutRect.right - area.left,
    top: coconutRect.top - area.top,
    bottom: coconutRect.bottom - area.top
  };
  benefitSvg.setAttribute('viewBox', `0 0 ${area.width} ${area.height}`);
  benefitCards.forEach(card => {
    const dotRect = $('.benefit-dot', card).getBoundingClientRect();
    const x = dotRect.left + dotRect.width / 2 - area.left;
    const y = dotRect.top + dotRect.height / 2 - area.top;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const edges = [
      { x: coconut.left, y: clamp(y, coconut.top, coconut.bottom) },
      { x: coconut.right, y: clamp(y, coconut.top, coconut.bottom) },
      { x: clamp(x, coconut.left, coconut.right), y: coconut.top },
      { x: clamp(x, coconut.left, coconut.right), y: coconut.bottom }
    ];
    const edge = edges.reduce((nearest, point) =>
      Math.hypot(x - point.x, y - point.y) < Math.hypot(x - nearest.x, y - nearest.y) ? point : nearest);
    const dx = edge.x - x, dy = edge.y - y;
    let path;
    if (Math.abs(dx) < 1) {
      path = `M ${x} ${y} V ${edge.y}`;
    } else if (Math.abs(dy) < 1) {
      path = `M ${x} ${y} H ${edge.x}`;
    } else {
      const radius = Math.min(10, Math.abs(dx) / 2, Math.abs(dy) / 2);
      const verticalTurn = edge.y - Math.sign(dy) * radius;
      const horizontalTurn = x + Math.sign(dx) * radius;
      path = `M ${x} ${y} V ${verticalTurn} Q ${x} ${edge.y} ${horizontalTurn} ${edge.y} H ${edge.x}`;
    }
    $(`[data-benefit-line="${card.dataset.benefit}"]`, benefitSvg)
      .setAttribute('d', path);
  });
}
function scheduleBenefitLines() {
  clearTimeout(benefitTimer);
  stage.removeAttribute('data-benefits-ready');
  if (reduce) {
    positionBenefitLines();
    stage.dataset.benefitsReady = 'true';
    return;
  }
  benefitTimer = setTimeout(() => {
    if (s !== 2) return;
    positionBenefitLines();
    stage.dataset.benefitsReady = 'true';
  }, 900);
}
function closeMenu() { nav.removeAttribute('data-open'); menuToggle.setAttribute('aria-expanded', 'false'); menuToggle.setAttribute('aria-label', 'Open navigation menu'); }
menuToggle.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
  nav.dataset.open = String(open);
});
function go(n) { if (introActive) return; n = Math.max(0, Math.min(N - 1, n)); if (n === s) return; s = n; stage.dataset.s = n;
  if (n === 2) scheduleBenefitLines();
  else { clearTimeout(benefitTimer); clearTimeout(benefitRefreshTimer); stage.removeAttribute('data-benefits-ready'); }
  lock = performance.now() + (reduce ? 0 : 500); }
function step(d) { if (performance.now() < lock) return; go(s + d); }
let introTimer = setTimeout(beginIntro, 3500);
Promise.all([document.fonts.ready, $('.coco img').decode()]).then(beginIntro).catch(e => { console.warn('Starting the intro without all assets ready.', e); beginIntro(); });
function beginIntro() {
  const root = document.documentElement;
  if (!root.classList.contains('intro')) return;
  clearTimeout(introTimer);
  root.classList.add('intro-run');
  root.classList.remove('intro');
  setTimeout(() => { root.classList.remove('intro-run'); introActive = false; }, reduce ? 20 : 1700);
}
function canScrollWithin(el, delta) {
  if (!el || el.scrollHeight <= el.clientHeight + 1) return false;
  return delta > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 1;
}
addEventListener('wheel', e => { const now = performance.now(), panel = e.target.closest('.p2, .cta');
  if (canScrollWithin(panel, e.deltaY)) { acc = 0; last = now; lastDelta = e.deltaY; return; }
  e.preventDefault();
  if (now - last > 160 || Math.abs(e.deltaY) > 1.6 * Math.abs(lastDelta) + 4) acc = 0;
  last = now; lastDelta = e.deltaY;
  if (now < lock || introActive) { acc = 0; return; }
  acc += e.deltaY; if (Math.abs(acc) > 24) { step(Math.sign(acc)); acc = 0; } }, { passive: false });
let touchStart = null;
addEventListener('touchstart', e => {
  if (e.touches.length !== 1) { touchStart = null; return; }
  const target = e.target;
  touchStart = {
    x: e.touches[0].clientX,
    y: e.touches[0].clientY,
    panel: target.closest('.p2, .cta'),
    interactive: !!target.closest('a, button, input, textarea, select, [contenteditable="true"], .links')
  };
}, { passive: true });
addEventListener('touchmove', e => {
  if (!touchStart || e.touches.length !== 1 || touchStart.interactive) return;
  const touch = e.touches[0], dx = touchStart.x - touch.clientX, dy = touchStart.y - touch.clientY;
  if (Math.abs(dy) <= 40 || Math.abs(dx) >= Math.abs(dy)) return;
  if (canScrollWithin(touchStart.panel, dy)) { touchStart.x = touch.clientX; touchStart.y = touch.clientY; return; }
  e.preventDefault();
  if (!introActive && performance.now() >= lock) step(Math.sign(dy));
  touchStart = null;
}, { passive: false });
addEventListener('touchend', () => { touchStart = null; }, { passive: true });
addEventListener('keydown', e => { const k = e.key;
  if (k === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') { closeMenu(); menuToggle.focus(); return; }
  if (e.target.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
  if (['ArrowDown', 'PageDown', ' '].includes(k)) { e.preventDefault(); step(1); } else if (['ArrowUp', 'PageUp'].includes(k)) { e.preventDefault(); step(-1); }
  else if (k === 'Home') go(0); else if (k === 'End') go(N - 1); });
document.addEventListener('pointerdown', e => { if (menuToggle.getAttribute('aria-expanded') === 'true' && !nav.contains(e.target)) closeMenu(); });
addEventListener('resize', () => {
  if (innerWidth > 720 && innerWidth / innerHeight >= .9) closeMenu();
  if (s === 2) {
    positionBenefitLines();
    clearTimeout(benefitRefreshTimer);
    benefitRefreshTimer = setTimeout(() => { if (s === 2) positionBenefitLines(); }, reduce ? 20 : 900);
  }
});
document.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', e => {
  e.preventDefault(); go(+a.dataset.go);
  if (a.closest('nav')) { const wasOpen = menuToggle.getAttribute('aria-expanded') === 'true'; closeMenu(); if (wasOpen) menuToggle.focus(); }
}));
document.querySelectorAll('[data-social][aria-disabled="true"]').forEach(a => a.addEventListener('click', e => e.preventDefault()));
