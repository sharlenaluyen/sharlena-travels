/*
 * Runt rule for paragraphs: the last line of every multi-line paragraph
 * should be about 75% as long as the lines above it.
 *
 * For each <p>, if the last line is short, narrow the paragraph just enough
 * that the last line fills ~75% while keeping the same number of lines
 * (so page height never changes). Never narrows by more than MAX_SHRINK.
 *
 * Performance: nothing runs until the page has finished loading. Work is done
 * in short slices (at most SLICE_MS each) in idle time, so it never competes
 * with images, video, scrolling or taps. A paragraph is refitted only when its
 * column width changes (e.g. rotation, a tab becoming visible) or after web
 * fonts finish loading.
 */
(function () {
  var TARGET = 0.75;     // desired last-line fill
  var MAX_SHRINK = 0.3;  // never narrow a paragraph by more than 30%
  var PRECISION = 2;     // px
  var SLICE_MS = 8;      // longest single burst of work

  function measure(p) {
    var range = document.createRange();
    range.selectNodeContents(p);
    var rects = range.getClientRects();
    var lines = [];
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (r.width < 1) continue;
      var mid = r.top + r.height / 2, line = null;
      for (var j = 0; j < lines.length; j++) { if (Math.abs(lines[j].mid - mid) < 4) { line = lines[j]; break; } }
      if (!line) lines.push({ mid: mid, l: r.left, r: r.right });
      else { line.l = Math.min(line.l, r.left); line.r = Math.max(line.r, r.right); }
    }
    if (!lines.length) return { count: 0, fill: 1 };
    lines.sort(function (a, b) { return a.mid - b.mid; });
    var widest = 0;
    lines.forEach(function (ln) { widest = Math.max(widest, ln.r - ln.l); });
    var last = lines[lines.length - 1];
    return { count: lines.length, fill: widest ? (last.r - last.l) / widest : 1 };
  }

  function contentWidth(el) {
    var cs = getComputedStyle(el);
    return el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  }

  // Returns false if the paragraph can't be measured yet (hidden).
  function fit(p) {
    p.style.maxWidth = '';
    p.style.marginLeft = p.dataset.runtMl || '';
    p.style.marginRight = p.dataset.runtMr || '';
    if (!p.getClientRects().length) return false;
    var box = p.getBoundingClientRect().width;
    var full = contentWidth(p);
    if (full < 120) return true;
    var base = measure(p);
    if (base.count < 2 || base.fill >= TARGET) return true;

    var extra = box - full;
    var set = function (w) { p.style.maxWidth = (w + extra) + 'px'; };
    if (getComputedStyle(p).textAlign === 'center') { p.style.marginLeft = 'auto'; p.style.marginRight = 'auto'; }

    // 1. narrowest width (within MAX_SHRINK) that keeps the same line count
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
    if (measure(p).fill < TARGET) return true; // best possible within the limit

    // 2. widest width (least change) where the last line reaches the target
    var good = lo, bad = full;
    while (bad - good > PRECISION) {
      var m = (good + bad) / 2; set(m);
      var r = measure(p);
      if (r.count === base.count && r.fill >= TARGET) good = m; else bad = m;
    }
    set(good);
    return true;
  }

  var paras = [], queue = new Set(), scheduled = false, parentWidths = new WeakMap();

  var idle = window.requestIdleCallback
    ? function (cb) { requestIdleCallback(cb, { timeout: 150 }); }
    : function (cb) { setTimeout(cb, 50); };

  function schedule() {
    if (scheduled || !queue.size) return;
    scheduled = true;
    idle(process);
  }

  function process() {
    scheduled = false;
    var start = performance.now();
    var it = queue.values();
    while (queue.size && performance.now() - start < SLICE_MS) {
      var p = it.next().value;
      queue.delete(p);
      fit(p);
      recordParent(p);
    }
    schedule();
  }

  function enqueue(list) { list.forEach(function (p) { queue.add(p); }); schedule(); }

  // Remember each column's width after fitting, so our own changes never
  // re-trigger the observer and only real width changes cause a refit.
  function recordParent(p) {
    var el = p.parentElement;
    if (el) parentWidths.set(el, Math.round(contentWidth(el)));
  }

  function init() {
    paras = Array.prototype.slice.call(document.querySelectorAll('main p, section p, footer p'));
    if (!paras.length) return;
    paras.forEach(function (p) {
      p.dataset.runtMl = p.style.marginLeft;
      p.dataset.runtMr = p.style.marginRight;
    });
    enqueue(paras);

    if ('ResizeObserver' in window) {
      var byParent = new Map();
      paras.forEach(function (p) {
        var el = p.parentElement; if (!el) return;
        if (!byParent.has(el)) byParent.set(el, []);
        byParent.get(el).push(p);
      });
      var ro = new ResizeObserver(function (entries) {
        entries.forEach(function (e) {
          var el = e.target, w = Math.round(contentWidth(el));
          if (parentWidths.get(el) === w) return;
          parentWidths.set(el, w);
          enqueue(byParent.get(el) || []);
        });
      });
      byParent.forEach(function (_, el) { ro.observe(el); });
    } else {
      var t;
      window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { enqueue(paras); }, 200); }, { passive: true });
    }

    // Text metrics change once the web fonts arrive.
    if (document.fonts) {
      var refitAll = function () { enqueue(paras); };
      document.fonts.ready.then(refitAll);
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', refitAll);
    }
  }

  // Wait for the page (images, video poster, fonts) to finish loading first.
  if (document.readyState === 'complete') init();
  else window.addEventListener('load', init);
})();
