/*
 * Runt rule for paragraphs: the last line of every multi-line paragraph
 * should be about 75% as long as the lines above it.
 *
 * For each <p>, if the last line is short, narrow the paragraph just enough
 * that the last line fills ~75% while keeping the same number of lines.
 * Paragraphs are never narrowed by more than MAX_SHRINK of their width.
 * Re-runs on resize, after web fonts load, and when hidden content appears.
 */
(function () {
  var TARGET = 0.75;     // desired last-line fill
  var MAX_SHRINK = 0.3;  // never narrow a paragraph by more than 30%
  var PRECISION = 2;     // px

  function measure(p) {
    var range = document.createRange();
    range.selectNodeContents(p);
    var rects = range.getClientRects();
    var lines = {};
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (r.width < 1) continue;
      var key = Math.round(r.top + r.height / 2);
      // merge rects whose vertical centres are within a few px (same line)
      var found = null;
      for (var k in lines) { if (Math.abs(k - key) < 4) { found = k; break; } }
      if (found === null) { lines[key] = { l: r.left, r: r.right }; }
      else { lines[found].l = Math.min(lines[found].l, r.left); lines[found].r = Math.max(lines[found].r, r.right); }
    }
    var keys = Object.keys(lines).map(Number).sort(function (a, b) { return a - b; });
    if (!keys.length) return { count: 0, fill: 1 };
    var widest = 0;
    keys.forEach(function (k) { widest = Math.max(widest, lines[k].r - lines[k].l); });
    var last = lines[keys[keys.length - 1]];
    return { count: keys.length, fill: widest ? (last.r - last.l) / widest : 1 };
  }

  function contentWidth(p) {
    var cs = getComputedStyle(p);
    return p.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
  }

  // Remember the parent's width after we touch a paragraph, so a parent that
  // shrink-wraps its content doesn't re-trigger the observer in a loop.
  function recordParent(p) {
    var el = p.parentElement; if (!el) return;
    var cs = getComputedStyle(el);
    parentWidths.set(el, Math.round(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)));
  }

  function fix(p) {
    fitParagraph(p);
    recordParent(p);
  }

  function fitParagraph(p) {
    p.style.maxWidth = '';
    p.style.marginLeft = p.dataset.runtMl || '';
    p.style.marginRight = p.dataset.runtMr || '';
    if (!p.offsetParent && getComputedStyle(p).position !== 'fixed') return; // hidden
    var full = contentWidth(p);
    if (full < 120) return;
    var base = measure(p);
    if (base.count < 2 || base.fill >= TARGET) return;

    var cs = getComputedStyle(p);
    var boxExtra = p.getBoundingClientRect().width - full;
    var set = function (w) { p.style.maxWidth = (w + boxExtra) + 'px'; };
    if (cs.textAlign === 'center') { p.style.marginLeft = 'auto'; p.style.marginRight = 'auto'; }

    // 1. narrowest width that keeps the same line count
    var lo = full * (1 - MAX_SHRINK), hi = full;
    set(lo);
    if (measure(p).count !== base.count) {
      while (hi - lo > PRECISION) {
        var mid = (lo + hi) / 2; set(mid);
        if (measure(p).count === base.count) hi = mid; else lo = mid;
      }
      lo = hi;
    }
    set(lo);
    if (measure(p).fill < TARGET) return; // best possible: as balanced as allowed

    // 2. widest width (least change) where the last line reaches the target
    var good = lo, bad = full;
    while (bad - good > PRECISION) {
      var m = (good + bad) / 2; set(m);
      var r = measure(p);
      if (r.count === base.count && r.fill >= TARGET) good = m; else bad = m;
    }
    set(good);
  }

  var paras = [];
  var parentWidths = new WeakMap();

  function runAll() { paras.forEach(fix); }

  function init() {
    paras = Array.prototype.slice.call(document.querySelectorAll('main p, section p, footer p'));
    paras.forEach(function (p) {
      p.dataset.runtMl = p.style.marginLeft;
      p.dataset.runtMr = p.style.marginRight;
    });
    runAll();

    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function (entries) {
        entries.forEach(function (e) {
          var el = e.target, w = Math.round(e.contentRect.width);
          if (parentWidths.get(el) === w) return;
          parentWidths.set(el, w);
          paras.forEach(function (p) { if (p.parentElement === el) fix(p); });
        });
      });
      var seen = new Set();
      paras.forEach(function (p) {
        var parent = p.parentElement;
        if (parent && !seen.has(parent)) { seen.add(parent); ro.observe(parent); }
      });
    } else {
      var t;
      window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(runAll, 150); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(runAll);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
