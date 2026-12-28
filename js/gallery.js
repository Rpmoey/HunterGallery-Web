// شاشة المعرض: إضافة فيديوهات من الجهاز، بحث، مفضلة، اختيار بالترتيب، واستكمال آخر قائمة.

import { $, esc, formatDuration, resolutionText, icon } from './util.js';

export function initGallery(app) {
  const root = app.galleryEl;

  root.addEventListener('click', (ev) => {
    const actionEl = ev.target.closest('[data-action]');
    if (actionEl && root.contains(actionEl)) {
      const action = actionEl.dataset.action;
      const id = actionEl.dataset.id;
      switch (action) {
        case 'toggle-lang': app.toggleLanguage(); return;
        case 'add-videos': app.actions.pickFiles(); return;
        case 'restore': app.actions.restoreLastPlaylist(); return;
        case 'select-all': app.actions.selectAllVisible(); return;
        case 'clear-selection': app.actions.clearSelection(); return;
        case 'ok-setup': app.actions.goSetupFromSelection(); return;
        case 'filter': app.actions.setFilter(actionEl.dataset.filter); return;
        case 'clear-search': app.actions.setQuery(''); return;
        case 'toggle-fav': if (id) app.actions.toggleFavorite(id); return;
        case 'remove-video': if (id) app.actions.askRemoveVideo(id); return;
        default: return;
      }
    }
    const card = ev.target.closest('.video-card');
    if (card && root.contains(card)) app.actions.toggleSelect(card.dataset.id);
  });

  root.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const card = ev.target.closest('.video-card');
    if (card && ev.target === card) {
      ev.preventDefault();
      app.actions.toggleSelect(card.dataset.id);
    }
  });

  // البحث: بنحدّث القائمة بس من غير ما نعيد رسم الخانة نفسها (عشان الكيبورد ما يتقفلش).
  root.addEventListener('input', (ev) => {
    if (ev.target && ev.target.id === 'gallery-search') {
      app.state.query = ev.target.value;
      updateGalleryDynamic(app);
    }
  });
}

export function renderGallery(app) {
  const root = app.galleryEl;
  const s = app.s();
  const prevScroll = $('#gallery-scroll', root) ? $('#gallery-scroll', root).scrollTop : 0;
  const active = document.activeElement;
  const keepSearchFocus = !!(active && active.id === 'gallery-search');

  root.innerHTML = `
    <div class="topbar">
      <div class="gallery-hero" style="flex:1;padding:0;min-width:0">
        <img class="logo" src="icons/icon-192.png" alt="" width="46" height="46">
        <div class="brand">
          <h1>HunterGallery</h1>
          <p>${esc(s.appTagline)}</p>
        </div>
      </div>
      <button class="lang-btn" type="button" data-action="toggle-lang" aria-label="${esc(s.switchLanguage)}">
        ${icon('globe', 17)}<span>${esc(s.switchLanguage)}</span>
      </button>
    </div>

    <div class="scroll" id="gallery-scroll">
      <div class="search-box">
        ${icon('search', 19)}
        <input id="gallery-search" type="search" inputmode="search" autocomplete="off" autocorrect="off"
               autocapitalize="off" spellcheck="false" enterkeyhint="search"
               placeholder="${esc(s.searchPlaceholder)}" aria-label="${esc(s.searchPlaceholder)}"
               value="${esc(app.state.query || '')}">
        <button class="icon-btn clear-btn" type="button" data-action="clear-search" aria-label="${esc(s.clearSearch)}" hidden>
          ${icon('x', 17)}
        </button>
      </div>

      <div class="filters-row" role="tablist" aria-label="${esc(s.searchPlaceholder)}">
        <button class="chip" type="button" role="tab" data-action="filter" data-filter="all">${esc(s.filterAll)}</button>
        <button class="chip" type="button" role="tab" data-action="filter" data-filter="favorites">${icon('star', 14)}${esc(s.filterFavorites)}</button>
        <button class="restore-btn" type="button" data-action="restore" hidden>
          ${icon('restore', 16)}<span id="gallery-restore-text"></span>
        </button>
      </div>

      <button id="gallery-add" class="btn btn-soft btn-block add-btn" type="button" data-action="add-videos">
        ${icon('plus', 18)}<span>${esc(s.addVideos)}</span>
      </button>

      <div class="list-meta">
        <span class="count" id="gallery-count"></span>
        <div class="actions">
          <button class="text-btn" type="button" id="gallery-select-all" data-action="select-all">${esc(s.selectAll)}</button>
          <button class="text-btn" type="button" id="gallery-clear-sel" data-action="clear-selection">${esc(s.clearSelection)}</button>
        </div>
      </div>

      <div id="gallery-list" class="video-list"></div>
      <div id="gallery-notes" class="foot-notes"></div>
    </div>

    <div id="gallery-bar" class="bottom-bar" hidden></div>
  `;

  updateGalleryDynamic(app);
  const scroller = $('#gallery-scroll', root);
  if (scroller) scroller.scrollTop = prevScroll;
  if (keepSearchFocus) {
    const input = $('#gallery-search', root);
    if (input) {
      input.focus();
      const len = input.value.length;
      try { input.setSelectionRange(len, len); } catch (_) { /* ignore */ }
    }
  }
}

