/*
 * "Add Tikd to your home screen" prompt for the web app.
 *
 * - Hidden when Tikd already runs from the home screen (standalone).
 * - Waits for real use: shown on a return visit, or after about 40 seconds and a few taps
 *   on the first visit, so it never covers the first screens.
 * - Android / desktop Chrome and Edge: a real "Install" button (beforeinstallprompt).
 * - iPhone / iPad: Safari has no install API, so it shows Share > Add to Home Screen steps.
 * - "Not now" waits 14 days; after 3 of those it stops asking. Installing stops it for good.
 *
 * Plain script with no dependencies, so it works with any build of the app. Everything it
 * remembers stays in this browser's localStorage under "tikd.installPrompt".
 */
(function () {
  'use strict';

  var KEY = 'tikd.installPrompt';
  var SNOOZE_DAYS = 14;
  var MAX_SNOOZES = 3;
  var FIRST_VISIT_DELAY_MS = 40000;
  var FIRST_VISIT_TAPS = 3;
  var RETURN_VISIT_DELAY_MS = 6000;
  var ICON = '/app/icons/icon-192.png';

  var params = new URLSearchParams(location.search);
  var forced = params.get('install-prompt'); // "ios" | "android" | "manual": preview for testing

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private mode */ }
  }

  function isStandalone() {
    return (window.matchMedia && (matchMedia('(display-mode: standalone)').matches ||
      matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone === true;
  }

  var ua = navigator.userAgent || '';
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/.test(ua);
  // Instagram, Facebook, TikTok, LINE, etc. open links in a browser that cannot add to home screen.
  var inAppBrowser = /FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Snapchat|Twitter/i.test(ua);
  var iosSafari = isIOS && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);

  var state = load();
  if (isStandalone()) {
    if (!state.installed) { state.installed = true; save(state); }
    return;
  }

  var deferred = null; // the browser's install event (Chrome, Edge, Samsung Internet)
  var shown = false;
  var root = null;

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
  });
  window.addEventListener('appinstalled', function () {
    state.installed = true;
    save(state);
    close();
  });

  function allowedNow() {
    if (forced) return true;
    if (state.installed || (state.snoozes || 0) >= MAX_SNOOZES) return false;
    if (state.snoozedUntil && Date.now() < state.snoozedUntil) return false;
    return true;
  }

  function mode() {
    if (forced === 'ios' || forced === 'android' || forced === 'manual') return forced;
    if (isIOS) return 'ios';
    if (deferred) return 'android';
    if (isAndroid) return 'manual'; // e.g. Firefox: no install event, but the menu can add it
    return null; // desktop without an install event: nothing useful to offer
  }

  // ---------- timing ----------
  state.visits = (state.visits || 0) + 1;
  state.lastVisit = Date.now();
  save(state);

  var taps = 0;
  var startedAt = Date.now();
  var returning = state.visits > 1;

  function ready() {
    var elapsed = Date.now() - startedAt;
    if (forced) return elapsed > 800;
    if (returning) return elapsed > RETURN_VISIT_DELAY_MS;
    return elapsed > FIRST_VISIT_DELAY_MS && taps >= FIRST_VISIT_TAPS;
  }

  function typing() {
    var el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  document.addEventListener('pointerup', function () { taps++; }, true);

  var timer = setInterval(function () {
    if (shown) { clearInterval(timer); return; }
    if (!allowedNow()) { clearInterval(timer); return; }
    if (document.visibilityState !== 'visible' || typing() || !ready()) return;
    var m = mode();
    if (!m) return; // the install event may still arrive later
    clearInterval(timer);
    open(m);
  }, 1000);

  // ---------- UI ----------
  var CSS = [
    '.tk-ip{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;justify-content:center;',
    'padding:0 12px calc(12px + env(safe-area-inset-bottom));pointer-events:none;',
    'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}',
    '.tk-ip__card{pointer-events:auto;width:100%;max-width:420px;box-sizing:border-box;background:#fff;color:#1E1640;',
    'border-radius:20px;padding:18px 18px 16px;box-shadow:0 12px 40px rgba(45,30,138,.28),0 2px 8px rgba(0,0,0,.08);',
    'transform:translateY(120%);transition:transform .32s cubic-bezier(.2,.9,.3,1.1)}',
    '.tk-ip--in .tk-ip__card{transform:translateY(0)}',
    '.tk-ip__top{display:flex;gap:14px;align-items:center}',
    '.tk-ip__icon{width:56px;height:56px;border-radius:14px;flex:none;box-shadow:0 2px 6px rgba(45,30,138,.25)}',
    '.tk-ip__title{font-size:17px;font-weight:700;margin:0 0 2px;line-height:1.25}',
    '.tk-ip__sub{font-size:14px;margin:0;color:#5B537A;line-height:1.35}',
    '.tk-ip__x{margin-left:auto;align-self:flex-start;background:none;border:0;padding:6px;margin-top:-6px;margin-right:-6px;',
    'color:#8A83A6;font-size:22px;line-height:1;cursor:pointer;border-radius:10px}',
    '.tk-ip__steps{list-style:none;margin:14px 0 0;padding:12px 14px;background:#F4F1FE;border-radius:14px;font-size:15px;line-height:1.4}',
    '.tk-ip__steps li{display:flex;align-items:center;gap:10px;padding:4px 0}',
    '.tk-ip__n{flex:none;width:22px;height:22px;border-radius:11px;background:#6C4CF1;color:#fff;font-size:13px;font-weight:700;',
    'display:inline-flex;align-items:center;justify-content:center}',
    '.tk-ip__g{display:inline-flex;vertical-align:-5px;width:22px;height:22px;color:#0A84FF;margin:0 2px}',
    '.tk-ip__b{font-weight:600}',
    '.tk-ip__row{display:flex;gap:10px;margin-top:14px}',
    '.tk-ip__btn{flex:1;border:0;border-radius:14px;padding:13px 14px;font-size:16px;font-weight:700;cursor:pointer;font-family:inherit}',
    '.tk-ip__btn--go{background:#6C4CF1;color:#fff}',
    '.tk-ip__btn--later{background:#EEEAFD;color:#4B32C9}',
    '@media (prefers-color-scheme:dark){.tk-ip__card{background:#221A45;color:#F3F0FF;box-shadow:0 12px 40px rgba(0,0,0,.5)}',
    '.tk-ip__sub{color:#B9B1D9}.tk-ip__steps{background:#2E2458}.tk-ip__btn--later{background:#2E2458;color:#D8CEFF}',
    '.tk-ip__x{color:#9E96C2}.tk-ip__g{color:#4DA3FF}}',
    '@media (prefers-reduced-motion:reduce){.tk-ip__card{transition:none}}'
  ].join('');

  var SHARE_SVG = '<svg class="tk-ip__g" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  var ADD_SVG = '<svg class="tk-ip__g" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>';
  var MENU_SVG = '<svg class="tk-ip__g" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';

  function step(n, html) {
    return '<li><span class="tk-ip__n">' + n + '</span><span>' + html + '</span></li>';
  }

  function body(m) {
    if (m === 'ios' && inAppBrowser) {
      return '<ol class="tk-ip__steps">' +
        step(1, 'Open this page in <span class="tk-ip__b">Safari</span> (tap ••• then <span class="tk-ip__b">Open in browser</span>)') +
        step(2, 'Then tap Share ' + SHARE_SVG + ' and <span class="tk-ip__b">Add to Home Screen</span>') +
        '</ol>';
    }
    if (m === 'ios') {
      return '<ol class="tk-ip__steps">' +
        step(1, 'Tap <span class="tk-ip__b">Share</span> ' + SHARE_SVG + (iosSafari ? ' (or ••• then Share)' : '')) +
        step(2, 'Choose <span class="tk-ip__b">Add to Home Screen</span> ' + ADD_SVG) +
        step(3, 'Tap <span class="tk-ip__b">Add</span>') +
        '</ol>';
    }
    if (m === 'manual') {
      return '<ol class="tk-ip__steps">' +
        step(1, 'Open your browser menu ' + MENU_SVG) +
        step(2, 'Tap <span class="tk-ip__b">Add to Home screen</span> or <span class="tk-ip__b">Install app</span>') +
        '</ol>';
    }
    return '';
  }

  function open(m) {
    shown = true;
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    root = document.createElement('div');
    root.className = 'tk-ip';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-labelledby', 'tk-ip-title');
    root.setAttribute('aria-describedby', 'tk-ip-sub');
    var install = m === 'android';
    root.innerHTML =
      '<div class="tk-ip__card">' +
        '<div class="tk-ip__top">' +
          '<img class="tk-ip__icon" src="' + ICON + '" alt="" width="56" height="56">' +
          '<div><p class="tk-ip__title" id="tk-ip-title">Add Tikd to your home screen</p>' +
          '<p class="tk-ip__sub" id="tk-ip-sub">Opens full screen like an app, one tap away.</p></div>' +
          '<button class="tk-ip__x" type="button" aria-label="Close" data-act="later">&#x2715;</button>' +
        '</div>' +
        body(m) +
        '<div class="tk-ip__row">' +
          (install
            ? '<button class="tk-ip__btn tk-ip__btn--later" type="button" data-act="later">Not now</button>' +
              '<button class="tk-ip__btn tk-ip__btn--go" type="button" data-act="install">Install</button>'
            : '<button class="tk-ip__btn tk-ip__btn--go" type="button" data-act="later">Got it</button>') +
        '</div>' +
      '</div>';

    root.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-act]');
      if (!t) return;
      if (t.getAttribute('data-act') === 'install') doInstall();
      else snooze();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(root);
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('tk-ip--in'); }); });
  }

  function onKey(e) { if (e.key === 'Escape') snooze(); }

  function snooze() {
    if (!forced) {
      state.snoozes = (state.snoozes || 0) + 1;
      state.snoozedUntil = Date.now() + SNOOZE_DAYS * 86400000;
      save(state);
    }
    close();
  }

  function doInstall() {
    if (!deferred) { snooze(); return; }
    var ev = deferred;
    deferred = null;
    ev.prompt();
    ev.userChoice.then(function (r) {
      if (r && r.outcome === 'accepted') { state.installed = true; save(state); close(); }
      else snooze();
    }, snooze);
  }

  function close() {
    document.removeEventListener('keydown', onKey);
    if (!root) return;
    var el = root;
    root = null;
    el.classList.remove('tk-ip--in');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 350);
  }
})();
