/* BLUE TAJ — FINAL ZERO-ERROR ENGINE (DARK OBSIDIAN & MOLTEN EMBER) */
document.addEventListener('DOMContentLoaded', async () => {
  if (window.location.protocol !== 'file:') {
    try {
      const [menuResponse, galleryResponse, settingsResponse, paymentResponse] = await Promise.all([fetch('/api/menu'), fetch('/api/gallery'), fetch('/api/settings'), fetch('/api/payment-config')]);
      if (menuResponse.ok) window.BLUE_TAJ_MENU = await menuResponse.json();
      if (galleryResponse.ok) window.BLUE_TAJ_GALLERY = await galleryResponse.json();
      if (settingsResponse.ok) window.BLUE_TAJ_SETTINGS = await settingsResponse.json();
      if (paymentResponse.ok) window.BLUE_TAJ_PAYMENT_ENABLED = (await paymentResponse.json()).onlineEnabled;
    } catch { /* Static preview uses the bundled catalog and photos. */ }
  }
  const FALLBACK_IMG = 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80';
  const ORDERS_KEY = 'bluetaj_ember_orders_v1';
  const SETTINGS_KEY = 'bluetaj_ember_settings_v1';
  let adminToken = '';
  const apiFetch = (path, options = {}) => fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}), ...(options.headers || {}) } });
  const readApiJson = async (response) => {
    const text = await response.text();
    if (!text) return null;
    try { return JSON.parse(text); }
    catch { throw new Error(`Server returned an unexpected response (HTTP ${response.status}). Please refresh and retry.`); }
  };

  const byId = (id) => document.getElementById(id);
  const on = (elOrId, ev, fn) => { const el = typeof elOrId === 'string' ? byId(elOrId) : elOrId; if (el) el.addEventListener(ev, fn); };
  const setText = (id, t) => { const el = byId(id); if (el) el.textContent = t; };
  const setHtml = (id, h) => { const el = byId(id); if (el) el.innerHTML = h; };
  const esc = (s) => String(s ?? '').replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>').replace(/"/g, '"');
  const money = (n) => `₹${(Number(n) || 0).toFixed(2).replace(/\.00$/, '')}`;

  let settings = (() => {
    try { return { whatsapp: '918290002007', deliveryFee: 40, ...(window.BLUE_TAJ_SETTINGS || {}), ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
    catch { return { whatsapp: '918290002007', deliveryFee: 40 }; }
  })();

  let savedOrders = (() => {
    try { const p = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]'); return Array.isArray(p) ? p : []; }
    catch { return []; }
  })();

  const categoriesData = window.BLUE_TAJ_MENU;
  const allDishes = categoriesData.flatMap((c) => c.dishes.map((d) => ({ ...d, catId: c.id, catName: c.name })));
  const tableNumbers = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10'];

  let galleryItems = [
    ['Paneer tikka at Blue Taj', 'paneer-tikka.jpg'], ['Pasta at Blue Taj', 'white-sauce-pasta.jpg'],
    ['Blue Taj pizza', 'blue-taj-pizza.jpg'], ['Restaurant seating', 'restaurant-seating.jpg'],
    ['Cold coffee', 'cold-coffee.jpg'], ['Blue Taj dining room', 'dining-room.jpg'],
    ['Spiced guava mocktail', 'guava-mocktail.jpg'], ['Bubblegum mocktail', 'bubblegum-mocktail.jpg'],
    ['Green apple mojito', 'green-apple-mojito.jpg'], ['Celebration dining room', 'celebration-room.jpg'],
    ['Dining table setting', 'dining-table.jpg'], ['Blue Taj entrance', 'restaurant-front.jpg'],
    ['Restaurant interior', 'interior-plants.jpg'], ['Restaurant dining and platter', 'restaurant-platter.jpg'],
    ['Warm restaurant ambience', 'warm-ambience.jpg'], ['Fresh vegetable wrap', 'veg-wrap.jpg'],
    ['Fresh lemon soda', 'lemon-soda.jpg'], ['Dining and dumplings', 'restaurant-dumplings.jpg']
  ].map(([title, file]) => ({ title, category: 'ambience', img: `assets/gallery/${file}` }));
  if (Array.isArray(window.BLUE_TAJ_GALLERY)) galleryItems = window.BLUE_TAJ_GALLERY;

  const defaultReviews = [
    { name: 'Riya Sharma', rating: 5, text: 'Scanned the QR on Table T4 at BLUE TAJ and ordered Dal Baati directly — zero wait and piping hot service!', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80' },
    { name: 'Aman Verma', rating: 5, text: 'Best fine dining restaurant in town! Every Punjabi tandoor dish and South Indian dosa tastes extraordinary.', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80' },
    { name: 'Neha Gupta', rating: 5, text: 'BLUE TAJ sets a whole new standard. The chilled drinks, sizzling Chinese starters, and table ordering are seamless!', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80' }
  ];

  let activeCategoryObj = categoriesData[0];
  let homeMenuCatObj = categoriesData[0];
  let orderBrowserCat = categoriesData[0].id;
  let orderMode = 'Dine In';
  let fulfillType = 'Pickup';
  let paymentMethod = 'cod';
  let cart = [];
  let isAdminAuthed = false;

  const toastEl = byId('toast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function init3DTilt(elements) {
    if (!elements) return;
    elements.forEach((el) => {
      if (!el || el.dataset.tiltBound) return;
      el.dataset.tiltBound = 'true';
      el.addEventListener('mousemove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.transform = `perspective(950px) rotateX(${(0.5 - (e.clientY - r.top) / r.height) * 8}deg) rotateY(${((e.clientX - r.left) / r.width - 0.5) * 8}deg) translateY(-4px)`;
      });
      el.addEventListener('mouseleave', () => { el.style.transform = ''; });
    });
  }

  /* DUAL-PLATE ORBITAL SHOWCASE */
  class OrbitalShowcase {
    constructor(mountEl, opts = {}) {
      if (!mountEl) return;
      this.mountEl = mountEl;
      this.mode = opts.mode || 'menu';
      this.items = opts.items || [];
      this.chefFallback = opts.chefName || 'Chef Blue Taj';
      this.subRoleFallback = opts.subRole || 'BLUE TAJ Royal Kitchen';
      this.onOpenCategory = opts.onOpenCategory || null;
      this.onIndexChange = opts.onIndexChange || null;
      this.hintText = opts.hintText || '';
      this.currentIndex = 0;
      this.activeSlot = 'A';
      this.animTween = null;
      this.touchStartX = 0;
      this.buildDOM();
      this.bindEvents();
      if (this.items.length) this.setInstant(0);
    }

    buildDOM() {
      const isCat = this.mode === 'categories';
      const tab2 = isCat ? 'Specialties' : 'Ingredients';
      this.mountEl.innerHTML = `
        <div class="orbital-stage-shell">
          <svg class="stage-ribbon-svg" viewBox="0 0 1200 540" preserveAspectRatio="xMidYMid slice">
            <path class="stage-ribbon-path" d="M -80 260 A 380 380 0 0 0 640 -90" />
            <path class="stage-ribbon-dash" d="M -40 280 A 410 410 0 0 0 690 -80" />
          </svg>
          <div class="orbital-grid">
            <div class="orbital-plate-viewport">
              <div class="orbital-plate-halo"></div>
              <div class="plate-slot is-active ${isCat ? 'is-clickable' : ''}" data-slot="A"><img src="${FALLBACK_IMG}" alt="Dish A" /></div>
              <div class="plate-slot ${isCat ? 'is-clickable' : ''}" data-slot="B" style="opacity:0;"><img src="${FALLBACK_IMG}" alt="Dish B" /></div>
            </div>
            <div class="orbital-center">
              <span class="orbital-eyebrow">#1 Signature</span>
              <h2 class="orbital-title"><span class="orbital-title-top">SIGNATURE</span><span class="orbital-title-bottom">DELIGHT</span></h2>
              <div class="orbital-meta-row"></div>
              <div class="orbital-carousel-row">
                <button type="button" class="orbital-nav-btn" data-dir="-1"><i class="fa-solid fa-chevron-left"></i></button>
                <div class="orbital-thumbs-grid ${isCat ? 'cols-5' : 'cols-4'}"></div>
                <button type="button" class="orbital-nav-btn" data-dir="1"><i class="fa-solid fa-chevron-right"></i></button>
              </div>
              ${this.hintText ? `<p class="stage-hint"><i class="fa-solid fa-hand-pointer"></i> ${this.hintText}</p>` : ''}
            </div>
            <div class="orbital-info-card tilt-card">
              <div class="ov-tabs-bar">
                <button type="button" class="ov-tab-btn active" data-tab="overview">Overview</button>
                <button type="button" class="ov-tab-btn" data-tab="ingredients">${tab2}</button>
              </div>
              <div class="ov-body-panel active" data-panel="overview">
                <div class="rating-squircle"><span class="rating-num">4.9</span><i class="fa-solid fa-star"></i></div>
                <h4 class="ov-chef-title"></h4>
                <span class="ov-chef-sub"></span>
                <p class="ov-desc"></p>
                <div class="ov-footer-stats">
                  <button type="button" class="ov-like-btn"><i class="fa-regular fa-thumbs-up"></i> <span class="ov-likes-txt"></span></button>
                  <span class="ov-prep-txt"></span>
                </div>
              </div>
              <div class="ov-body-panel" data-panel="ingredients">
                <h4 class="ov-chef-title">${tab2}</h4>
                <ul class="ov-ingredients-list"></ul>
              </div>
            </div>
          </div>
        </div>
      `;
      this.shell = this.mountEl.querySelector('.orbital-stage-shell');
      this.ribbonPath = this.mountEl.querySelector('.stage-ribbon-path');
      this.halo = this.mountEl.querySelector('.orbital-plate-halo');
      this.slotA = this.mountEl.querySelector('[data-slot="A"]');
      this.slotB = this.mountEl.querySelector('[data-slot="B"]');
      this.eyebrow = this.mountEl.querySelector('.orbital-eyebrow');
      this.titleTop = this.mountEl.querySelector('.orbital-title-top');
      this.titleBottom = this.mountEl.querySelector('.orbital-title-bottom');
      this.metaRow = this.mountEl.querySelector('.orbital-meta-row');
      this.thumbsGrid = this.mountEl.querySelector('.orbital-thumbs-grid');
      this.ratingBox = this.mountEl.querySelector('.rating-squircle');
      this.ratingNum = this.mountEl.querySelector('.rating-num');
      this.chefTitle = this.mountEl.querySelector('.ov-chef-title');
      this.chefSub = this.mountEl.querySelector('.ov-chef-sub');
      this.descEl = this.mountEl.querySelector('.ov-desc');
      this.likesTxt = this.mountEl.querySelector('.ov-likes-txt');
      this.prepTxt = this.mountEl.querySelector('.ov-prep-txt');
      this.ingList = this.mountEl.querySelector('.ov-ingredients-list');
      init3DTilt([this.mountEl.querySelector('.orbital-info-card')]);
    }

    bindEvents() {
      this.mountEl.querySelectorAll('.orbital-nav-btn').forEach((b) => {
        b.addEventListener('click', () => this.goTo(this.currentIndex + Number(b.dataset.dir), Number(b.dataset.dir)));
      });
      this.mountEl.querySelectorAll('.ov-tab-btn').forEach((b) => {
        b.addEventListener('click', () => {
          this.mountEl.querySelectorAll('.ov-tab-btn').forEach((x) => x.classList.remove('active'));
          this.mountEl.querySelectorAll('.ov-body-panel').forEach((p) => p.classList.remove('active'));
          b.classList.add('active');
          this.mountEl.querySelector(`[data-panel="${b.dataset.tab}"]`).classList.add('active');
        });
      });
      on(this.mountEl.querySelector('.ov-like-btn'), 'click', () => { const cur = this.items[this.currentIndex]; if (cur) showToast(`You liked ${cur.name}!`); });
      if (this.mode === 'categories') {
        [this.slotA, this.slotB].forEach((s) => on(s, 'click', () => { const cur = this.items[this.currentIndex]; if (cur && this.onOpenCategory) this.onOpenCategory(cur.id); }));
      }
      this.shell.addEventListener('touchstart', (e) => { this.touchStartX = e.changedTouches[0].screenX; }, { passive: true });
      this.shell.addEventListener('touchend', (e) => { const d = e.changedTouches[0].screenX - this.touchStartX; if (Math.abs(d) > 48) this.goTo(this.currentIndex + (d < 0 ? 1 : -1), d < 0 ? 1 : -1); }, { passive: true });
    }

    setItems(newItems, chefName, subRole) {
      if (this.animTween) { this.animTween.kill(); this.animTween = null; }
      this.items = newItems || [];
      if (chefName) this.chefFallback = chefName;
      if (subRole) this.subRoleFallback = subRole;
      this.currentIndex = 0;
      if (this.items.length) this.setInstant(0);
    }

    renderThumbWindow() {
      const isCat = this.mode === 'categories';
      const max = isCat ? 5 : 4;
      const total = this.items.length;
      const start = total > max ? Math.min(Math.max(0, this.currentIndex - 1), total - max) : 0;
      const indices = [];
      for (let i = start; i < Math.min(start + max, total); i++) indices.push(i);

      this.thumbsGrid.innerHTML = indices.map((idx) => {
        const it = this.items[idx];
        return `<div class="orbital-thumb ${idx === this.currentIndex ? 'active' : ''}" data-idx="${idx}"><img src="${it.img}" alt="${esc(it.name)}" onerror="this.src='${FALLBACK_IMG}'" /><span class="thumb-name">${esc(it.name)}</span>${!isCat && it.price ? `<span class="thumb-price">₹${it.price}</span>` : ''}</div>`;
      }).join('');

      this.thumbsGrid.querySelectorAll('.orbital-thumb').forEach((card) => {
        const idx = Number(card.dataset.idx), it = this.items[idx];
        if (isCat) {
          card.addEventListener('mouseenter', () => { if (window.matchMedia('(hover: hover)').matches && idx !== this.currentIndex) this.goTo(idx, idx > this.currentIndex ? 1 : -1); });
          card.addEventListener('click', () => { if (this.onOpenCategory) this.onOpenCategory(it.id); });
        } else {
          card.addEventListener('click', () => { if (idx !== this.currentIndex) this.goTo(idx, idx > this.currentIndex ? 1 : -1); });
        }
      });
    }

    updateMeta(it, idx) {
      const isCat = this.mode === 'categories';
      this.eyebrow.textContent = it.rank || `#${idx + 1} SIGNATURE DISH`;
      this.titleTop.textContent = it.titleTop || 'SIGNATURE';
      this.titleBottom.textContent = it.titleBottom || it.name.toUpperCase();
      if (isCat) {
        this.metaRow.innerHTML = `<button type="button" class="btn-ember cat-open-trigger">Open ${esc(it.name)} <i class="fa-solid fa-arrow-right"></i></button><a href="#homeMenuSection" class="btn-outline"><i class="fa-solid fa-utensils"></i> Full Menu</a>`;
        on(this.metaRow.querySelector('.cat-open-trigger'), 'click', () => { if (this.onOpenCategory) this.onOpenCategory(it.id); });
      } else {
        this.metaRow.innerHTML = `<div class="price-pill-showcase"><span>Price</span><strong>₹${it.price}</strong></div><span class="meta-inline-chip"><i class="fa-regular fa-clock"></i> ${esc(it.prep)}</span><span class="meta-inline-chip"><i class="fa-solid fa-fire-flame-curved"></i> Flame Crafted</span>`;
      }
      this.ratingNum.textContent = it.rating;
      this.ratingBox.style.background = it.accent || 'linear-gradient(135deg,#ff9944,#ff5e1a)';
      this.chefTitle.textContent = it.chef || this.chefFallback;
      this.chefSub.textContent = it.subRole || this.subRoleFallback;
      this.descEl.textContent = it.desc;
      this.likesTxt.textContent = it.likes;
      this.prepTxt.innerHTML = `<i class="fa-regular fa-clock"></i> ${esc(it.prep)}`;
      this.ingList.innerHTML = (it.ingredients || []).map((x) => `<li>${esc(x)}</li>`).join('');
      this.ribbonPath.style.stroke = it.ribbon || 'rgba(255,106,34,0.18)';
      this.halo.style.background = `radial-gradient(circle,${(it.glowHex || '#ff6a22')}48 0%,transparent 72%)`;
    }

    setInstant(index) {
      this.currentIndex = (index + this.items.length) % this.items.length;
      const it = this.items[this.currentIndex];
      const act = this.activeSlot === 'A' ? this.slotA : this.slotB;
      const idl = this.activeSlot === 'A' ? this.slotB : this.slotA;
      const img = act.querySelector('img');
      img.src = it.img; img.onerror = () => { img.src = FALLBACK_IMG; };
      act.classList.add('is-active'); idl.classList.remove('is-active');
      if (typeof gsap !== 'undefined') {
        gsap.set(act, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1 });
        gsap.set(idl, { x: 320, y: -240, rotation: 55, scale: 0.78, opacity: 0 });
        gsap.set([this.titleTop, this.titleBottom], { clipPath: 'inset(0% 0% 0% 0%)', x: 0, opacity: 1 });
        gsap.set(this.ratingBox, { scale: 1, opacity: 1 });
      } else { act.style.opacity = '1'; idl.style.opacity = '0'; }
      this.updateMeta(it, this.currentIndex);
      this.renderThumbWindow();
      if (this.onIndexChange) this.onIndexChange(this.currentIndex);
    }

    goTo(target, dir = 1) {
      if (!this.items.length) return;
      const next = (target + this.items.length) % this.items.length;
      if (next === this.currentIndex) return;
      if (this.animTween) { this.animTween.kill(); this.animTween = null; }
      const outEl = this.activeSlot === 'A' ? this.slotA : this.slotB;
      const inEl = this.activeSlot === 'A' ? this.slotB : this.slotA;
      this.activeSlot = this.activeSlot === 'A' ? 'B' : 'A';
      this.currentIndex = next;
      const it = this.items[next];
      const img = inEl.querySelector('img');
      img.src = it.img; img.onerror = () => { img.src = FALLBACK_IMG; };
      outEl.classList.remove('is-active'); inEl.classList.add('is-active');
      this.renderThumbWindow();
      if (this.onIndexChange) this.onIndexChange(this.currentIndex);
      if (typeof gsap === 'undefined') { this.setInstant(next); return; }

      const cx = -30, cy = -350, R = 351, rest = 85.1, exitD = dir >= 0 ? 152 : 18, enterD = dir >= 0 ? 18 : 152;
      const rad = (d) => (d * Math.PI) / 180;
      const st = { p: 0 };
      const tl = gsap.timeline({ onComplete: () => { gsap.set(outEl, { opacity: 0 }); this.animTween = null; } });
      tl.to(st, {
        p: 1, duration: 0.8, ease: 'power3.inOut',
        onUpdate: () => {
          const t = st.p;
          const od = rest + (exitD - rest) * t;
          gsap.set(outEl, { x: cx + R * Math.cos(rad(od)), y: cy + R * Math.sin(rad(od)), rotation: (dir >= 0 ? -52 : 52) * t, scale: 1 - 0.18 * t, opacity: Math.max(0, 1 - Math.pow(t, 1.55) * 1.15) });
          const id = enterD + (rest - enterD) * t;
          gsap.set(inEl, { x: cx + R * Math.cos(rad(id)), y: cy + R * Math.sin(rad(id)), rotation: (dir >= 0 ? 55 : -55) * (1 - t), scale: 0.8 + 0.2 * t, opacity: Math.min(1, Math.pow(t, 0.72) * 1.15) });
        }
      }, 0);
      tl.to([this.titleTop, this.titleBottom], { clipPath: dir >= 0 ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)', x: dir >= 0 ? -18 : 18, duration: 0.28, stagger: 0.04 }, 0)
        .to(this.ratingBox, { scale: 0.76, opacity: 0.2, duration: 0.24 }, 0.04)
        .add(() => { this.updateMeta(it, next); gsap.set([this.titleTop, this.titleBottom], { clipPath: dir >= 0 ? 'inset(0% 100% 0% 0%)' : 'inset(0% 0% 0% 100%)', x: dir >= 0 ? 22 : -22 }); }, 0.32)
        .to([this.titleTop, this.titleBottom], { clipPath: 'inset(0% 0% 0% 0%)', x: 0, duration: 0.44, stagger: 0.06, ease: 'power3.out' }, 0.33)
        .to(this.ratingBox, { scale: 1, opacity: 1, duration: 0.42, ease: 'back.out(1.6)' }, 0.34);
      this.animTween = tl;
    }
  }

  /* ORBITAL INSTANCES & CATEGORY ROUTING */
  const homeView = byId('homeView');
  const categoryPageView = byId('categoryPageView');

  function renderPriceStrip(el, dishes, inst) {
    if (!el || !inst) return;
    el.innerHTML = dishes.map((d, i) => `<div class="price-strip-item ${i === inst.currentIndex ? 'active' : ''}" data-strip-idx="${i}"><span class="strip-item-name">${esc(d.name)}</span><div class="strip-item-footer"><span class="strip-price-label">PRICE</span><span class="strip-price-val">₹${d.price}</span></div></div>`).join('');
    el.querySelectorAll('.price-strip-item').forEach((c) => c.addEventListener('click', () => { const idx = Number(c.dataset.stripIdx); inst.goTo(idx, idx > inst.currentIndex ? 1 : -1); }));
  }
  function updateStrip(el, idx) { if (el) el.querySelectorAll('.price-strip-item').forEach((c, i) => c.classList.toggle('active', i === idx)); }

  new OrbitalShowcase(byId('categoriesShowcaseMount'), { mode: 'categories', items: categoriesData, hintText: 'Tap any category to open its dedicated menu & food order page', onOpenCategory: (id) => openCategoryPage(id) });

  const homeMenuStripEl = byId('homeMenuIndexStrip');
  const homeMenuShowcase = new OrbitalShowcase(byId('homeMenuMount'), { mode: 'menu', items: homeMenuCatObj.dishes, chefName: homeMenuCatObj.chef, subRole: homeMenuCatObj.subRole, hintText: 'Swipe, click arrows, or select any dish below to spin the menu', onIndexChange: (idx) => updateStrip(homeMenuStripEl, idx) });
  renderPriceStrip(homeMenuStripEl, homeMenuCatObj.dishes, homeMenuShowcase);

  const homeMenuCatTabs = byId('homeMenuCatTabs');
  homeMenuCatTabs.innerHTML = categoriesData.map((c, i) => `<button type="button" class="filter-pill ${i === 0 ? 'active' : ''}" data-home-cat="${c.id}">${esc(c.name)}</button>`).join('');
  homeMenuCatTabs.addEventListener('click', (e) => {
    const b = e.target.closest('.filter-pill'); if (!b) return;
    homeMenuCatTabs.querySelectorAll('.filter-pill').forEach((x) => x.classList.remove('active')); b.classList.add('active');
    const found = categoriesData.find((c) => c.id === b.dataset.homeCat); if (!found) return;
    homeMenuCatObj = found; homeMenuShowcase.setItems(found.dishes, found.chef, found.subRole); renderPriceStrip(homeMenuStripEl, found.dishes, homeMenuShowcase);
  });

  const catMenuStripEl = byId('catMenuIndexStrip');
  const catMenuShowcase = new OrbitalShowcase(byId('catMenuMount'), { mode: 'menu', items: activeCategoryObj.dishes, chefName: activeCategoryObj.chef, subRole: activeCategoryObj.subRole, hintText: 'Swipe, click arrows, or select any dish below to spin the menu', onIndexChange: (idx) => updateStrip(catMenuStripEl, idx) });

  const catQuickSwitcher = byId('catQuickSwitcher');
  function openCategoryPage(catId) {
    const found = categoriesData.find((c) => c.id === catId); if (!found) return;
    activeCategoryObj = found;
    homeView.classList.add('hidden-view'); categoryPageView.classList.remove('hidden-view');
    catQuickSwitcher.innerHTML = categoriesData.map((c) => `<button type="button" class="quick-cat-pill ${c.id === found.id ? 'active' : ''}" data-switch-cat="${c.id}">${esc(c.name)}</button>`).join('');
    setText('catMenuHeading', `${found.name} Menu`); setText('catMenuSub', `Exclusive ${found.name} specialties — ${found.subRole}`); setText('catOrderHeading', `Order ${found.name} (Table / Takeaway)`);
    catMenuShowcase.setItems(found.dishes, found.chef, found.subRole); renderPriceStrip(catMenuStripEl, found.dishes, catMenuShowcase); renderCategoryQuickOrderList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goHome(scrollTo = null) {
    categoryPageView.classList.add('hidden-view'); homeView.classList.remove('hidden-view');
    if (scrollTo) setTimeout(() => { const el = byId(scrollTo); if (el) el.scrollIntoView({ behavior: 'smooth' }); }, 60);
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  on('backToHomeBtn', 'click', () => goHome('categoriesSection'));
  ['brandHomeLink', 'navHomeLink', 'footerHomeLink', 'footerQuickHome'].forEach((id) => on(id, 'click', (e) => { e.preventDefault(); goHome(); }));
  on('navCatLink', 'click', (e) => { e.preventDefault(); goHome('categoriesSection'); });
  on('navMenuLink', 'click', (e) => { e.preventDefault(); if (!categoryPageView.classList.contains('hidden-view')) byId('catMenuSection').scrollIntoView({ behavior: 'smooth' }); else goHome('homeMenuSection'); });
  on('navOrderLink', 'click', (e) => { e.preventDefault(); goHome('directOrderSection'); });
  on(catQuickSwitcher, 'click', (e) => { const b = e.target.closest('.quick-cat-pill'); if (b) openCategoryPage(b.dataset.switchCat); });
  on('footerCatLinks', 'click', (e) => { const l = e.target.closest('[data-open-cat]'); if (l) { e.preventDefault(); openCategoryPage(l.dataset.openCat); } });

  /* DIRECT TABLE & TAKEAWAY ORDERING + QR AUTO-SELECT */
  const orderBrowserList = byId('orderBrowserList');
  const orderBrowserCatTabs = byId('orderBrowserCatTabs');
  const orderMenuSearch = byId('orderMenuSearch');
  const tableChipsGrid = byId('tableChipsGrid');
  const selectedTableInput = byId('selectedTableInput');
  const qrActiveBanner = byId('qrActiveBanner');

  tableChipsGrid.innerHTML = tableNumbers.map((t, i) => `<button type="button" class="table-chip ${i === 0 ? 'active' : ''}" data-table="${t}">${t}</button>`).join('');

  function selectTableNumber(val, fromQr = false) {
    const tbl = String(val || 'T1').trim().toUpperCase();
    selectedTableInput.value = tbl;
    tableChipsGrid.querySelectorAll('.table-chip').forEach((c) => c.classList.toggle('active', c.dataset.table === tbl));
    if (fromQr) { setOrderMode('Dine In'); setText('qrBannerTableName', `Table ${tbl}`); qrActiveBanner.classList.remove('hidden'); showToast(`QR Detected! Table ${tbl} selected.`); }
  }

  tableChipsGrid.addEventListener('click', (e) => { const c = e.target.closest('.table-chip'); if (c) selectTableNumber(c.dataset.table, false); });
  on('qrJumpOrderBtn', 'click', () => goHome('directOrderSection'));
  on('qrDismissBannerBtn', 'click', () => qrActiveBanner.classList.add('hidden'));

  orderBrowserCatTabs.innerHTML = categoriesData.map((c) => `<button type="button" class="browser-cat-btn ${c.id === orderBrowserCat ? 'active' : ''}" data-bcat="${c.id}">${esc(c.name)}</button>`).join('');
  orderBrowserCatTabs.addEventListener('click', (e) => {
    const b = e.target.closest('.browser-cat-btn'); if (!b) return;
    orderBrowserCatTabs.querySelectorAll('.browser-cat-btn').forEach((x) => x.classList.remove('active')); b.classList.add('active');
    orderBrowserCat = b.dataset.bcat; renderOrderBrowserList();
  });
  on(orderMenuSearch, 'input', renderOrderBrowserList);

  const getQty = (id) => { const f = cart.find((c) => c.id === id); return f ? f.qty : 0; };
  function updateCart(dishId, delta) {
    const dish = allDishes.find((d) => d.id === dishId); if (!dish) return;
    const idx = cart.findIndex((c) => c.id === dishId);
    if (idx > -1) { cart[idx].qty += delta; if (cart[idx].qty <= 0) cart.splice(idx, 1); }
    else if (delta > 0) cart.push({ id: dish.id, name: dish.name, price: dish.price, img: dish.img, qty: delta });
    renderOrderBrowserList(); renderCategoryQuickOrderList(); renderCartSummary();
  }

  const rowHtml = (d) => `<div class="dish-order-row"><img src="${d.img}" alt="${esc(d.name)}" loading="lazy" onerror="this.src='${FALLBACK_IMG}'" /><div class="dish-order-info"><h4>${esc(d.name)}</h4><p>${esc(d.desc)}</p><span class="dish-order-price">₹${d.price}</span></div><div class="qty-controls"><button type="button" class="qty-btn" data-qty-id="${d.id}" data-delta="-1">−</button><span class="qty-num">${getQty(d.id)}</span><button type="button" class="qty-btn" data-qty-id="${d.id}" data-delta="1">+</button></div></div>`;

  function renderOrderBrowserList() {
    const q = orderMenuSearch.value.trim().toLowerCase();
    const list = allDishes.filter((d) => d.catId === orderBrowserCat && (!q || d.name.toLowerCase().includes(q) || d.catName.toLowerCase().includes(q)));
    orderBrowserList.innerHTML = list.length ? list.map(rowHtml).join('') : `<p class="muted-text" style="text-align:center;padding:24px;">No dishes found.</p>`;
  }
  function renderCategoryQuickOrderList() { setHtml('catOnlyOrderList', activeCategoryObj.dishes.map(rowHtml).join('')); }

  function calcBill() {
    const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
    const isDelivery = orderMode === 'Takeaway' && fulfillType === 'Delivery' && subtotal > 0;
    const deliveryFee = isDelivery ? (Number(settings.deliveryFee) || 0) : 0;
    return { subtotal, deliveryFee, isDelivery, total: Number((subtotal + deliveryFee).toFixed(2)) };
  }

  function renderCartDrawer() {
    const itemsEl = byId('cartDrawerItems');
    if (!itemsEl) return;
    if (!cart.length) {
      itemsEl.innerHTML = `<p class="cart-drawer-empty">Your bag is empty.<br><span>Choose a dish from the menu to get started.</span></p>`;
    } else {
      itemsEl.innerHTML = cart.map((item) => `<div class="cart-drawer-item"><img src="${item.img}" alt="" onerror="this.src='${FALLBACK_IMG}'"><div class="cart-drawer-item-info"><strong>${esc(item.name)}</strong><span>${money(item.price)} each</span><div class="cart-drawer-qty"><button type="button" aria-label="Remove one ${esc(item.name)}" data-qty-id="${item.id}" data-delta="-1">−</button><span>${item.qty}</span><button type="button" aria-label="Add one ${esc(item.name)}" data-qty-id="${item.id}" data-delta="1">+</button></div></div><strong class="cart-drawer-line-total">${money(item.price * item.qty)}</strong></div>`).join('');
    }
    setText('cartDrawerSubtotal', money(calcBill().total));
  }

  function renderCartSummary() {
    setText('navCartCount', cart.reduce((s, i) => s + i.qty, 0));
    const b = calcBill();
    setText('billSubtotal', money(b.subtotal));
    byId('billDeliveryRow').classList.toggle('hidden', !b.isDelivery);
    setText('billDeliveryFee', money(b.deliveryFee)); setText('billTotal', money(b.total)); setText('catMiniCartTotal', money(b.total));
    const box = byId('cartItemsContainer');
    renderCartDrawer();
    if (!cart.length) { box.innerHTML = `<p class="muted-text" style="text-align:center;padding:12px 0;">Select dishes from the left list using + button.</p>`; return; }
    box.innerHTML = cart.map((i) => `<div class="cart-mini-item"><img src="${i.img}" alt="${esc(i.name)}" onerror="this.src='${FALLBACK_IMG}'" /><span class="cart-mini-name">${esc(i.name)} × ${i.qty}</span><span class="cart-mini-price">${money(i.price * i.qty)}</span><button type="button" class="cart-remove-btn" data-remove-id="${i.id}"><i class="fa-solid fa-xmark"></i></button></div>`).join('');
  }

  function setOrderMode(mode) {
    orderMode = mode; const dine = mode === 'Dine In';
    byId('modeDineInBtn').classList.toggle('active', dine); byId('modeTakeawayBtn').classList.toggle('active', !dine);
    byId('dineInFormFields').classList.toggle('hidden', !dine); byId('takeawayFormFields').classList.toggle('hidden', dine);
    setHtml('checkoutPanelTitle', dine ? `<i class="fa-solid fa-utensils"></i> Direct Table Order` : `<i class="fa-solid fa-bag-shopping"></i> Takeaway / Delivery Order`);
    setText('checkoutModeBadge', dine ? 'IN-ORDER' : 'TAKEAWAY');
    renderCartSummary();
  }

  on('modeDineInBtn', 'click', () => setOrderMode('Dine In'));
  on('modeTakeawayBtn', 'click', () => setOrderMode('Takeaway'));
  on('heroDineInBtn', 'click', () => { setOrderMode('Dine In'); goHome('directOrderSection'); });
  on('heroTakeawayBtn', 'click', () => { setOrderMode('Takeaway'); goHome('directOrderSection'); });

  document.querySelectorAll('input[name="fulfillType"]').forEach((r) => r.addEventListener('change', (e) => {
    fulfillType = e.target.value;
    byId('pillPickup').classList.toggle('active', fulfillType === 'Pickup');
    byId('pillDelivery').classList.toggle('active', fulfillType === 'Delivery');
    byId('deliveryAddressFields').classList.toggle('hidden', fulfillType !== 'Delivery');
    renderCartSummary();
  }));
  document.querySelectorAll('input[name="paymentMethod"]').forEach((r) => r.addEventListener('change', (e) => {
    paymentMethod = e.target.value;
    byId('pillCod').classList.toggle('active', paymentMethod === 'cod');
    byId('pillOnline').classList.toggle('active', paymentMethod === 'online');
    setHtml('placeOrderBtn', paymentMethod === 'online' ? '<i class="fa-solid fa-lock"></i> Continue to secure payment' : '<i class="fa-solid fa-money-bill-wave"></i> Place COD order');
  }));
  const onlinePaymentOption = document.querySelector('input[name="paymentMethod"][value="online"]');
  onlinePaymentOption.disabled = window.BLUE_TAJ_PAYMENT_ENABLED !== true;
  if (!onlinePaymentOption.disabled) byId('onlinePaymentHint').textContent = 'Secure card, UPI and netbanking checkout.';

  document.addEventListener('click', (e) => {
    const q = e.target.closest('[data-qty-id]'); if (q) { updateCart(q.dataset.qtyId, Number(q.dataset.delta)); return; }
    const rem = e.target.closest('[data-remove-id]'); if (rem) { cart = cart.filter((c) => c.id !== rem.dataset.removeId); renderOrderBrowserList(); renderCategoryQuickOrderList(); renderCartSummary(); }
  });

  on('clearCartBtn', 'click', () => { cart = []; renderOrderBrowserList(); renderCategoryQuickOrderList(); renderCartSummary(); });
  on('proceedFromCatOrderBtn', 'click', () => goHome('directOrderSection'));
  const cartDrawerBackdrop = byId('cartDrawerBackdrop');
  function closeCartDrawer() {
    cartDrawerBackdrop.classList.add('hidden');
    cartDrawerBackdrop.setAttribute('aria-hidden', 'true');
  }
  on('navCartJumpBtn', 'click', () => {
    renderCartSummary();
    cartDrawerBackdrop.classList.remove('hidden');
    cartDrawerBackdrop.setAttribute('aria-hidden', 'false');
    byId('closeCartDrawerBtn').focus();
  });
  on('closeCartDrawerBtn', 'click', closeCartDrawer);
  on(cartDrawerBackdrop, 'click', (e) => { if (e.target === cartDrawerBackdrop) closeCartDrawer(); });
  on('cartDrawerCheckoutBtn', 'click', () => { closeCartDrawer(); goHome('directOrderSection'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCartDrawer(); });

  on('directOrderForm', 'submit', async (e) => {
    e.preventDefault();
    if (!cart.length) { showToast('Please add at least one dish first!'); return; }
    const dine = orderMode === 'Dine In';
    const name = (dine ? byId('orderCustName').value : byId('takeawayName').value).trim();
    const phone = (dine ? byId('orderCustPhone').value : byId('takeawayPhone').value).trim();
    const tableNo = selectedTableInput.value.trim();
    const guests = Number(byId('orderGuestCount').value || 2);
    const address = byId('takeawayAddress').value.trim();
    const notes = byId('orderSpecialNotes').value.trim();

    if (name.length < 2) { showToast('Please enter your Name.'); return; }
    if (phone.replace(/\D/g, '').length < 10) { showToast('Enter valid 10-digit Mobile Number.'); return; }
    if (dine && !tableNo) { showToast('Please select your Table Number.'); return; }
    if (!dine && fulfillType === 'Delivery' && address.length < 5) { showToast('Enter full Delivery Address.'); return; }

    let b = calcBill();
    const orderInput = { orderMode, fulfillType, paymentMethod: dine ? 'restaurant' : paymentMethod, tableNo: dine ? tableNo : '', guests: dine ? guests : 0, name, phone, address: !dine && fulfillType === 'Delivery' ? address : '', notes, items: cart.map(({ id, qty }) => ({ id, qty })) };
    let ord;
    try {
      const response = await apiFetch('/api/orders', { method: 'POST', body: JSON.stringify(orderInput) });
      const result = await readApiJson(response);
      if (!response.ok) throw new Error(result.error || 'Could not save this order.');
      ord = result;
      b = { ...b, subtotal: result.subtotal, deliveryFee: result.deliveryFee, total: result.total };
      savedOrders = [ord, ...savedOrders.filter((saved) => saved.id !== ord.id)];
      showToast(`Order ${ord.code} saved to the kitchen.`);
    } catch (error) {
      if (error instanceof SyntaxError) { showToast('The order server returned an unreadable response.'); return; }
      if (error.message && !/fetch|network|failed/i.test(error.message)) { showToast(error.message); return; }
      ord = { id: Date.now(), code: `BT-${Date.now().toString().slice(-6)}`, mode: dine ? 'Dine In (Table)' : `Takeaway (${fulfillType})`, tableNo: dine ? tableNo : '', guests: dine ? guests : 0, name, phone, address: !dine && fulfillType === 'Delivery' ? address : '', notes, items: cart.map((c) => ({ ...c })), ...b, status: 'Pending', time: new Date().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) };
      savedOrders.unshift(ord);
      showToast('Server unavailable; order saved on this device only.');
    }
    if (!dine && paymentMethod === 'online') {
      if (window.location.protocol === 'file:' || typeof window.Razorpay === 'undefined') { showToast('Online payment needs the Node server. Start it with npm start.'); return; }
      try {
        const gatewayResponse = await apiFetch('/api/payments/create-order', { method: 'POST', body: JSON.stringify({ orderId: ord.id }) });
        const gateway = await gatewayResponse.json();
        if (!gatewayResponse.ok) throw new Error(gateway.error || 'Could not start online payment.');
        const paid = await new Promise((resolve) => {
          const checkout = new window.Razorpay({
            key: gateway.key, amount: gateway.amount, currency: gateway.currency, name: 'The Blue Taj', description: gateway.description, order_id: gateway.orderId,
            prefill: { name: gateway.name, contact: gateway.phone }, theme: { color: '#ff7428' },
            handler: async (result) => {
              try {
                const verifiedResponse = await apiFetch('/api/payments/verify', { method: 'POST', body: JSON.stringify({ orderId: ord.id, ...result }) });
                const verified = await verifiedResponse.json();
                if (!verifiedResponse.ok) throw new Error(verified.error || 'Payment verification failed.');
                resolve(verified);
              } catch (error) { showToast(error.message); resolve(null); }
            },
            modal: { ondismiss: () => resolve(null) }
          });
          checkout.on('payment.failed', (event) => { showToast(event.error?.description || 'Payment failed. You can retry or choose COD.'); resolve(null); });
          checkout.open();
        });
        if (!paid) return;
        ord = paid; savedOrders = [ord, ...savedOrders.filter((saved) => saved.id !== ord.id)];
      } catch (error) { showToast(error.message); return; }
    }
    try { localStorage.setItem(ORDERS_KEY, JSON.stringify(savedOrders)); } catch {}

    const waMsg = [`*BLUE TAJ — NEW ${dine ? 'TABLE ORDER' : 'TAKEAWAY ORDER'}*`, `Order ID: *${ord.code}*`, `Guest: ${ord.name} (${ord.phone})`, dine ? `Table No: *${ord.tableNo}* | Guests: ${ord.guests}` : `Mode: *${fulfillType}*`, ord.address ? `Address: ${ord.address}` : null, `────────────────`, ...ord.items.map((i) => `• ${i.name} × ${i.qty} = ${money(i.price * i.qty)}`), `Subtotal: ${money(ord.subtotal ?? b.subtotal)}`, Number(ord.deliveryFee ?? b.deliveryFee) > 0 ? `Delivery: ${money(ord.deliveryFee ?? b.deliveryFee)}` : null, `────────────────`, ord.notes ? `Notes: ${ord.notes}` : null, `*Total Payable: ${money(ord.total)}*`].filter(Boolean).join('\n');

    setText('successOrderCode', ord.code);
    byId('successWhatsappLink').href = `https://wa.me/${String(settings.whatsapp || '919876543210').replace(/\D/g, '')}?text=${encodeURIComponent(waMsg)}`;
    setHtml('successReceiptDetails', `<div><strong>Type:</strong> ${esc(ord.mode)}${ord.tableNo ? ` — <strong>Table ${esc(ord.tableNo)}</strong> (${ord.guests}G)` : ''}</div><div><strong>Guest:</strong> ${esc(ord.name)} (${esc(ord.phone)})</div>${ord.address ? `<div><strong>Address:</strong> ${esc(ord.address)}</div>` : ''}<div style="margin-top:8px;"><strong>Dishes:</strong> ${ord.items.map((i) => `${esc(i.name)} ×${i.qty} (${money(i.price * i.qty)})`).join(', ')}</div><div style="margin-top:10px;">Subtotal: ${money(ord.subtotal ?? b.subtotal)}</div>${Number(ord.deliveryFee ?? b.deliveryFee) > 0 ? `<div>Delivery: ${money(ord.deliveryFee ?? b.deliveryFee)}</div>` : ''}<div style="margin-top:8px;"><strong>Total Payable:</strong> <strong style="color:#f4b266;">${money(ord.total)}</strong></div>`);

    byId('directOrderWorkspace').classList.add('hidden'); byId('orderModeSwitcher').classList.add('hidden'); byId('orderSuccessPanel').classList.remove('hidden');
    const keepTable = selectedTableInput.value; cart = [];
    renderOrderBrowserList(); renderCategoryQuickOrderList(); renderCartSummary();
    e.target.reset(); selectTableNumber(keepTable, false);
    showToast(`Order ${ord.code} sent to BLUE TAJ kitchen!`);
  });

  on('placeAnotherOrderBtn', 'click', () => { byId('orderSuccessPanel').classList.add('hidden'); byId('directOrderWorkspace').classList.remove('hidden'); byId('orderModeSwitcher').classList.remove('hidden'); });
  on('printReceiptBtn', 'click', () => {
    const ord = savedOrders.find((item) => item.code === byId('successOrderCode').textContent);
    if (!ord) { showToast('Bill details are not available to print.'); return; }
    const win = window.open('', '_blank', 'width=620,height=760');
    if (!win) { showToast('Allow popups to print the bill.'); return; }
    const rows = ord.items.map((item) => `<tr><td>${esc(item.name)}</td><td>${item.qty}</td><td>${money(item.price)}</td><td>${money(item.price * item.qty)}</td></tr>`).join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>BLUE TAJ Bill ${esc(ord.code)}</title><style>body{font:15px Arial,sans-serif;max-width:560px;margin:32px auto;color:#222}h1{text-align:center;letter-spacing:3px;margin-bottom:4px}.muted{text-align:center;color:#666;font-size:12px}.line{border-top:1px dashed #888;margin:18px 0}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px 3px;border-bottom:1px solid #ddd}th{font-size:12px;color:#555}.sum{display:flex;justify-content:space-between;padding:5px 0}.total{font-size:18px;font-weight:700;border-top:1px solid #222;margin-top:8px;padding-top:10px}</style></head><body><h1>BLUE TAJ</h1><p class="muted">THE BLUE TAJ RESTAURANT · ANUPGARH</p><div class="line"></div><p><b>Bill:</b> ${esc(ord.code)}<br><b>Time:</b> ${esc(ord.time)}<br><b>Customer:</b> ${esc(ord.name)} · ${esc(ord.phone)}<br><b>Order:</b> ${esc(ord.mode)}${ord.tableNo ? ` · Table ${esc(ord.tableNo)}` : ''}</p><table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table><div class="line"></div><div class="sum"><span>Subtotal</span><span>${money(ord.subtotal ?? 0)}</span></div>${Number(ord.deliveryFee) > 0 ? `<div class="sum"><span>Delivery</span><span>${money(ord.deliveryFee)}</span></div>` : ''}<div class="sum total"><span>Total payable</span><span>${money(ord.total)}</span></div><p class="muted">Thank you for dining with us!</p><script>window.onload=()=>window.print();<\/script></body></html>`);
    win.document.close();
  });

  /* GALLERY, LIGHTBOX & REVIEWS */
  const galleryGrid = byId('galleryGrid');
  const scrollMotionReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollRevealObserver = !scrollMotionReduced && 'IntersectionObserver' in window
    ? new IntersectionObserver((entries, observer) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
    }), { threshold: 0.12, rootMargin: '0px 0px -36px 0px' })
    : null;
  function prepareScrollReveal(root = document) {
    if (scrollMotionReduced) return;
    root.querySelectorAll('.section-header, .orbital-stage-shell, .order-mode-switcher, .direct-order-grid, .gallery-item, .review-card, .feedback-form-wrap, .footer-grid > *').forEach((el, index) => {
      if (el.classList.contains('scroll-reveal')) return;
      el.classList.add('scroll-reveal');
      if (el.matches('.gallery-item')) el.style.transitionDelay = `${(index % 4) * 55}ms`;
      if (scrollRevealObserver) scrollRevealObserver.observe(el);
      else el.classList.add('is-visible');
    });
  }
  function renderGallery() {
    galleryGrid.innerHTML = galleryItems.map((g) => `<div class="gallery-item tilt-card" data-lb-img="${g.img}" data-lb-title=""><img src="${g.img}" alt="${esc(g.title)}" loading="lazy" decoding="async" width="720" height="540" onerror="this.src='${FALLBACK_IMG}'" /></div>`).join('');
    prepareScrollReveal(galleryGrid);
  }
  document.querySelectorAll('#galleryFilterTabs .filter-pill').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('#galleryFilterTabs .filter-pill').forEach((x) => x.classList.remove('active')); b.classList.add('active'); renderGallery();
  }));

  const lightboxModal = byId('lightboxModal');
  galleryGrid.addEventListener('click', (e) => { const c = e.target.closest('.gallery-item'); if (!c) return; byId('lightboxImg').src = c.dataset.lbImg; byId('lightboxImg').alt = c.querySelector('img').alt; setText('lightboxTitle', ''); lightboxModal.classList.remove('hidden-view'); });
  on('lightboxCloseBtn', 'click', () => lightboxModal.classList.add('hidden-view'));
  on(lightboxModal, 'click', (e) => { if (e.target === lightboxModal) lightboxModal.classList.add('hidden-view'); });

  const reviewsGrid = byId('reviewsGrid');
  reviewsGrid.innerHTML = defaultReviews.map((r) => `<div class="review-card glass-card tilt-card"><div class="quote-mark">“</div><div class="review-body"><img src="${r.avatar}" alt="${esc(r.name)}" class="reviewer-avatar" /><div class="review-text"><p>${esc(r.text)}</p><h5>— ${esc(r.name)}</h5><div class="stars">${'★'.repeat(r.rating)}</div></div></div></div>`).join('');
  init3DTilt(reviewsGrid.querySelectorAll('.tilt-card'));
  on('reviewNextBtn', 'click', () => reviewsGrid.appendChild(reviewsGrid.firstElementChild));
  on('reviewPrevBtn', 'click', () => reviewsGrid.prepend(reviewsGrid.lastElementChild));
  on('feedbackForm', 'submit', (e) => {
    e.preventDefault();
    const name = byId('fbName').value.trim(), rating = Number(byId('fbRating').value) || 5, msg = byId('fbMessage').value.trim();
    const card = document.createElement('div'); card.className = 'review-card glass-card tilt-card';
    card.innerHTML = `<div class="quote-mark">“</div><div class="review-body"><div class="review-text"><p>${esc(msg)}</p><h5>— ${esc(name)}</h5><div class="stars">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</div></div></div>`;
    reviewsGrid.prepend(card); init3DTilt([card]); e.target.reset(); showToast('Thank you for your review!');
  });

  /* KITCHEN ADMIN & PRINTABLE TABLE QR GENERATOR */
  const adminModal = byId('adminModal'), qrBaseUrlInput = byId('qrBaseUrlInput'), qrCardsGrid = byId('qrCardsGrid');
  const getBaseUrl = () => { const u = window.location.href.split('?')[0].split('#')[0]; return u.startsWith('http') ? u : 'https://bluetaj-restaurant.com/'; };

  function openAdminModal() {
    adminModal.classList.remove('hidden-view');
    byId('adminLoginGate').classList.toggle('hidden-view', isAdminAuthed);
    byId('adminPanelContent').classList.toggle('hidden-view', !isAdminAuthed);
    if (isAdminAuthed) { if (!qrBaseUrlInput.value) qrBaseUrlInput.value = getBaseUrl(); renderAdminOrders(); renderTableQrCards(); renderAdminMenuItems(); renderAdminGalleryItems(); }
  }

  function renderAdminOrders() {
    byId('adminWaInput').value = settings.whatsapp;
    const rev = savedOrders.filter((o) => o.paymentStatus === 'Paid').reduce((s, o) => s + Number(o.total), 0);
    setHtml('adminKpis', `<div class="kpi-mini"><span>Total Orders</span><strong>${savedOrders.length}</strong></div><div class="kpi-mini"><span>Table Orders</span><strong>${savedOrders.filter((o) => o.mode.includes('Dine In')).length}</strong></div><div class="kpi-mini"><span>Pending</span><strong>${savedOrders.filter((o) => o.status === 'Pending').length}</strong></div><div class="kpi-mini"><span>Total Sales</span><strong>${money(rev)}</strong></div>`);
    const wrap = byId('adminOrdersTableWrap');
    if (!savedOrders.length) { wrap.innerHTML = `<p class="muted-text" style="padding:18px 0;text-align:center;">No orders yet.</p>`; return; }
    const stList = ['Awaiting Payment', 'Pending', 'Preparing', 'Ready', 'Served / Completed', 'Cancelled'];
    wrap.innerHTML = `<table class="admin-table"><thead><tr><th>Order ID</th><th>Table / Mode</th><th>Guest</th><th>Dishes</th><th>Total</th><th>Payment</th><th>Kitchen status</th></tr></thead><tbody>${savedOrders.map((o) => `<tr><td data-label="Order"><strong>${esc(o.code)}</strong><br/><span class="muted-text" style="font-size:0.74rem;">${esc(o.time)}</span></td><td data-label="Table / mode"><strong class="admin-order-mode">${o.tableNo ? `TABLE ${esc(o.tableNo)} (${o.guests}G)` : esc(o.mode)}</strong></td><td data-label="Guest">${esc(o.name)}<br/><span class="muted-text" style="font-size:0.74rem;">${esc(o.phone)}</span></td><td data-label="Dishes" class="admin-order-dishes">${o.items.map((i) => `${esc(i.name)} ×${i.qty}`).join(', ')}</td><td data-label="Total"><strong>${money(o.total)}</strong></td><td data-label="Payment"><span>${esc(o.paymentMethod || '—')}</span><select class="status-select" data-admin-payment="${o.id}">${['Awaiting Payment','Paid','Cash on Delivery','Pay at Restaurant','Failed','Refunded'].map((st) => `<option value="${st}" ${(o.paymentStatus || 'Cash on Delivery') === st ? 'selected' : ''}>${st}</option>`).join('')}</select></td><td data-label="Kitchen status"><select class="status-select" data-admin-status="${o.id}">${stList.map((st) => `<option value="${st}" ${o.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>`;
  }

  const menuCategorySelect = byId('adminMenuCategory');
  function renderAdminMenuItems() {
    if (menuCategorySelect.options.length !== categoriesData.length) {
      const selectedId = menuCategorySelect.value;
      menuCategorySelect.innerHTML = categoriesData.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
      if (categoriesData.some((c) => c.id === selectedId)) menuCategorySelect.value = selectedId;
    }
    const category = categoriesData.find((c) => c.id === menuCategorySelect.value) || categoriesData[0];
    if (!category) return;
    menuCategorySelect.value = category.id;
    byId('adminMenuItems').innerHTML = category.dishes.map((d) => `<div class="admin-editor-row"><span><strong>${esc(d.name)}</strong><small>${money(d.price)}</small></span><div><button type="button" class="btn-outline btn-sm" data-edit-dish="${esc(d.id)}">Edit</button> <button type="button" class="btn-outline btn-sm" data-delete-dish="${esc(d.id)}">Delete</button></div></div>`).join('') || '<p class="muted-text">No dishes in this category yet.</p>';
  }
  function resetMenuForm() { byId('menuItemForm').reset(); byId('menuItemId').value = ''; byId('menuItemForm').classList.add('hidden'); }
  on(menuCategorySelect, 'change', renderAdminMenuItems);
  on('addMenuItemBtn', 'click', () => { resetMenuForm(); byId('menuItemForm').classList.remove('hidden'); byId('menuItemName').focus(); });
  on('cancelMenuItemBtn', 'click', resetMenuForm);
  on('adminMenuItems', 'click', (e) => {
    const edit = e.target.closest('[data-edit-dish]'), remove = e.target.closest('[data-delete-dish]');
    const category = categoriesData.find((c) => c.id === menuCategorySelect.value);
    if (!category) return;
    if (remove) { if (window.confirm('Delete this menu item?')) { category.dishes = category.dishes.filter((d) => d.id !== remove.dataset.deleteDish); renderAdminMenuItems(); } return; }
    if (edit) {
      const dish = category.dishes.find((d) => d.id === edit.dataset.editDish); if (!dish) return;
      byId('menuItemId').value = dish.id; byId('menuItemName').value = dish.name; byId('menuItemPrice').value = dish.price; byId('menuItemDesc').value = dish.desc || ''; byId('menuItemImg').value = dish.img || '';
      byId('menuItemForm').classList.remove('hidden'); byId('menuItemName').focus();
    }
  });
  on('menuItemForm', 'submit', (e) => {
    e.preventDefault();
    const category = categoriesData.find((c) => c.id === menuCategorySelect.value); if (!category) return;
    const name = byId('menuItemName').value.trim(), words = name.toUpperCase().split(/\s+/), id = byId('menuItemId').value || `${category.id}-${Date.now().toString(36)}`;
    const old = category.dishes.find((d) => d.id === id);
    const dish = { ...(old || {}), id, name, titleTop: words[0], titleBottom: words.slice(1).join(' ') || words[0], price: Number(byId('menuItemPrice').value), desc: byId('menuItemDesc').value.trim() || `${name}, freshly prepared at The Blue Taj Restaurant.`, img: byId('menuItemImg').value.trim() || category.img, rating: old?.rating || '4.8', likes: old?.likes || 'Menu item', prep: old?.prep || '15-20 mins', ingredients: old?.ingredients || [name] };
    if (old) category.dishes[category.dishes.indexOf(old)] = dish; else category.dishes.push(dish);
    resetMenuForm(); renderAdminMenuItems();
  });
  on('saveMenuBtn', 'click', async () => {
    try {
      const response = await apiFetch('/api/admin/menu', { method: 'PUT', body: JSON.stringify(categoriesData) });
      const result = await readApiJson(response); if (!response.ok) throw new Error(result?.error || 'Could not save menu.');
      showToast('Menu saved. Refreshing the site…'); window.location.reload();
    } catch (error) { showToast(error.message || 'Start the Node server and sign in to save changes.'); }
  });

  function renderAdminGalleryItems() {
    byId('adminGalleryItems').innerHTML = galleryItems.map((item, index) => `<div class="admin-editor-row"><img src="${esc(item.img)}" alt="" loading="lazy" /><span><strong>${esc(item.title)}</strong><small>${esc(item.img)}</small></span><div><button type="button" class="btn-outline btn-sm" data-edit-gallery="${index}">Edit</button> <button type="button" class="btn-outline btn-sm" data-delete-gallery="${index}">Delete</button></div></div>`).join('') || '<p class="muted-text">Gallery is empty.</p>';
  }
  function resetGalleryForm() { byId('galleryItemForm').reset(); byId('galleryItemIndex').value = '-1'; byId('galleryItemForm').querySelector('[type="submit"]').textContent = 'Add photo'; byId('cancelGalleryEditBtn').classList.add('hidden'); }
  on('galleryItemForm', 'submit', (e) => {
    e.preventDefault();
    const index = Number(byId('galleryItemIndex').value), item = { title: byId('galleryItemTitle').value.trim(), img: byId('galleryItemImg').value.trim(), category: 'ambience' };
    if (!/^(assets\/|https:\/\/)/.test(item.img)) { showToast('Use a local assets/ path or HTTPS photo URL.'); return; }
    if (index < 0) galleryItems.push(item); else galleryItems[index] = item;
    resetGalleryForm(); renderAdminGalleryItems();
  });
  on('cancelGalleryEditBtn', 'click', resetGalleryForm);
  on('adminGalleryItems', 'click', (e) => {
    const edit = e.target.closest('[data-edit-gallery]'), remove = e.target.closest('[data-delete-gallery]');
    const index = Number((edit || remove)?.dataset.editGallery ?? (edit || remove)?.dataset.deleteGallery); if (!Number.isInteger(index) || index < 0) return;
    if (remove) { if (window.confirm('Remove this gallery photo?')) { galleryItems.splice(index, 1); renderAdminGalleryItems(); } return; }
    const item = galleryItems[index]; if (!item) return;
    byId('galleryItemIndex').value = String(index); byId('galleryItemTitle').value = item.title; byId('galleryItemImg').value = item.img;
    byId('galleryItemForm').querySelector('[type="submit"]').textContent = 'Update photo'; byId('cancelGalleryEditBtn').classList.remove('hidden'); byId('galleryItemTitle').focus();
  });
  on('saveGalleryBtn', 'click', async () => {
    try {
      const response = await apiFetch('/api/admin/gallery', { method: 'PUT', body: JSON.stringify(galleryItems) });
      const result = await readApiJson(response); if (!response.ok) throw new Error(result?.error || 'Could not save gallery.');
      showToast('Gallery saved. Refreshing the site…'); window.location.reload();
    } catch (error) { showToast(error.message || 'Start the Node server and sign in to save changes.'); }
  });

  function renderTableQrCards() {
    const base = (qrBaseUrlInput.value.trim() || getBaseUrl()).split('?')[0];
    qrCardsGrid.innerHTML = tableNumbers.map((t) => `<div class="qr-table-card"><span class="qr-card-title">TABLE ${t}</span><div class="qr-box-white" id="qrMount-${t}"></div><div class="qr-card-actions"><button type="button" class="qr-mini-btn" data-test-scan="${t}">Test Scan</button><button type="button" class="qr-mini-btn" data-print-one="${t}">Print</button></div></div>`).join('');
    tableNumbers.forEach((t) => {
      const m = byId(`qrMount-${t}`), u = `${base}?table=${t}`;
      if (window.location.protocol !== 'file:') m.innerHTML = `<img src="/api/qr/${t}?base=${encodeURIComponent(base)}" alt="QR ${t}" />`;
      else if (typeof QRCode !== 'undefined') new QRCode(m, { text: u, width: 120, height: 120, colorDark: '#0b0807', colorLight: '#ffffff' });
      else m.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(u)}" alt="QR ${t}" />`;
    });
  }

  function printQRs(list) {
    const base = (qrBaseUrlInput.value.trim() || getBaseUrl()).split('?')[0];
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) { showToast('Allow popups to print QR cards.'); return; }
    win.document.write(`<!DOCTYPE html><html><head><title>BLUE TAJ Table QRs</title><style>body{font-family:Arial,sans-serif;margin:20px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px}.card{border:2px solid #c9380b;border-radius:16px;padding:24px;text-align:center;page-break-inside:avoid}.brand{font-size:24px;font-weight:800;letter-spacing:3px;color:#c9380b}.sub{font-size:11px;color:#444;margin:6px 0 16px}.tbl{font-size:22px;font-weight:800;margin-top:12px}</style></head><body><div class="grid">${list.map((t) => `<div class="card"><div class="brand">BLUE TAJ</div><div class="sub">SCAN TO ORDER DIRECTLY TO YOUR TABLE</div><img src="/api/qr/${t}?base=${encodeURIComponent(base)}" width="185" height="185" /><div class="tbl">TABLE ${t}</div></div>`).join('')}</div><script>window.onload=()=>setTimeout(()=>window.print(),450);<\/script></body></html>`);
    win.document.close();
  }

  on('openAdminBtn', 'click', openAdminModal);
  on('footerAdminLink', 'click', (e) => { e.preventDefault(); openAdminModal(); });
  on('closeAdminModalBtn', 'click', () => adminModal.classList.add('hidden-view'));
  on(adminModal, 'click', (e) => { if (e.target === adminModal) adminModal.classList.add('hidden-view'); });
  on('adminLoginForm', 'submit', async (e) => {
    e.preventDefault();
    const username = byId('adminUserIn').value.trim(), password = byId('adminPassIn').value;
    if (window.location.protocol === 'file:') {
      if (username !== 'admin' || password !== 'admin123') { showToast('Wrong admin username or password.'); return; }
      isAdminAuthed = true; e.target.reset(); openAdminModal(); showToast('Kitchen & QR Panel unlocked (local preview).'); return;
    }
    try {
      const response = await apiFetch('/api/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      const result = await readApiJson(response);
      if (!response.ok) { showToast(result?.error || `Admin sign-in failed (${response.status}).`); return; }
      adminToken = result.token; isAdminAuthed = true;
      const ordersResponse = await apiFetch('/api/orders');
      if (ordersResponse.ok) savedOrders = await readApiJson(ordersResponse) || [];
      try { localStorage.setItem(ORDERS_KEY, JSON.stringify(savedOrders)); } catch {}
      e.target.reset(); openAdminModal(); showToast('Kitchen & QR Panel unlocked!');
    } catch { showToast('Could not reach the admin login service. Please reload the page and try again.'); }
  });
  on('adminLogoutBtn', 'click', () => { isAdminAuthed = false; openAdminModal(); });
  document.querySelectorAll('.admin-subtab').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.admin-subtab').forEach((x) => x.classList.remove('active')); b.classList.add('active');
    ['orders', 'qr', 'menu', 'gallery'].forEach((tab) => byId(`admin${tab[0].toUpperCase()}${tab.slice(1)}Tab`).classList.toggle('hidden-view', b.dataset.atab !== tab));
    if (b.dataset.atab === 'qr') renderTableQrCards();
    if (b.dataset.atab === 'menu') renderAdminMenuItems();
    if (b.dataset.atab === 'gallery') renderAdminGalleryItems();
  }));
  on('generateAllQrBtn', 'click', () => { renderTableQrCards(); showToast('QR codes updated!'); });
  on('printAllQrBtn', 'click', () => printQRs(tableNumbers));
  on('refreshOrdersBtn', 'click', async () => {
    try { const response = await apiFetch('/api/orders'); if (!response.ok) throw new Error('Could not load orders.'); savedOrders = await readApiJson(response) || []; renderAdminOrders(); showToast('Orders refreshed.'); }
    catch (error) { showToast(error.message); }
  });
  on(qrCardsGrid, 'click', (e) => {
    const t = e.target.closest('[data-test-scan]'); if (t) { adminModal.classList.add('hidden-view'); selectTableNumber(t.dataset.testScan, true); goHome('directOrderSection'); return; }
    const p = e.target.closest('[data-print-one]'); if (p) printQRs([p.dataset.printOne]);
  });
  on('saveAdminSettingsBtn', 'click', async () => {
    settings.whatsapp = byId('adminWaInput').value.replace(/\D/g, '') || '918290002007';
    try {
      const response = await apiFetch('/api/settings', { method: 'POST', body: JSON.stringify(settings) });
      if (response.ok) settings = await readApiJson(response);
      else showToast('Could not save settings to the server.');
    } catch { /* Local file preview can still keep its settings locally. */ }
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
    renderCartSummary(); showToast('Settings saved!');
  });
  on('adminOrdersTableWrap', 'change', async (e) => {
    const paymentSelect = e.target.closest('[data-admin-payment]');
    if (paymentSelect) {
      const ord = savedOrders.find((item) => String(item.id) === paymentSelect.dataset.adminPayment);
      if (!ord) return;
      try {
        const response = await apiFetch(`/api/orders/${encodeURIComponent(ord.id)}/payment`, { method: 'PATCH', body: JSON.stringify({ paymentStatus: paymentSelect.value }) });
        const updated = await readApiJson(response);
        if (!response.ok) throw new Error(updated?.error || 'Could not update payment confirmation.');
        Object.assign(ord, updated); renderAdminOrders(); showToast(`Payment ${ord.code}: ${ord.paymentStatus}`);
      } catch (error) { paymentSelect.value = ord.paymentStatus; showToast(error.message); }
      return;
    }
    const select = e.target.closest('[data-admin-status]'); if (!select) return;
    const ord = savedOrders.find((item) => String(item.id) === select.dataset.adminStatus || item.code === select.dataset.adminStatus);
    if (!ord) return;
    const oldStatus = ord.status;
    try {
      if (window.location.protocol !== 'file:') {
        const response = await apiFetch(`/api/orders/${encodeURIComponent(ord.id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: select.value }) });
        if (!response.ok) throw new Error('Server could not update this order.');
        const updatedOrder = await readApiJson(response);
        ord.whatsappReceipt = updatedOrder.whatsappReceipt;
      }
      ord.status = select.value;
      try { localStorage.setItem(ORDERS_KEY, JSON.stringify(savedOrders)); } catch {}
      renderAdminOrders();
      const receipt = ord.whatsappReceipt;
      if (ord.status === 'Served / Completed' && receipt?.status === 'sent') showToast(`Order complete · bill sent to ${ord.phone} on WhatsApp.`);
      else if (ord.status === 'Served / Completed' && receipt?.status === 'not_configured') showToast('Order complete. Add WhatsApp API credentials in .env to send the bill.');
      else if (ord.status === 'Served / Completed' && receipt?.status === 'failed') showToast(`Order complete; WhatsApp send failed: ${receipt.detail || 'check API settings'}`);
      else showToast(`Order ${ord.code} → ${ord.status}`);
    } catch (error) { ord.status = oldStatus; select.value = oldStatus; showToast(error.message); }
  });

  /* NAVBAR, CURSOR & LIVE EMBER PARTICLE NETWORK */
  const navbar = byId('navbar'), navLinks = byId('navLinks');
  let scrollBoost = 0, lastY = window.scrollY;
  window.addEventListener('scroll', () => { navbar.classList.toggle('scrolled', window.scrollY > 36); scrollBoost = Math.min(Math.abs(window.scrollY - lastY) * 0.16, 6); lastY = window.scrollY; });
  on('mobileToggle', 'click', () => navLinks.classList.toggle('open'));
  navLinks.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => navLinks.classList.remove('open')));
  on('backToTopBtn', 'click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  init3DTilt(document.querySelectorAll('.tilt-card'));

  let mouseX = -999, mouseY = -999;
  const cursorDot = byId('cursorDot'), cursorRing = byId('cursorRing');
  if (window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('mousemove', (e) => { mouseX = e.clientX; mouseY = e.clientY; cursorDot.style.left = `${e.clientX}px`; cursorDot.style.top = `${e.clientY}px`; cursorRing.style.left = `${e.clientX}px`; cursorRing.style.top = `${e.clientY}px`; });
    document.addEventListener('mouseover', (e) => cursorRing.classList.toggle('active', Boolean(e.target.closest('a,button,.tilt-card,.orbital-thumb,.price-strip-item,.table-chip,.mode-card'))));
  }

  const canvas = byId('bgParticles');
  if (canvas && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ctx = canvas.getContext('2d'), nodes = [];
    const compactViewport = window.matchMedia('(max-width: 768px)').matches;
    const resize = () => { canvas.width = Math.min(window.innerWidth, 1600); canvas.height = Math.min(window.innerHeight, 1000); };
    resize(); window.addEventListener('resize', resize);
    for (let i = 0; i < (compactViewport ? 8 : 18); i++) nodes.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: Math.random() * (compactViewport ? 1.4 : 2) + 1, vx: (Math.random() - 0.5) * 0.3, vy: -(Math.random() * 0.35 + 0.15), alpha: Math.random() * 0.36 + 0.15 });
    let particleFrame = 0, previousParticleAt = 0;
    const tick = (now = 0) => {
      if (document.hidden) return;
      if (now - previousParticleAt < 1000 / 24) { particleFrame = requestAnimationFrame(tick); return; }
      previousParticleAt = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height); scrollBoost *= 0.92;
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        p.x += p.vx; p.y += p.vy - scrollBoost;
        if (p.y < -15) { p.y = canvas.height + 15; p.x = Math.random() * canvas.width; }
        if (p.x < -15) p.x = canvas.width + 15; if (p.x > canvas.width + 15) p.x = -15;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 134, 62, ${p.alpha})`; ctx.fill();
      }
      particleFrame = requestAnimationFrame(tick);
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(particleFrame);
      else particleFrame = requestAnimationFrame(tick);
    });
    tick();
  }

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReducedMotion && typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);
    const mobileMotion = window.matchMedia('(max-width: 768px)').matches;
    gsap.to('#heroMainPlatter', { rotation: mobileMotion ? 12 : 26, y: mobileMotion ? -12 : -28, ease: 'none', scrollTrigger: { trigger: '#home', start: 'top top', end: 'bottom top', scrub: 1.2 } });
    gsap.to('#bgScrollLayer', { y: mobileMotion ? -90 : -210, ease: 'none', scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 1.3 } });
    gsap.to('#bgOrbitSvg', { rotation: 165, scale: 1.12, ease: 'none', scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 1.4 } });
  }

  renderOrderBrowserList();
  renderCartSummary();
  renderGallery();
  prepareScrollReveal();
  const scannedTable = new URLSearchParams(window.location.search).get('table');
  if (scannedTable) { selectTableNumber(scannedTable, true); setTimeout(() => byId('directOrderSection').scrollIntoView({ behavior: 'smooth' }), 350); }
  if (new URLSearchParams(window.location.search).get('admin') === '1') openAdminModal();
});