/** يحدّث القائمة والأزرار السفلية من غير ما يلمس خانة البحث. */
export function updateGalleryDynamic(app) {
  const root = app.galleryEl;
  const s = app.s();
  const state = app.state;
  const visible = app.visibleVideos();

  const clearBtn = $('[data-action="clear-search"]', root);
  if (clearBtn) clearBtn.hidden = !(state.query && state.query.length > 0);

  root.querySelectorAll('[data-filter]').forEach((chip) => {
    const on = chip.dataset.filter === state.filter;
    chip.classList.toggle('selected', on);
    chip.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  const restoreBtn = $('.restore-btn', root);
  if (restoreBtn) {
    const restorable = app.restorableLast();
    restoreBtn.hidden = restorable.count <= 0;
    const txt = $('#gallery-restore-text', root);
    if (txt) txt.textContent = s.restore(restorable.count);
  }

  const addBtn = $('#gallery-add', root);
  if (addBtn) addBtn.hidden = state.videos.length === 0;

  const countEl = $('#gallery-count', root);
  if (countEl) countEl.textContent = s.videoCount(visible.length);

  const selectAllBtn = $('#gallery-select-all', root);
  if (selectAllBtn) {
    const allSelected = visible.length > 0 && visible.every((v) => state.selectedIds.includes(v.id));
    selectAllBtn.disabled = visible.length === 0 || allSelected;
  }
  const clearSelBtn = $('#gallery-clear-sel', root);
  if (clearSelBtn) clearSelBtn.disabled = state.selectedIds.length === 0;

  const listEl = $('#gallery-list', root);
  if (listEl) listEl.innerHTML = listHtml(app, visible);

  const notesEl = $('#gallery-notes', root);
  if (notesEl) notesEl.innerHTML = notesHtml(app);

  const bar = $('#gallery-bar', root);
  if (bar) {
    const count = state.selectedIds.length;
    if (count > 0) {
      bar.hidden = false;
      bar.innerHTML = `
        <div class="bar-text"><strong>${esc(s.selectedCount(count))}</strong> — ${esc(s.selectedOrderHint)}</div>
        <button class="btn btn-primary btn-block" type="button" data-action="ok-setup">
          ${icon('check', 19)}<span>${esc(s.okSetup)}</span>
        </button>`;
    } else {
      bar.hidden = true;
      bar.innerHTML = '';
    }
  }
}

function listHtml(app, visible) {
  const s = app.s();
  const state = app.state;

  if (state.videos.length === 0) {
    return `
      <div class="empty">
        <div class="glyph">${icon('film', 38)}</div>
        <h3>${esc(s.emptyTitle)}</h3>
        <p>${esc(s.emptySubtitle)}</p>
        <button class="btn btn-primary" type="button" data-action="add-videos">
          ${icon('plus', 19)}<span>${esc(s.addVideos)}</span>
        </button>
      </div>`;
  }

  if (visible.length === 0) {
    const hasQuery = !!(state.query && state.query.trim());
    const favoritesEmpty = state.filter === 'favorites' && !state.videos.some((v) => v.favorite);
    if (favoritesEmpty) {
      return `
        <div class="empty">
          <div class="glyph gold">${icon('star', 38)}</div>
          <h3>${esc(s.noFavoritesTitle)}</h3>
          <p>${esc(s.noFavoritesSubtitle)}</p>
          <button class="btn btn-soft" type="button" data-action="filter" data-filter="all">${esc(s.filterAll)}</button>
        </div>`;
    }
    return `
      <div class="empty">
        <div class="glyph">${icon('search', 38)}</div>
        <h3>${esc(s.noResultsTitle)}</h3>
        <p>${esc(s.noResultsSubtitle(state.query.trim()))}</p>
        <button class="btn btn-soft" type="button" data-action="clear-search">${esc(s.clearSearch)}</button>
      </div>`;
  }

  return visible.map((video) => cardHtml(app, video)).join('');
}

function cardHtml(app, video) {
  const s = app.s();
  const order = app.state.selectedIds.indexOf(video.id);
  const selected = order >= 0;
  const fav = !!video.favorite;

  const metaParts = [];
  const res = resolutionText(video.width, video.height);
  if (res) metaParts.push(res);
  if (video.sessionOnly) metaParts.push(s.sessionOnlyBadge);
  const meta = metaParts.map(esc).join(`<span class="dot">•</span>`);

  const thumb = video.thumb
    ? `<img src="${esc(video.thumb)}" alt="" loading="lazy" decoding="async">`
    : `<div class="thumb-fallback">${icon('film', 46)}</div>`;

  return `
    <article class="video-card${selected ? ' selected' : ''}" data-id="${esc(video.id)}" role="checkbox"
             aria-checked="${selected ? 'true' : 'false'}" tabindex="0"
             aria-label="${esc(video.title)}${selected ? ' — ' + esc(s.playOrder(order + 1)) : ''}">
      <div class="thumb">
        ${thumb}
        <span class="duration-badge">${esc(formatDuration(video.durationMs))}</span>
        <span class="order-badge" aria-hidden="true"><span class="num">${order + 1}</span>${esc(s.badgeSelected)}</span>
        <button class="icon-btn fav-btn${fav ? ' on' : ''}" type="button" data-action="toggle-fav" data-id="${esc(video.id)}"
                aria-label="${esc(fav ? s.removeFavorite : s.addFavorite)}" aria-pressed="${fav ? 'true' : 'false'}">
          ${icon(fav ? 'star-filled' : 'star', 20)}
        </button>
      </div>
      <div class="info">
        <div class="text">
          <p class="title">${esc(video.title)}</p>
          <p class="meta">${meta}</p>
        </div>
        <button class="icon-btn remove-btn" type="button" data-action="remove-video" data-id="${esc(video.id)}"
                aria-label="${esc(s.removeVideo)}">${icon('trash', 18)}</button>
      </div>
    </article>`;
}

function notesHtml(app) {
  const s = app.s();
  const state = app.state;
  const notes = [];

  const sessionCount = state.videos.filter((v) => v.sessionOnly).length;
  if (sessionCount > 0) {
    notes.push(`<div class="info-note warn">${icon('info', 15)}<span>${esc(s.sessionOnlyNote)}</span></div>`);
  }

  notes.push(`<div class="info-note">${icon('lock', 15)}<span>${esc(s.storageNote)}</span></div>`);

  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (!standalone) {
    notes.push(`<div class="info-note">${icon('home', 15)}<span>${esc(s.homeTip)}</span></div>`);
  }

  return notes.join('');
}
