// ごみ収集ナビ: 裏モード(その日だけ有効)のときは、画面をダークグレーにする。地図そのものは明るいまま。
// 白や薄いグレーの背景だけを暗くし、黒い文字を明るくする。コースの色(帯・ボタンなど)はそのまま残す。
// 収集済みや色分けの行は、見分けやすいように今の明るい色のままにする。
(function () {
  if (window.__uraLoaded) return; window.__uraLoaded = true;
  var KEY = 'gomi_admin_nav';
  // ナビ単体で開いた場合は、いつも明るいまま。ごみ収集アプリから開いたときだけ(そのタブの間は)暗くする
  function fromApp() {
    try {
      if ((document.referrer || '').indexOf('/gomi-app/') >= 0) sessionStorage.setItem('gomi_navi_from_app', '1');
      return sessionStorage.getItem('gomi_navi_from_app') === '1';
    } catch (e) { return false; }
  }
  function isOn() { if (!fromApp()) return false; try { var v = localStorage.getItem(KEY), d = new Date(), t = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); return v === '1' || v === t; } catch (e) { return false; } }

  var BASE = '#26262b', PANEL = '#34343c', SOFT = '#3f3f49', LINE = '#55555f', TEXT = '#f0f0f2', MUTED = '#bcbcc6';
  var EXEMPT = '.leaflet-container, #ynb';   // 地図(道や目印が読めるように)と、はい/いいえの画面はそのまま
  var saved = new Map();

  function parse(c) { var m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c || ''); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; }
  function luma(c) { return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b; }
  function chroma(c) { return Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b); }
  function set(el, prop, val) {
    var s = saved.get(el); if (!s) { s = {}; saved.set(el, s); }
    if (!(prop in s)) s[prop] = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
    el.style.setProperty(prop, val, 'important');
  }
  function restore(el) {
    var s = saved.get(el); if (!s) return;
    for (var p in s) { if (s[p][0]) el.style.setProperty(p, s[p][0], s[p][1]); else el.style.removeProperty(p); }
    saved.delete(el);
  }
  function restoreTree(el) { restore(el); var all = el.querySelectorAll('*'); for (var i = 0; i < all.length; i++) restore(all[i]); }

  function walk(el, onDark) {
    if (el.nodeType !== 1) return;
    var tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IMG' || tag === 'CANVAS' || tag === 'svg' || tag === 'IFRAME') return;
    if (el.matches(EXEMPT)) { restoreTree(el); return; }
    restore(el);
    var cs = getComputedStyle(el), bg = parse(cs.backgroundColor), dark = onDark;
    if (bg && bg.a > 0.35) {
      if (chroma(bg) < 28 && luma(bg) > 200) { set(el, 'background-color', luma(bg) > 248 ? PANEL : SOFT); dark = true; }
      else if (chroma(bg) >= 28 && chroma(bg) < 70 && luma(bg) > 215) { set(el, 'background-color', SOFT); dark = true; }   // 薄い注意書きなどの淡い色
      else dark = luma(bg) < 130;
    }
    if (dark) {
      var c = parse(cs.color);
      if (c) {
        if (chroma(c) < 45 && luma(c) < 100) set(el, 'color', TEXT);
        else if (chroma(c) < 45 && luma(c) < 175) set(el, 'color', MUTED);
        else if (luma(c) < 120) set(el, 'color', 'rgb(' + Math.round(c.r + (255 - c.r) * 0.55) + ',' + Math.round(c.g + (255 - c.g) * 0.55) + ',' + Math.round(c.b + (255 - c.b) * 0.55) + ')');
      }
      ['Top', 'Right', 'Bottom', 'Left'].forEach(function (side) { var bc = parse(cs['border' + side + 'Color']); if (bc && bc.a > 0.3 && parseFloat(cs['border' + side + 'Width']) > 0 && chroma(bc) < 40 && luma(bc) > 170) set(el, 'border-' + side.toLowerCase() + '-color', LINE); });
    }
    for (var i = 0; i < el.children.length; i++) walk(el.children[i], dark);
  }

  function parentDark(el) {
    for (var p = el.parentElement; p; p = p.parentElement) {
      var bg = parse(getComputedStyle(p).backgroundColor);
      if (bg && bg.a > 0.35) return luma(bg) < 130;
    }
    return true;
  }

  var mo = null, queue = new Set(), timer = null;
  function flush() {
    timer = null;
    var list = Array.from(queue); queue.clear();
    if (mo) mo.disconnect();
    list.forEach(function (el) { if (el.isConnected && !el.closest(EXEMPT)) walk(el, el === document.body ? true : parentDark(el)); else if (el.isConnected) restoreTree(el); });
    observe();
  }
  function observe() { if (mo) mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); }
  function start() {
    document.body.classList.add('ura');
    document.documentElement.style.background = BASE;
    set(document.body, 'background-color', BASE);
    document.body.style.setProperty('background-color', BASE, 'important');
    for (var i = 0; i < document.body.children.length; i++) walk(document.body.children[i], true);
    var bc = parse(getComputedStyle(document.body).color); if (bc && luma(bc) < 120) document.body.style.setProperty('color', TEXT, 'important');
    mo = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'childList') m.addedNodes.forEach(function (n) { if (n.nodeType === 1) queue.add(n); });
        else if (m.target !== document.body) queue.add(m.target);
      });
      if (queue.size && !timer) timer = setTimeout(flush, 30);
    });
    observe();
  }
  function stop() {
    if (mo) { mo.disconnect(); mo = null; }
    queue.clear();
    restoreTree(document.body);
    document.body.style.removeProperty('background-color'); document.body.style.removeProperty('color');
    document.documentElement.style.background = '';
    document.body.classList.remove('ura');
  }
  var active = false;
  function check() { var on = isOn(); if (on === active) return; active = on; if (on) start(); else stop(); }
  check();
  window.addEventListener('pageshow', check);
  window.addEventListener('storage', check);
  // トップ画面で、裏モードを入れた・やめた直後にも切り替える
  document.addEventListener('click', function () { setTimeout(check, 400); });
  setInterval(check, 2000);
})();
