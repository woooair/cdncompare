/* ============================================================
   CDNCompare.com — Live client-side tools engine
   Vanilla JS only. No third-party requests, no backend calls.
   Every calculator/analyzer runs locally in the browser and
   updates its result as the input changes. Indicative estimates
   are labeled as such; figures are reference benchmarks, not
   live vendor quotes.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- helpers ---------- */

  function $(root, selector) { return root.querySelector(selector); }
  function $all(root, selector) { return Array.prototype.slice.call(root.querySelectorAll(selector)); }

  function num(el, fallback) {
    if (!el) return fallback;
    var v = parseFloat(el.value);
    return isFinite(v) ? v : fallback;
  }

  function money(n) {
    if (!isFinite(n)) return "—";
    return "$" + n.toFixed(n < 1 ? 2 : 0);
  }

  function fmt(n) {
    if (!isFinite(n)) return "—";
    return n >= 1000 ? (n / 1000).toFixed(1) + "k" : n.toFixed(0);
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function parseHeaders(text) {
    var out = {};
    (text || "").split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line || line.indexOf("#") === 0 || /^HTTP\/\d/i.test(line)) return;
      var idx = line.indexOf(":");
      if (idx === -1) return;
      var name = line.slice(0, idx).trim().toLowerCase();
      var value = line.slice(idx + 1).trim();
      if (name) out[name] = value;
    });
    return out;
  }

  /* ============================================================
     1. CDN cost calculator
     ============================================================ */
  function initCostCalculator(root) {
    var tiers = [
      { name: "Economy / entry", band: 0.02, req: 0.0001, store: 0.01 },
      { name: "Standard / growth", band: 0.06, req: 0.0004, store: 0.03 },
      { name: "Enterprise / premium", band: 0.12, req: 0.0010, store: 0.06 }
    ];

    function run() {
      var trafficGb = num($(root, '[data-in="traffic-gb"]'), 0);
      var reqsM = num($(root, '[data-in="requests-m"]'), 0);      // millions / month
      var storageGb = num($(root, '[data-in="storage-gb"]'), 0);
      var out = $(root, '[data-out="cost-table"]');
      if (!out) return;

      var rows = tiers.map(function (t) {
        var bandCost = trafficGb * t.band;
        var reqCost = reqsM * 1000 * t.req;   // million -> thousand requests
        var storeCost = storageGb * t.store;
        var total = bandCost + reqCost + storeCost;
        return "<tr>" +
          "<td><strong>" + esc(t.name) + "</strong></td>" +
          "<td>" + money(bandCost) + "</td>" +
          "<td>" + money(reqCost) + "</td>" +
          "<td>" + money(storeCost) + "</td>" +
          "<td><strong>" + money(total) + "</strong></td>" +
          "</tr>";
      }).join("");

      out.innerHTML =
        '<table><thead><tr><th>Tier (reference)</th><th>Bandwidth</th><th>Requests</th><th>Storage</th><th>Est. / month</th></tr></thead><tbody>' +
        rows + "</tbody></table>" +
        '<p class="currency-note" style="margin-top:10px">Reference 2026 benchmarks per GB / per 1k requests / per GB-month. Real rates vary by region, contract tier, egress and add-ons. This is an estimate, not a vendor quote.</p>';
    }

    $all(root, "input").forEach(function (i) { i.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     2. Cache hit-ratio savings calculator
     ============================================================ */
  function initCacheSavings(root) {
    function run() {
      var originGb = num($(root, '[data-in="origin-gb"]'), 0);
      var current = Math.min(100, Math.max(0, num($(root, '[data-in="current-hit"]'), 0))) / 100;
      var target = Math.min(100, Math.max(0, num($(root, '[data-in="target-hit"]'), 0))) / 100;
      var originPrice = num($(root, '[data-in="origin-price"]'), 0.08);
      var out = $(root, '[data-out="savings-report"]');
      if (!out) return;

      var currentOrigin = originGb * (1 - current);
      var targetOrigin = originGb * (1 - target);
      var savedGb = Math.max(0, currentOrigin - targetOrigin);
      var savedMoney = savedGb * originPrice;

      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(currentOrigin) + " GB</div><div class=\"label\">Origin bandwidth now</div></div>" +
        '<div class="result-stat"><div class="num">' + fmt(targetOrigin) + " GB</div><div class=\"label\">Origin bandwidth at target</div></div>" +
        '<div class="result-stat"><div class="num">' + fmt(savedGb) + " GB</div><div class=\"label\">Egress avoided / month</div></div>" +
        '<div class="result-stat"><div class="num">' + money(savedMoney) + "</div><div class=\"label\">Est. origin cost saved / month</div></div>" +
        "</div>" +
        '<p class="currency-note" style="margin-top:10px">Savings use your origin egress price ($/GB). Edge caching also lowers origin load and latency; those benefits are not priced here.</p>';
    }

    $all(root, "input").forEach(function (i) { i.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     3. HTTP response header analyzer
     ============================================================ */
  function initHeaderAnalyzer(root) {
    var signatures = [
      { name: "Cloudflare", heads: ["cf-ray", "cf-cache-status", "cf-request-id", "cf-cache", "server:cloudflare"], hosts: ["cloudflare"] },
      { name: "Amazon CloudFront", heads: ["x-amz-cf-pop", "x-amz-cf-id", "x-amz-cf-pop-id"], hosts: ["cloudfront"] },
      { name: "Fastly", heads: ["x-served-by", "x-fastly-request-id", "x-fastly-pop"], hosts: ["fastly"] },
      { name: "Bunny CDN", heads: ["x-bunny-cache", "bunny"], hosts: ["bunny", "b-cdn.net"] },
      { name: "KeyCDN", heads: ["x-keycdn-cache"], hosts: ["kxcdn", "keycdn"] },
      { name: "Azure CDN / Front Door", heads: ["x-azure-edge", "x-azure-ref", "x-azure-fdid"], hosts: ["azureedge", "azurefd", "frontdoor"] },
      { name: "jsDelivr", heads: ["x-jsdelivr-cache"], hosts: ["jsdelivr"] }
    ];

    function analyze() {
      var text = $(root, '[data-in="headers"]').value;
      var h = parseHeaders(text);
      var out = $(root, '[data-out="header-report"]');
      if (!out) return;

      var keys = Object.keys(h);
      if (!keys.length) {
        out.innerHTML = '<div class="result-title">No headers detected</div><p class="currency-note">Paste raw response headers (one <code>Name: value</code> per line), for example from <code>curl -I https://example.com</code>.</p>';
        return;
      }

      var matched = [];
      signatures.forEach(function (sig) {
        var hit = sig.heads.some(function (hd) {
          var pair = hd.split(":");
          if (pair.length > 1) return h[pair[0]] && h[pair[0]].indexOf(pair[1]) !== -1;
          return h[hd] !== undefined;
        }) || keys.some(function (k) { return h[k] && sig.hosts.some(function (x) { return h[k].toLowerCase().indexOf(x) !== -1; }); });
        if (hit) matched.push(sig.name);
      });

      var cacheSignals = [];
      ["cf-cache-status", "x-cache", "x-cache-status", "cache-status", "age", "via", "cache-control", "etag", "vary"].forEach(function (k) {
        if (h[k] !== undefined) cacheSignals.push("<li><code>" + esc(k) + "</code>: " + esc(h[k]) + "</li>");
      });

      var rows = keys.map(function (k) { return "<tr><td><code>" + esc(k) + "</code></td><td>" + esc(h[k]) + "</td></tr>"; }).join("");

      out.innerHTML =
        '<div class="result-title">Analysis result</div>' +
        '<p><strong>Detected edge / CDN:</strong> ' + (matched.length ? esc(matched.join(", ")) : "No known vendor signature in these headers") + "</p>" +
        (cacheSignals.length ? "<h3>Cache &amp; proxy signals</h3><ul>" + cacheSignals.join("") + "</ul>" : "") +
        '<details style="margin-top:10px"><summary>All parsed headers (' + keys.length + ")</summary>" +
        '<table style="margin-top:8px">' + rows + "</table></details>" +
        '<p class="currency-note" style="margin-top:10px">Header signatures are indicative. Custom proxies, stacked layers and renamed headers can obscure the vendor. Cross-check DNS CNAME records for an authoritative answer.</p>';
    }

    var btn = $(root, '[data-action="analyze-headers"]');
    if (btn) btn.addEventListener("click", analyze);
    var ta = $(root, '[data-in="headers"]');
    if (ta) ta.addEventListener("input", analyze);
    analyze();
  }

  /* ============================================================
     4. Security header scanner
     ============================================================ */
  function initSecurityScore(root) {
    var checks = [
      { name: "Strict-Transport-Security (HSTS)", key: "strict-transport-security", weight: 20, tip: "Add <code>Strict-Transport-Security: max-age=31536000; includeSubDomains</code> once HTTPS is confirmed." },
      { name: "Content-Security-Policy", key: "content-security-policy", weight: 20, tip: "Define a CSP that restricts script, style and image sources; start in report-uri mode before enforcing." },
      { name: "X-Frame-Options", key: "x-frame-options", weight: 15, tip: "Set <code>X-Frame-Options: SAMEORIGIN</code> (or frame-ancestors in CSP) to prevent clickjacking." },
      { name: "X-Content-Type-Options", key: "x-content-type-options", weight: 15, tip: "Set <code>X-Content-Type-Options: nosniff</code> so browsers do not MIME-sniff responses." },
      { name: "Referrer-Policy", key: "referrer-policy", weight: 15, tip: "Send a <code>Referrer-Policy</code> such as <code>strict-origin-when-cross-origin</code> to limit URL leakage." },
      { name: "Permissions-Policy", key: "permissions-policy", weight: 15, tip: "Use <code>Permissions-Policy</code> to disable camera, microphone, geolocation and other unused browser features." }
    ];

    function scan() {
      var text = $(root, '[data-in="headers"]').value;
      var h = parseHeaders(text);
      var out = $(root, '[data-out="security-report"]');
      if (!out) return;

      if (!Object.keys(h).length) {
        out.innerHTML = '<div class="result-title">Paste headers to score</div><p class="currency-note">The scanner checks six common hardening headers against the response you provide.</p>';
        return;
      }

      var score = 0;
      var present = [], missing = [];
      checks.forEach(function (c) {
        if (h[c.key] !== undefined) { score += c.weight; present.push("<li><span class=\"yes\">✔</span> " + esc(c.name) + "</li>"); }
        else missing.push("<li><strong>" + esc(c.name) + "</strong> — missing.<br><span class=\"currency-note\">" + c.tip + "</span></li>");
      });

      var color = score >= 80 ? "var(--color-accent)" : score >= 50 ? "var(--color-warn)" : "#dc2626";
      out.innerHTML =
        '<div class="result-title">Security header score: <span style="color:' + color + '">' + score + " / 100</span></div>" +
        '<div class="score-bar"><span style="width:' + score + "%;background:" + color + '"></span></div>' +
        '<div class="card-grid" style="margin-top:14px">' +
        '<div class="affiliate-card"><span class="badge">Present</span><ul>' + (present.length ? present.join("") : "<li>None detected</li>") + "</ul></div>" +
        '<div class="affiliate-card"><span class="badge">To add</span><ul>' + (missing.length ? missing.join("") : "<li>All six are set</li>") + "</ul></div>" +
        "</div>" +
        '<p class="currency-note" style="margin-top:10px">This checks header presence only. It does not validate policy strength, certificate configuration or application-layer vulnerabilities.</p>';
    }

    var btn = $(root, '[data-action="score-headers"]');
    if (btn) btn.addEventListener("click", scan);
    var ta = $(root, '[data-in="headers"]');
    if (ta) ta.addEventListener("input", scan);
    scan();
  }

  /* ============================================================
     5. Cache-Control header generator
     ============================================================ */
  function initCacheControl(root) {
    var ttlUnits = { seconds: 1, minutes: 60, hours: 3600, days: 86400, months: 2592000 };
    var presets = {
      html: { ttl: 0, immutable: false, note: "HTML is usually revalidated or cached briefly so visitors see fresh pages." },
      image: { ttl: 30, unit: "days", immutable: true, note: "Images are long-lived; use a content hash in the filename to bust cache." },
      css: { ttl: 30, unit: "days", immutable: true, note: "CSS files are fingerprinted in modern builds and can be cached aggressively." },
      js: { ttl: 30, unit: "days", immutable: true, note: "JavaScript bundles are fingerprinted; long TTL with immutable works well." },
      font: { ttl: 30, unit: "days", immutable: true, note: "Fonts rarely change and are safe to cache for a long period." },
      video: { ttl: 7, unit: "days", immutable: false, note: "Video assets are large; cache by content hash and purge on replacement." },
      api: { ttl: 0, immutable: false, note: "API and personalized responses should not be shared-cached; revalidate per request." }
    };

    function build() {
      var type = $(root, '[data-in="resource"]').value;
      var preset = presets[type] || presets.image;
      var ttlVal = num($(root, '[data-in="ttl-value"]'), preset.ttl);
      var unit = $(root, '[data-in="ttl-unit"]').value || preset.unit || "days";
      var immutable = $(root, '[data-in="immutable"]').checked;
      var revalidate = $(root, '[data-in="revalidate"]').checked;
      var publicCtl = $(root, '[data-in="public"]').checked;

      var directives = [];
      if (publicCtl) directives.push("public");
      if (type === "api" || ttlVal === 0) {
        directives.push("no-cache");
        if (type === "api") directives.push("private");
      } else {
        var seconds = Math.round(ttlVal * (ttlUnits[unit] || 86400));
        directives.push("max-age=" + seconds);
        if (immutable) directives.push("immutable");
      }
      if (revalidate) directives.push("must-revalidate");

      var header = "Cache-Control: " + directives.join(", ");
      var out = $(root, '[data-out="cc-header"]');
      if (out) out.textContent = header;
      var note = $(root, '[data-out="cc-note"]');
      if (note) note.textContent = preset.note;
    }

    $all(root, "select, input").forEach(function (el) { el.addEventListener("input", build); el.addEventListener("change", build); });

    var copy = $(root, '[data-action="copy-cc"]');
    if (copy) copy.addEventListener("click", function () {
      var out = $(root, '[data-out="cc-header"]');
      if (!out) return;
      var text = out.textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy"; }, 1400); });
      } else {
        var ta = document.createElement("textarea");
        ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy"; }, 1400); } catch (e) {}
        document.body.removeChild(ta);
      }
    });

    build();
  }

  /* ============================================================
     6. Image size planner
     ============================================================ */
  function initImagePlanner(root) {
    var ratios = { jpeg: 0.82, png: 0.95, webp: 0.72, avif: 0.60 };

    function run() {
      var count = num($(root, '[data-in="image-count"]'), 0);
      var avgKb = num($(root, '[data-in="avg-kb"]'), 0);
      var curFmt = $(root, '[data-in="current-format"]').value;
      var tgtFmt = $(root, '[data-in="target-format"]').value;
      var out = $(root, '[data-out="image-report"]');
      if (!out) return;

      var curRatio = ratios[curFmt] || 0.82;
      var tgtRatio = ratios[tgtFmt] || 0.72;
      var currentTotal = count * avgKb;                       // KB
      var targetTotal = currentTotal * (tgtRatio / curRatio);  // KB
      var saved = Math.max(0, currentTotal - targetTotal);
      var pct = currentTotal > 0 ? (saved / currentTotal) * 100 : 0;

      function mb(kb) { return (kb / 1024).toFixed(2) + " MB"; }

      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + mb(currentTotal) + "</div><div class=\"label\">Current total</div></div>" +
        '<div class="result-stat"><div class="num">' + mb(targetTotal) + "</div><div class=\"label\">After format switch</div></div>" +
        '<div class="result-stat"><div class="num">' + mb(saved) + "</div><div class=\"label\">Payload saved</div></div>" +
        '<div class="result-stat"><div class="num">' + pct.toFixed(1) + "%</div><div class=\"label\">Weight reduction</div></div>" +
        "</div>" +
        '<p class="currency-note" style="margin-top:10px">Ratios are typical compression baselines; real results depend on image content, resolution, quality setting and metadata. Always serve responsive sizes with <code>srcset</code>.</p>';
    }

    $all(root, "input, select").forEach(function (i) { i.addEventListener("input", run); i.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     7. CDN selector quiz
     ============================================================ */
  function initSelectorQuiz(root) {
    var profiles = [
      {
        id: "free", title: "Free / entry edge",
        match: "Best fit when budget is the main constraint and traffic is modest.",
        vendors: ["General-purpose free tier", "Bundled edge security"],
        links: [["/compare/cloudflare-review.html", "Cloudflare review"], ["/compare/best-cdn-2026.html", "Best CDN 2026"]]
      },
      {
        id: "paid", title: "General-purpose paid CDN",
        match: "Fit for growing blogs, stores and sites that need predictable caching and support.",
        vendors: ["Usage-priced bandwidth", "Standard WAF and SSL"],
        links: [["/compare/pricing-comparison.html", "Pricing comparison"], ["/guides/choosing-cdn-checklist.html", "Selection checklist"]]
      },
      {
        id: "media", title: "Media-focused delivery",
        match: "Fit for image-heavy, video or download-heavy sites where bandwidth cost matters.",
        vendors: ["Image / video optimization", "Flat-rate bandwidth options"],
        links: [["/guides/image-cdn.html", "Image CDN guide"], ["/guides/video-cdn.html", "Video CDN guide"]]
      },
      {
        id: "enterprise", title: "Enterprise programmable edge",
        match: "Fit for high-traffic apps, APIs and teams that need edge logic, SLA and advanced security.",
        vendors: ["Programmable caching", "Advanced bot and WAF controls"],
        links: [["/compare/fastly-review.html", "Fastly review"], ["/guides/cdn-for-saas.html", "CDN for SaaS & APIs"]]
      }
    ];

    function decide() {
      var traffic = $(root, '[data-in="traffic"]').value;
      var priority = $(root, '[data-in="priority"]').value;
      var budget = $(root, '[data-in="budget"]').value;
      var out = $(root, '[data-out="quiz-result"]');
      if (!out) return;

      var profile;
      if (budget === "free" || traffic === "low") profile = profiles[0];
      else if (priority === "media" || priority === "performance" && traffic === "high") profile = profiles[2];
      else if (priority === "developer" || traffic === "high" || budget === "enterprise") profile = profiles[3];
      else profile = profiles[1];

      var links = profile.links.map(function (l) { return '<a href="' + l[0] + '">' + esc(l[1]) + "</a>"; }).join(" · ");
      out.innerHTML =
        '<div class="result-title">Recommended direction: ' + esc(profile.title) + "</div>" +
        "<p>" + esc(profile.match) + "</p>" +
        "<ul>" + profile.vendors.map(function (v) { return "<li>" + esc(v) + "</li>"; }).join("") + "</ul>" +
        '<p class="currency-note">A quiz is a starting filter, not a final decision. Compare plans against your real traffic, regions and support needs. ' + links + "</p>";
    }

    $all(root, "select").forEach(function (s) { s.addEventListener("change", decide); });
    decide();
  }

  /* ============================================================
     8. Text compression estimator
     ============================================================ */
  function initCompressionEstimator(root) {
    function repetitionRatio(text) {
      if (text.length < 32) return 0.2;
      var grams = {};
      for (var i = 0; i <= text.length - 4; i += 4) {
        var g = text.slice(i, i + 4);
        grams[g] = (grams[g] || 0) + 1;
      }
      var total = 0, repeated = 0;
      Object.keys(grams).forEach(function (k) { total += grams[k]; if (grams[k] > 1) repeated += grams[k]; });
      return total ? repeated / total : 0.2;
    }

    function run() {
      var text = $(root, '[data-in="text"]').value;
      var out = $(root, '[data-out="comp-report"]');
      if (!out) return;
      var rawBytes = new Blob([text]).size;
      if (rawBytes === 0) {
        out.innerHTML = '<div class="result-title">Paste text to estimate</div><p class="currency-note">Paste HTML, CSS, JavaScript or JSON to estimate how much gzip / Brotli could shrink it.</p>';
        return;
      }
      var rep = repetitionRatio(text.toLowerCase());
      var gzipRatio = 0.35 + rep * 0.35;          // more repetition -> better ratio
      var brotliRatio = gzipRatio * 0.88;
      var gzipBytes = rawBytes * gzipRatio;
      var brotliBytes = rawBytes * brotliRatio;
      function kb(b) { return (b / 1024).toFixed(2) + " KB"; }
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + kb(rawBytes) + "</div><div class=\"label\">Original</div></div>" +
        '<div class="result-stat"><div class="num">' + kb(gzipBytes) + "</div><div class=\"label\">Est. gzip</div></div>" +
        '<div class="result-stat"><div class="num">' + kb(brotliBytes) + "</div><div class=\"label\">Est. Brotli</div></div>" +
        '<div class="result-stat"><div class="num">' + ((1 - brotliBytes / rawBytes) * 100).toFixed(1) + "%</div><div class=\"label\">Est. Brotli saving</div></div>" +
        "</div>" +
        '<p class="currency-note">Heuristic estimate based on text repetition. Real compression depends on the encoder level, content type and already-compressed payloads. Images, video and fonts should not be re-compressed.</p>';
    }

    var btn = $(root, '[data-action="estimate-compression"]');
    if (btn) btn.addEventListener("click", run);
    var ta = $(root, '[data-in="text"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     9. Edge latency self-test (measures local RTT to this site)
     ============================================================ */
  function initLatencyBenchmark(root) {
    var btn = $(root, '[data-action="run-latency"]');
    var out = $(root, '[data-out="latency-report"]');
    if (!btn || !out) return;

    btn.addEventListener("click", function () {
      btn.disabled = true;
      btn.textContent = "Testing…";
      var samples = [];
      var rounds = 6;
      var i = 0;

      function next() {
        if (i >= rounds) {
          btn.disabled = false;
          btn.textContent = "Run latency test";
          var avg = samples.reduce(function (a, b) { return a + b; }, 0) / samples.length;
          var min = Math.min.apply(null, samples);
          var max = Math.max.apply(null, samples);
          out.innerHTML =
            '<div class="result-grid">' +
            '<div class="result-stat"><div class="num">' + avg.toFixed(0) + " ms</div><div class=\"label\">Average RTT</div></div>" +
            '<div class="result-stat"><div class="num">' + min.toFixed(0) + " ms</div><div class=\"label\">Fastest</div></div>" +
            '<div class="result-stat"><div class="num">' + max.toFixed(0) + " ms</div><div class=\"label\">Slowest</div></div>" +
            '<div class="result-stat"><div class="num">' + samples.length + "</div><div class=\"label\">Samples</div></div>" +
            "</div>" +
            '<p class="currency-note">This measures round-trip time from your browser to this site\'s static asset only. It is not a global CDN probe and does not test other providers or regions. Results vary by your network, Wi-Fi and device.</p>';
          return;
        }
        var start = performance.now();
        fetch("/assets/css/style.css?ts=" + Date.now() + "&n=" + i, { cache: "no-store" })
          .then(function () { samples.push(performance.now() - start); i++; next(); })
          .catch(function () {
            samples.push(performance.now() - start); i++; next();
          });
      }
      next();
    });
  }

  /* ============================================================
     10. TTL unit converter
     ============================================================ */
  function initTtlConverter(root) {
    var factors = { seconds: 1, minutes: 60, hours: 3600, days: 86400, weeks: 604800, months: 2592000 };
    function run() {
      var val = num($(root, '[data-in="ttl-value"]'), 0);
      var unit = $(root, '[data-in="ttl-unit"]').value;
      var out = $(root, '[data-out="ttl-report"]');
      if (!out) return;
      var secs = val * (factors[unit] || 86400);
      function fmtSec(s) {
        if (s < 60) return s + "s";
        if (s < 3600) return (s / 60).toFixed(1) + " min";
        if (s < 86400) return (s / 3600).toFixed(1) + " hours";
        if (s < 604800) return (s / 86400).toFixed(1) + " days";
        return (s / 2592000).toFixed(1) + " months";
      }
      var rows = [
        ["Seconds", Math.round(secs).toLocaleString()],
        ["Minutes", (secs / 60).toFixed(2)],
        ["Hours", (secs / 3600).toFixed(2)],
        ["Days", (secs / 86400).toFixed(2)],
        ["Weeks", (secs / 604800).toFixed(2)],
        ["Months (30-day)", (secs / 2592000).toFixed(2)]
      ].map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("");
      out.innerHTML =
        '<div class="result-title">Equivalent TTL: ' + esc(fmtSec(secs)) + "</div>" +
        "<table>" + rows + "</table>" +
        '<p class="currency-note" style="margin-top:10px">Use seconds in <code>max-age</code>. Months are treated as 30 days; pick a fixed unit for production rules.</p>';
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     11. Cache key builder
     ============================================================ */
  function initCacheKeyBuilder(root) {
    function build() {
      var parts = [];
      var example = [];
      function on(name) { return $(root, '[data-in="' + name + '"]').checked; }
      if (on("host")) { parts.push("{host}"); example.push("www.example.com"); }
      if (on("path")) { parts.push("{path}"); example.push("/images/hero.webp"); }
      if (on("query")) { parts.push("{query}"); example.push("?w=800"); }
      if (on("cookie")) { parts.push("{cookie:session}"); example.push("session=abc"); }
      if (on("header")) { parts.push("{header:Accept-Encoding}"); example.push("br"); }
      if (on("vary")) { parts.push("{vary:Accept-Language}"); example.push("en"); }
      var out = $(root, '[data-out="cache-key-report"]');
      if (!out) return;
      var key = parts.length ? parts.join(" + ") : "Select at least one component";
      var sample = example.length ? example.join(" | ") : "—";
      out.innerHTML =
        '<div class="result-title">Cache key</div><div class="code-out">' + esc(key) + "</div>" +
        '<div class="result-title">Example value</div><div class="code-out">' + esc(sample) + "</div>" +
        '<p class="currency-note">Include only components that change the response. Extra query strings, cookies or headers fragment the cache and lower your hit ratio. Read the <a href="/guides/cdn-cache-key-design.html">cache key design guide</a>.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("change", build); });
    build();
  }

  /* ============================================================
     12. Provider scorecard (weighted self-rating)
     ============================================================ */
  function initScorecard(root) {
    var dims = [
      { key: "performance", label: "Performance" },
      { key: "security", label: "Security" },
      { key: "price", label: "Value for price" },
      { key: "coverage", label: "Network coverage" },
      { key: "support", label: "Support & ease of use" }
    ];
    var weights = { performance: 0.3, security: 0.25, price: 0.2, coverage: 0.15, support: 0.1 };
    function run() {
      var total = 0;
      var rows = dims.map(function (d) {
        var v = num($(root, '[data-in="' + d.key + '"]'), 3);
        total += v * weights[d.key];
        return "<tr><td>" + esc(d.label) + "</td><td>" + v + " / 5</td><td>" + Math.round(weights[d.key] * 100) + "%</td></tr>";
      }).join("");
      var out = $(root, '[data-out="scorecard-report"]');
      if (!out) return;
      var pct = Math.round(total / 5 * 100);
      var verdict = pct >= 80 ? "Strong match — shortlist this provider." : pct >= 60 ? "Reasonable fit — verify the weak areas in a trial." : "Review alternatives before committing.";
      out.innerHTML =
        '<div class="result-title">Weighted score: ' + total.toFixed(2) + " / 5 (" + pct + "%)</div>" +
        '<div class="score-bar"><span style="width:' + pct + '%;background:var(--color-primary)"></span></div>' +
        "<table>" + rows + "</table>" +
        "<p><strong>" + esc(verdict) + "</strong></p>" +
        '<p class="currency-note">Your own scores are a discussion aid, not a benchmark. Validate against real traffic, regional tests and a trial period. See the <a href="/guides/choosing-cdn-checklist.html">selection checklist</a>.</p>';
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     13. Redirect chain / loop checker (pasted chain, local only)
     ============================================================ */
  function initRedirectChain(root) {
    function normalize(u) { return (u || "").trim().replace(/^https?:\/\//, "").replace(/\/$/, ""); }
    function run() {
      var text = $(root, '[data-in="chain"]').value;
      var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      var out = $(root, '[data-out="chain-report"]');
      if (!out) return;
      if (!lines.length) {
        out.innerHTML = '<div class="result-title">Paste a redirect chain</div><p class="currency-note">One URL per line, or a <code>301 -&gt; URL</code> line. The tool follows the sequence you provide locally; it does not contact the network.</p>';
        return;
      }
      var seen = [], loop = false, loopAt = -1;
      var nodes = lines.map(function (l, i) {
        var m = l.match(/(30[1278])\s*-?&gt;?\s*(.+)/);
        var url = m ? m[2].trim() : l;
        var status = m ? m[1] : "—";
        var key = normalize(url);
        if (seen.indexOf(key) !== -1) { loop = true; loopAt = seen.indexOf(key) + 1; }
        seen.push(key);
        return { i: i + 1, status: status, url: url };
      });
      var rows = nodes.map(function (n) {
        return "<tr><td>" + n.i + "</td><td>" + esc(n.status) + "</td><td>" + esc(n.url) + "</td></tr>";
      }).join("");
      var summary = loop
        ? '<p class="currency-note" style="color:#dc2626"><strong>Loop detected:</strong> step ' + (loopAt + 1) + " revisits a URL first seen at step " + loopAt + ". Consolidate rules so the chain converges.</p>"
        : '<p class="currency-note"><strong>No loop in this sequence.</strong> ' + nodes.length + " hop" + (nodes.length > 1 ? "s" : "") + ". Keep redirects to one or two hops for SEO and speed.</p>";
      out.innerHTML = '<div class="result-title">Chain trace</div><table>' + rows + "</table>" + summary;
    }
    var btn = $(root, '[data-action="check-chain"]');
    if (btn) btn.addEventListener("click", run);
    var ta = $(root, '[data-in="chain"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     14. SLA / allowed downtime calculator
     ============================================================ */
  function initSlaCalc(root) {
    function fmt(minutes) {
      if (minutes < 1) return (minutes * 60).toFixed(1) + " seconds";
      if (minutes < 60) return minutes.toFixed(1) + " minutes";
      return (minutes / 60).toFixed(2) + " hours";
    }
    function run() {
      var sla = parseFloat($(root, '[data-in="sla"]').value) || 99.9;
      var out = $(root, '[data-out="sla-report"]');
      if (!out) return;
      var yearMin = 525600, monthMin = 4380;
      var yearDown = yearMin * (1 - sla / 100);
      var monthDown = monthMin * (1 - sla / 100);
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + sla + "%</div><div class=\"label\">Target uptime</div></div>" +
        '<div class="result-stat"><div class="num">' + fmt(yearDown) + "</div><div class=\"label\">Allowed downtime / year</div></div>" +
        '<div class="result-stat"><div class="num">' + fmt(monthDown) + "</div><div class=\"label\">Allowed downtime / month</div></div>" +
        "</div>" +
        '<p class="currency-note">Theoretical allowance from the uptime percentage only. Real SLAs also define measurement windows, exclusions, maintenance credits and incident response; read the provider contract before relying on a number.</p>';
    }
    var sel = $(root, '[data-in="sla"]');
    if (sel) sel.addEventListener("change", run);
    run();
  }

  /* ============================================================
     15. Page weight analyzer
     ============================================================ */
  function initPageWeight(root) {
    var networks = { "slow-3g": 0.4, "4g": 4, "broadband": 20 }; // Mbps
    function run() {
      var fields = ["html", "css", "js", "images", "fonts", "other"];
      var total = 0, parts = [];
      fields.forEach(function (f) {
        var v = num($(root, '[data-in="' + f + '"]'), 0);
        total += v;
        parts.push({ f: f, kb: v });
      });
      var net = $(root, '[data-in="network"]').value;
      var mbps = networks[net] || 4;
      var kbPerSec = mbps * 1024 / 8;
      var loadSec = kbPerSec > 0 ? total / kbPerSec : 0;
      var rows = parts.map(function (p) {
        var pct = total > 0 ? (p.kb / total * 100).toFixed(1) : "0.0";
        return "<tr><td>" + esc(p.f) + "</td><td>" + p.kb.toFixed(0) + " KB</td><td>" + pct + "%</td></tr>";
      }).join("");
      var out = $(root, '[data-out="weight-report"]');
      if (!out) return;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + (total / 1024).toFixed(2) + " MB</div><div class=\"label\">Total page weight</div></div>" +
        '<div class="result-stat"><div class="num">' + loadSec.toFixed(1) + " s</div><div class=\"label\">Est. transfer time</div></div>" +
        '<div class="result-stat"><div class="num">' + mbps + " Mbps</div><div class=\"label\">Assumed network</div></div>" +
        "</div>" +
        "<table>" + rows + "</table>" +
        '<p class="currency-note">Transfer time ignores RTT, render-blocking, cache hits and compression. Cached repeat visits and edge delivery reduce real load; compare against field performance data. The <a href="/tools/image-size-planner.html">image planner</a> covers image-specific savings.</p>';
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     16. URL query / tracking parameter cleaner
     ============================================================ */
  function initUrlCleaner(root) {
    var TRACKING = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
      "fbclid", "gclid", "gad_source", "ref", "ref_src", "spm", "mc_cid", "mc_eid",
      "twclid", "msclkid", "li_fbclid", "yclid", "dclid", "ko_clickid", "ttclid",
      "wbraid", "gbraid", "igshid", "ss_channel", "vero_id", "_hsenc", "_hsmi"];
    function clean() {
      var raw = $(root, '[data-in="url"]').value.trim();
      var stripTracking = $(root, '[data-in="remove-tracking"]').checked;
      var out = $(root, '[data-out="clean-url"]');
      if (!out) return;
      if (!raw) { out.textContent = "Paste a URL to clean"; return; }
      var m = raw.match(/^([^?#]*)(\?([^#]*))?(#.*)?$/);
      if (!m) { out.textContent = raw; return; }
      var base = m[1], hash = m[4] || "";
      var qs = m[3] || "";
      var kept = [];
      qs.split("&").filter(Boolean).forEach(function (pair) {
        var eq = pair.indexOf("=");
        var key = eq === -1 ? pair : pair.slice(0, eq);
        if (stripTracking && TRACKING.indexOf(key.toLowerCase()) !== -1) return;
        kept.push(pair);
      });
      var cleaned = base + (kept.length ? "?" + kept.join("&") : "") + hash;
      out.textContent = cleaned;
    }
    var url = $(root, '[data-in="url"]');
    if (url) url.addEventListener("input", clean);
    var cb = $(root, '[data-in="remove-tracking"]');
    if (cb) cb.addEventListener("change", clean);
    var copy = $(root, '[data-action="copy-url"]');
    if (copy) copy.addEventListener("click", function () {
      var text = $(root, '[data-out="clean-url"]').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy"; }, 1400); });
      }
    });
    clean();
  }

  /* ============================================================
     17. Request waterfall estimator
     ============================================================ */
  function initWaterfall(root) {
    function run() {
      var reqs = num($(root, '[data-in="requests"]'), 0);
      var rtt = num($(root, '[data-in="rtt"]'), 100);
      var parallel = Math.max(1, Math.round(num($(root, '[data-in="parallel"]'), 6)));
      var rounds = Math.ceil(reqs / parallel);
      var serialMs = reqs * rtt;
      var parallelMs = rounds * rtt;
      var out = $(root, '[data-out="waterfall-report"]');
      if (!out) return;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + reqs + "</div><div class=\"label\">Requests</div></div>" +
        '<div class="result-stat"><div class="num">' + rounds + "</div><div class=\"label\">Parallel rounds</div></div>" +
        '<div class="result-stat"><div class="num">' + (serialMs / 1000).toFixed(2) + " s</div><div class=\"label\">Serial RTT time</div></div>" +
        '<div class="result-stat"><div class="num">' + (parallelMs / 1000).toFixed(2) + " s</div><div class=\"label\">Est. parallel RTT time</div></div>" +
        "</div>" +
        '<p class="currency-note">Estimate counts connection/round-trip rounds only; it excludes download time, render-blocking order, HTTP/2 multiplexing and cache hits. Reduce request count and raise effective parallelism where possible. See the <a href="/tools/performance-checklist.html">performance checklist</a>.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     18. Asset cache recommender
     ============================================================ */
  function initAssetCache(root) {
    var presets = {
      html: { ttl: "0–300s", control: "no-cache, must-revalidate", immutable: false, reason: "HTML should stay fresh or revalidate so crawlers and visitors see current content." },
      image: { ttl: "30 days", control: "public, max-age=2592000, immutable", immutable: true, reason: "Images are long-lived; use a content hash in the filename to bust cache when they change." },
      css: { ttl: "30 days", control: "public, max-age=2592000, immutable", immutable: true, reason: "Fingerprinted CSS bundles can be cached aggressively; the filename changes on release." },
      js: { ttl: "30 days", control: "public, max-age=2592000, immutable", immutable: true, reason: "Fingerprinted JavaScript bundles are safe to cache long-term with immutable." },
      font: { ttl: "30 days", control: "public, max-age=2592000, immutable", immutable: true, reason: "Fonts rarely change and are safe to cache for an extended period." },
      video: { ttl: "7 days", control: "public, max-age=604800", immutable: false, reason: "Large media cached by content hash; purge or version the URL on replacement." },
      download: { ttl: "7 days", control: "public, max-age=604800", immutable: false, reason: "Static downloads can be cached; version filenames when a file is updated." },
      json: { ttl: "5–60 min", control: "public, max-age=300, must-revalidate", immutable: false, reason: "Data JSON changes more often; use a short TTL and revalidate where freshness matters." },
      api: { ttl: "0", control: "no-cache, private", immutable: false, reason: "API and personalized responses should not be shared-cached; revalidate per request." }
    };
    function run() {
      var type = $(root, '[data-in="asset-type"]').value;
      var p = presets[type] || presets.image;
      var out = $(root, '[data-out="asset-report"]');
      if (!out) return;
      out.innerHTML =
        '<div class="result-title">Recommended caching</div>' +
        '<div class="code-out">Cache-Control: ' + esc(p.control) + "</div>" +
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + esc(p.ttl) + "</div><div class=\"label\">Suggested TTL</div></div>" +
        '<div class="result-stat"><div class="num">' + (p.immutable ? "Yes" : "No") + "</div><div class=\"label\">Immutable</div></div>" +
        "</div>" +
        "<p>" + esc(p.reason) + "</p>" +
        '<p class="currency-note">Combine with the <a href="/tools/cache-control-generator.html">Cache-Control generator</a> and the <a href="/guides/cdn-cache-strategy.html">cache strategy guide</a>.</p>';
    }
    var sel = $(root, '[data-in="asset-type"]');
    if (sel) sel.addEventListener("change", run);
    run();
  }

  /* ============================================================
     19. HTTP status code reference & cacheability lookup
     ============================================================ */
  function initStatusCode(root) {
    var CODES = {
      "200": { label: "OK", cache: "Cacheable", note: "Successful response. Static assets can be cached; dynamic responses follow their own caching rules." },
      "201": { label: "Created", cache: "Not shared-cached", note: "Resource created by a request; usually a POST result that should not be publicly cached." },
      "204": { label: "No Content", cache: "Not shared-cached", note: "Success with no body; common for DELETE or OPTIONS responses." },
      "301": { label: "Moved Permanently", cache: "Cacheable", note: "Permanent redirect; browsers and caches may reuse it. Passes signal to the destination." },
      "302": { label: "Found (temporary)", cache: "Conditional", note: "Temporary redirect; do not cache long-term unless explicitly allowed." },
      "304": { label: "Not Modified", cache: "Cache validation", note: "Revalidation hit: the browser/edge reuses its cached copy. No body is returned." },
      "307": { label: "Temporary Redirect", cache: "Conditional", note: "Temporary redirect that preserves the method; do not convert POST to GET." },
      "308": { label: "Permanent Redirect", cache: "Cacheable", note: "Permanent redirect that preserves the method and request body." },
      "400": { label: "Bad Request", cache: "Usually not cached", note: "Invalid request; cache only if you intentionally hold error responses." },
      "401": { label: "Unauthorized", cache: "Never shared-cached", note: "Authentication required; must stay private to the session." },
      "403": { label: "Forbidden", cache: "Usually not cached", note: "Authenticated but not allowed; keep out of the shared public cache." },
      "404": { label: "Not Found", cache: "Conditional", note: "Missing resource; short error caching can reduce origin load, but avoid stale 404s." },
      "410": { label: "Gone", cache: "Conditional", note: "Permanently removed; crawlers treat it as deleted content." },
      "429": { label: "Too Many Requests", cache: "Never shared-cached", note: "Rate limited; paired with Retry-After. Do not cache across users." },
      "500": { label: "Internal Server Error", cache: "Never cached", note: "Origin failure; a cached 500 would keep visitors stuck after recovery." },
      "502": { label: "Bad Gateway", cache: "Never cached", note: "Upstream/origin responded invalidly; do not hold in shared cache." },
      "503": { label: "Service Unavailable", cache: "Never cached", note: "Origin overloaded or down; usually sent with Retry-After during maintenance." },
      "504": { label: "Gateway Timeout", cache: "Never cached", note: "Upstream timed out; must not be cached across visitors." }
    };
    function run() {
      var code = ($(root, '[data-in="code"]').value || "").trim();
      var out = $(root, '[data-out="status-report"]');
      if (!out) return;
      var hit = CODES[code];
      if (!hit) {
        out.innerHTML = "<p>Enter a three-digit HTTP status code (for example 200, 301, 304, 404, 503) to see its meaning and cacheability.</p>";
        return;
      }
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + esc(code) + "</div><div class=\"label\">" + esc(hit.label) + "</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:1.1rem">' + esc(hit.cache) + "</div><div class=\"label\">Caching stance</div></div>" +
        "</div><p>" + esc(hit.note) + "</p>";
    }
    var inp = $(root, '[data-in="code"]');
    if (inp) inp.addEventListener("input", run);
    run();
  }

  /* ============================================================
     20. CORS response header generator
     ============================================================ */
  function initCorsGen(root) {
    function build() {
      var originMode = $(root, '[data-in="cors-origin"]').value;
      var originList = ($(root, '[data-in="cors-origin-list"]').value || "").trim();
      var methods = $all(root, '[data-in="cors-methods"]:checked').map(function (c) { return c.value; });
      var cred = $(root, '[data-in="cors-credentials"]').checked;
      var headers = [];
      if (originMode === "wildcard") headers.push("Access-Control-Allow-Origin: *");
      else if (originList) headers.push("Access-Control-Allow-Origin: " + originList.replace(/\s+/g, ""));
      if (methods.length) headers.push("Access-Control-Allow-Methods: " + methods.join(", "));
      if (cred) headers.push("Access-Control-Allow-Credentials: true");
      headers.push("Access-Control-Allow-Headers: Content-Type, Authorization");
      var out = $(root, '[data-out="cors-headers"]');
      if (!out) return;
      out.textContent = headers.join("\n");
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", build); el.addEventListener("change", build); });
    var copy = $(root, '[data-action="copy-cors"]');
    if (copy) copy.addEventListener("click", function () {
      var text = $(root, '[data-out="cors-headers"]').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy"; }, 1400); });
      }
    });
    build();
  }

  /* ============================================================
     21. Cache-busting filename / query-string generator
     ============================================================ */
  function initCacheBust(root) {
    function run() {
      var file = ($(root, '[data-in="file"]').value || "").trim();
      var token = ($(root, '[data-in="hash"]').value || "").trim();
      var mode = $(root, '[data-in="mode"]').value;
      var out = $(root, '[data-out="bust-report"]');
      if (!out) return;
      if (!file) { out.textContent = "Enter a filename (for example app.js or hero.jpg) and a version/hash to bust the cache."; return; }
      var parts = file.split("/");
      var base = parts.pop();
      var dir = parts.length ? parts.join("/") + "/" : "";
      var dot = base.lastIndexOf(".");
      var name = dot === -1 ? base : base.slice(0, dot);
      var ext = dot === -1 ? "" : base.slice(dot);
      var tag = token || "v1";
      var result;
      if (mode === "query") result = "/" + dir + name + ext + "?v=" + tag;
      else result = "/" + dir + name + "." + tag + ext;
      out.innerHTML =
        '<div class="result-title">Cache-busted URL</div>' +
        '<div class="code-out">' + esc(result) + "</div>" +
        '<p class="currency-note">Filename hashing changes the asset URL on every release; a query version works without renaming files but relies on the origin/edge honoring the query in the cache key. Read the <a href="/guides/cdn-cache-key-design.html">cache key design guide</a>.</p>';
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     22. TTL expiry timestamp calculator
     ============================================================ */
  function initTtlExpiry(root) {
    var UNIT = { second: 1, minute: 60, hour: 3600, day: 86400 };
    function fmtDur(sec) {
      if (sec < 60) return sec.toFixed(0) + " seconds";
      if (sec < 3600) return (sec / 60).toFixed(1) + " minutes";
      if (sec < 86400) return (sec / 3600).toFixed(1) + " hours";
      return (sec / 86400).toFixed(1) + " days";
    }
    function run() {
      var ttl = num($(root, '[data-in="ttl"]'), 0);
      var unit = $(root, '[data-in="ttl-unit"]').value;
      var seconds = ttl * (UNIT[unit] || 1);
      var out = $(root, '[data-out="expiry-report"]');
      if (!out) return;
      var now = new Date();
      var expiry = new Date(now.getTime() + seconds * 1000);
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmtDur(seconds) + "</div><div class=\"label\">TTL length</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:1rem">' + expiry.toUTCString() + "</div><div class=\"label\">Expires (UTC)</div></div>" +
        "</div>" +
        '<p class="currency-note">Computed from your browser clock right now. After expiry the edge revalidates or refetches the asset; combine with <code>must-revalidate</code> where freshness matters. Convert units in the <a href="/tools/ttl-converter.html">TTL converter</a>.</p>';
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     23. Image format size comparator (JPEG baseline vs target)
     ============================================================ */
  function initImgFormat(root) {
    var RATIO = {
      photo: { webp: 0.72, avif: 0.62, png: 1.3 },
      screenshot: { webp: 0.80, avif: 0.75, png: 0.90 },
      icon: { webp: 0.70, avif: 0.65, png: 0.85 }
    };
    function run() {
      var jpeg = num($(root, '[data-in="jpeg-kb"]'), 0);
      var content = $(root, '[data-in="content"]').value;
      var target = $(root, '[data-in="target"]').value;
      var out = $(root, '[data-out="img-report"]');
      if (!out) return;
      var ratio = (RATIO[content] || RATIO.photo)[target] || 1;
      var targetKb = jpeg * ratio;
      var saved = jpeg > 0 ? Math.max(0, (1 - ratio) * 100) : 0;
      var label = target === "png" ? "PNG" : target.toUpperCase();
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + jpeg.toFixed(0) + " KB</div><div class=\"label\">JPEG baseline</div></div>" +
        '<div class="result-stat"><div class="num">' + targetKb.toFixed(1) + " KB</div><div class=\"label\">Estimated " + esc(label) + "</div></div>" +
        '<div class="result-stat"><div class="num">' + saved.toFixed(0) + "%</div><div class=\"label\">Estimated saving</div></div>" +
        "</div>" +
        '<p class="currency-note">Heuristic ratio for this content type; real results depend on resolution, color, compression quality and encoder. Serve the right format with content negotiation, and review your set in the <a href="/tools/image-size-planner.html">image planner</a>.</p>';
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     24. Query string parser
     ============================================================ */
  function initQueryParse(root) {
    function run() {
      var raw = ($(root, '[data-in="url"]').value || "").trim();
      var out = $(root, '[data-out="query-report"]');
      if (!out) return;
      if (!raw) { out.textContent = "Paste a URL to parse its query parameters."; return; }
      var m = raw.match(/^([^?#]*)(\?([^#]*))?(#.*)?$/);
      if (!m) { out.textContent = "Could not parse that URL."; return; }
      var qs = m[3] || "";
      var pairs = qs.split("&").filter(Boolean).map(function (pair) {
        var eq = pair.indexOf("=");
        var k = eq === -1 ? pair : pair.slice(0, eq);
        var v = eq === -1 ? "" : pair.slice(eq + 1);
        return { k: decodeURIComponent(k.replace(/\+/g, " ")), v: decodeURIComponent(v.replace(/\+/g, " ")) };
      });
      var rows = pairs.map(function (p) {
        return "<tr><td><code>" + esc(p.k) + "</code></td><td>" + esc(p.v) + "</td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + pairs.length + "</div><div class=\"label\">Query parameters</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:1rem">' + esc(m[1] || "/") + "</div><div class=\"label\">Path</div></div>" +
        "</div>" +
        (rows ? "<table>" + rows + "</table>" : "<p>No query parameters found.</p>") +
        '<p class="currency-note">Parameters that do not change the response (tracking tags) can usually be removed from the cache key. See the <a href="/tools/url-query-cleaner.html">URL cleaner</a> and <a href="/guides/cdn-cache-key-design.html">cache key design</a>.</p>';
    }
    var inp = $(root, '[data-in="url"]');
    if (inp) inp.addEventListener("input", run);
    run();
  }

  /* ============================================================
     25. Aspect ratio calculator
     ============================================================ */
  function initAspectRatio(root) {
    function gcd(a, b) { return b === 0 ? a : gcd(b, a % b); }
    function run() {
      var w = num($(root, '[data-in="w"]'), 0);
      var h = num($(root, '[data-in="h"]'), 0);
      var tw = num($(root, '[data-in="target-w"]'), 0);
      var out = $(root, '[data-out="ratio-report"]');
      if (!out) return;
      if (w <= 0 || h <= 0) { out.textContent = "Enter a positive width and height."; return; }
      var g = gcd(Math.round(w), Math.round(h));
      var rw = Math.round(w / g), rh = Math.round(h / g);
      var ratio = (w / h).toFixed(3);
      var scaled = tw > 0 ? Math.round((tw * h) / w) : 0;
      var common = Math.abs(w / h - 16 / 9) < 0.02 ? "16:9" : Math.abs(w / h - 4 / 3) < 0.02 ? "4:3" : Math.abs(w / h - 1) < 0.02 ? "1:1" : "custom";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + rw + ":" + rh + "</div><div class=\"label\">Reduced ratio</div></div>" +
        '<div class="result-stat"><div class="num">' + ratio + "</div><div class=\"label\">Width / height</div></div>" +
        '<div class="result-stat"><div class="num">' + common + "</div><div class=\"label\">Common format</div></div>" +
        "</div>" +
        (scaled > 0 ? '<p>At a target width of ' + tw + 'px, the proportional height is <strong>' + scaled + 'px</strong>.</p>' : "") +
        '<p class="currency-note">Use this to keep images and video embeds proportional so they do not distort or leave layout gaps. Pair with the <a href="/tools/image-size-planner.html">image planner</a>.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     26. Bandwidth unit converter
     ============================================================ */
  function initBwConvert(root) {
    function run() {
      var v = num($(root, '[data-in="bw-value"]'), 0);
      var unit = $(root, '[data-in="bw-unit"]').value;
      var out = $(root, '[data-out="bw-report"]');
      if (!out) return;
      var mbps = unit === "kbps" ? v / 1000 : unit === "mbs" ? v * 8 : v;
      var kbps = mbps * 1000;
      var mbs = mbps / 8;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + mbps.toFixed(2) + " Mbps</div><div class=\"label\">Megabits / sec</div></div>" +
        '<div class="result-stat"><div class="num">' + kbps.toFixed(0) + " Kbps</div><div class=\"label\">Kilobits / sec</div></div>" +
        '<div class="result-stat"><div class="num">' + mbs.toFixed(2) + " MB/s</div><div class=\"label\">Megabytes / sec</div></div>" +
        "</div>" +
        '<p class="currency-note">Bits (b) and bytes (B) differ by 8; CDN billing usually charges transferred gigabytes, while speed tests report megabits. Estimate monthly volume with the <a href="/tools/cdn-cost-calculator.html">cost calculator</a>.</p>';
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     27. Redirect code picker
     ============================================================ */
  function initRedirectPick(root) {
    var SCEN = {
      "permanent": { code: "301", label: "Moved Permanently", note: "Use when a page or resource has moved forever. Caches and browsers may reuse it; it passes link signal to the destination.", cache: "Cacheable" },
      "temporary": { code: "302", label: "Found", note: "Use for a short-lived or conditional redirect that should not be remembered long-term.", cache: "Conditional" },
      "preserve-method": { code: "307", label: "Temporary Redirect", note: "Temporary redirect that keeps the original method and body; do not turn a POST into a GET.", cache: "Conditional" },
      "permanent-method": { code: "308", label: "Permanent Redirect", note: "Permanent redirect that preserves the method and request body.", cache: "Cacheable" },
      "gone": { code: "410", label: "Gone", note: "The resource was permanently removed; crawlers treat it as deleted rather than redirecting onward.", cache: "Not a redirect" },
      "revalidate": { code: "304", label: "Not Modified", note: "Revalidation hit: the browser or edge reuses its cached copy; no redirect and no body.", cache: "Cache validation" }
    };
    function run() {
      var key = $(root, '[data-in="scenario"]').value;
      var s = SCEN[key];
      var out = $(root, '[data-out="redirect-report"]');
      if (!out || !s) return;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + s.code + "</div><div class=\"label\">" + esc(s.label) + "</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:1.1rem">' + esc(s.cache) + "</div><div class=\"label\">Caching stance</div></div>" +
        "</div><p>" + esc(s.note) + "</p>" +
        '<p class="currency-note">Avoid long redirect chains; verify the final hop with the <a href="/tools/redirect-chain-checker.html">redirect chain checker</a>.</p>';
    }
    var sel = $(root, '[data-in="scenario"]');
    if (sel) sel.addEventListener("change", run);
    run();
  }

  /* ============================================================
     28. Region latency estimator (heuristic)
     ============================================================ */
  function initRegionLatency(root) {
    var REG = {
      "north-america": { label: "North America", rtt: "20–60 ms", note: "Broad PoP coverage across US and Canada; major metros connect to nearby edge points." },
      "europe": { label: "Europe", rtt: "15–50 ms", note: "Dense regional PoPs; latency stays low across most Western and Northern European cities." },
      "asia-pacific": { label: "Asia-Pacific", rtt: "30–120 ms", note: "Large region with uneven PoP density; east Asia, Southeast Asia and Oceania vary widely." },
      "middle-east-africa": { label: "Middle East & Africa", rtt: "60–160 ms", note: "Coverage can be thinner; some visitors reach a nearby PoP while others route to a neighboring region." },
      "latin-america": { label: "Latin America", rtt: "50–130 ms", note: "PoPs concentrated in major economies; rural or remote areas see higher round-trip times." }
    };
    function run() {
      var key = $(root, '[data-in="region"]').value;
      var r = REG[key];
      var out = $(root, '[data-out="region-report"]');
      if (!out || !r) return;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num" style="font-size:1.15rem">' + esc(r.rtt) + "</div><div class=\"label\">Typical RTT range</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:1rem">' + esc(r.label) + "</div><div class=\"label\">Region</div></div>" +
        "</div><p>" + esc(r.note) + "</p>" +
        '<p class="currency-note">Ranges are heuristic planning figures, not live measurements. Real RTT depends on ISP routing, PoP location and the provider network. Measure your own visitors with RUM and the <a href="/tools/edge-latency-benchmark.html">latency self-test</a>.</p>';
    }
    var sel = $(root, '[data-in="region"]');
    if (sel) sel.addEventListener("change", run);
    run();
  }

  /* ============================================================
     29. Bulk redirect map builder
     ============================================================ */
  function initRedirectMap(root) {
    function parse() {
      var raw = ($(root, '[data-in="map"]').value || "").trim();
      var out = $(root, '[data-out="map-report"]');
      if (!out) return;
      if (!raw) { out.textContent = "Enter one redirect per line: old path, then arrow or pipe, then new path."; return []; }
      var rows = [], bad = 0;
      raw.split(/\n/).forEach(function (line) {
        line = line.trim();
        if (!line) return;
        var parts = line.split(/\s*(?:->|=>|\|)\s*/);
        if (parts.length >= 2 && parts[0] && parts[1]) {
          rows.push([parts[0].trim(), parts[1].trim()]);
        } else { bad++; }
      });
      var table = rows.map(function (r, i) {
        return "<tr><td>" + (i + 1) + "</td><td><code>" + esc(r[0]) + "</code></td><td><code>" + esc(r[1]) + "</code></td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + rows.length + "</div><div class=\"label\">Valid redirects</div></div>" +
        (bad ? '<div class="result-stat"><div class="num">' + bad + "</div><div class=\"label\">Skipped lines</div></div>" : "") +
        "</div>" +
        (table ? "<table>" + table + "</table>" : "<p>No valid pairs parsed yet.</p>") +
        '<p class="currency-note">Use 301 for permanent moves, 307/308 where the method must be preserved. Keep chains short and verify the final hop with the <a href="/tools/redirect-chain-checker.html">chain checker</a>.</p>';
      return rows;
    }
    var ta = $(root, '[data-in="map"]');
    if (ta) ta.addEventListener("input", parse);
    var copy = $(root, '[data-action="copy-map"]');
    if (copy) copy.addEventListener("click", function () {
      var rows = parse();
      var text = rows.map(function (r) { return r[0] + " -> " + r[1]; }).join("\n");
      if (navigator.clipboard && navigator.clipboard.writeText && text) {
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy map"; }, 1400); });
      }
    });
    parse();
  }

  /* ============================================================
     30. Bulk purge path generator
     ============================================================ */
  function initPurgeGen(root) {
    function run() {
      var base = ($(root, '[data-in="base"]').value || "").trim().replace(/\/$/, "");
      var paths = ($(root, '[data-in="paths"]').value || "").split(/\n/).map(function (p) { return p.trim(); }).filter(Boolean);
      var mode = $(root, '[data-in="purge-mode"]').value;
      var out = $(root, '[data-out="purge-report"]');
      if (!out) return;
      if (!paths.length) { out.textContent = "Enter one path per line to build purge entries."; return; }
      var entries = paths.map(function (p) {
        var clean = p.replace(/^\//, "");
        if (mode === "prefix") return base + "/" + clean + "*";
        return base + "/" + clean;
      });
      out.innerHTML =
        '<div class="result-title">Purge list (' + entries.length + ")</div>" +
        '<div class="code-out">' + esc(entries.join("\n")) + "</div>" +
        '<p class="currency-note">Prefix purges invalidate everything under a path; individual entries target one file. Check whether your provider accepts wildcards, tags or URL-list purges. Review the <a href="/guides/cdn-purge-rollback.html">purge & rollback guide</a>.</p>';
    }
    $all(root, "input, textarea, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     31. Response header normalizer
     ============================================================ */
  function initHeaderNormalize(root) {
    function run() {
      var raw = ($(root, '[data-in="headers"]').value || "").trim();
      var out = $(root, '[data-out="normalize-report"]');
      if (!out) return;
      if (!raw) { out.textContent = "Paste raw response headers (one Key: Value per line)."; return; }
      var seen = {}, rows = [], dup = 0;
      raw.split(/\n/).forEach(function (line) {
        line = line.trim();
        if (!line || line[0] === "<" || line.indexOf("HTTP/") === 0) return;
        var idx = line.indexOf(":");
        if (idx === -1) return;
        var key = line.slice(0, idx).trim();
        var val = line.slice(idx + 1).trim();
        var k = key.toLowerCase();
        if (seen[k]) { dup++; return; }
        seen[k] = true;
        rows.push([key, val]);
      });
      var table = rows.map(function (r) {
        return "<tr><td><code>" + esc(r[0]) + "</code></td><td>" + esc(r[1]) + "</td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + rows.length + "</div><div class=\"label\">Unique headers</div></div>" +
        (dup ? '<div class="result-stat"><div class="num">' + dup + "</div><div class=\"label\">Duplicates dropped</div></div>" : "") +
        "</div>" +
        (table ? "<table>" + table + "</table>" : "<p>No headers parsed.</p>");
    }
    var ta = $(root, '[data-in="headers"]');
    if (ta) ta.addEventListener("input", run);
    var copy = $(root, '[data-action="copy-headers"]');
    if (copy) copy.addEventListener("click", function () {
      var raw = ($(root, '[data-in="headers"]').value || "");
      var seen = {}, lines = [];
      raw.split(/\n/).forEach(function (line) {
        var idx = line.indexOf(":");
        if (idx === -1) return;
        var k = line.slice(0, idx).trim().toLowerCase();
        if (!seen[k]) { seen[k] = true; lines.push(line.trim()); }
      });
      if (navigator.clipboard && navigator.clipboard.writeText && lines.length) {
        navigator.clipboard.writeText(lines.join("\n")).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy headers"; }, 1400); });
      }
    });
    run();
  }

  /* ============================================================
     32. Bandwidth usage estimator
     ============================================================ */
  function initBwEstimate(root) {
    function run() {
      var visitors = num($(root, '[data-in="visitors"]'), 0);
      var kb = num($(root, '[data-in="kb"]'), 0);
      var req = num($(root, '[data-in="req"]'), 1);
      var hit = num($(root, '[data-in="hit"]'), 0) / 100;
      var out = $(root, '[data-out="bw-report"]');
      if (!out) return;
      var requests = visitors * req;
      var deliveredKb = requests * kb;
      var deliveredGb = deliveredKb / 1024 / 1024;
      var missGb = deliveredGb * (1 - hit);
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + requests.toFixed(0) + "</div><div class=\"label\">Requests / month</div></div>" +
        '<div class="result-stat"><div class="num">' + deliveredGb.toFixed(2) + " GB</div><div class=\"label\">Delivered / month</div></div>" +
        '<div class="result-stat"><div class="num">' + missGb.toFixed(2) + " GB</div><div class=\"label\">Back-to-origin misses</div></div>" +
        "</div>" +
        '<p class="currency-note">Estimate assumes a fixed average page weight and request count per visit; real values vary by cache hit ratio, compression and repeat visits. Refine with the <a href="/tools/page-weight-analyzer.html">page weight analyzer</a> and <a href="/tools/cdn-cost-calculator.html">cost calculator</a>.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     33. Edge coverage scorer
     ============================================================ */
  function initCoverageScore(root) {
    function run() {
      var checks = $all(root, '[data-in="coverage"]:checked');
      var out = $(root, '[data-out="coverage-report"]');
      if (!out) return;
      var total = $all(root, '[data-in="coverage"]').length;
      var got = checks.length;
      var pct = total > 0 ? Math.round(got / total * 100) : 0;
      var verdict = pct >= 80 ? "Strong coverage fit" : pct >= 50 ? "Partial coverage — check gaps" : "Thin coverage — verify PoPs in your regions";
      var names = checks.map(function (c) { return c.value; });
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + pct + "%</div><div class=\"label\">Coverage score</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:1.05rem">' + esc(verdict) + "</div><div class=\"label\">Verdict</div></div>" +
        "</div>" +
        (names.length ? "<p>Checked: " + names.map(esc).join(", ") + ".</p>" : "<p>Select the coverage factors that apply to your audience.</p>") +
        '<p class="currency-note">A self-audit checklist, not a network probe. Confirm PoP locations and real RTT for your top regions on the provider page and with RUM. See the <a href="/guides/cdn-geo-routing-localization.html">geo routing guide</a>.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     34. TTL plan checker
     ============================================================ */
  function initTtlPlan(root) {
    var typeMap = {
      "html":        { ttl: 300,    directive: "public, max-age=300, must-revalidate", note: "Short TTL plus revalidation; keep HTML fresh for crawlers and repeat readers." },
      "css-js":      { ttl: 2592000, directive: "public, max-age=2592000, immutable", note: "Use immutable only with hashed / fingerprinted filenames." },
      "image":       { ttl: 86400,  directive: "public, max-age=86400", note: "Key image variants by width, format and quality." },
      "media":       { ttl: 3600,   directive: "public, max-age=3600", note: "Cache completed segments longer; keep live playlists short-lived or revalidated." },
      "api":         { ttl: 60,    directive: "public, max-age=60, must-revalidate", note: "Short TTL or 304 revalidation; never share authenticated responses." },
      "document":    { ttl: 2592000, directive: "public, max-age=2592000", note: "Version or hash release files; purge or re-upload when a file changes." },
      "personalized":{ ttl: 0,      directive: "private, no-store", note: "Bypass the shared cache; serve personalized or session responses from origin or private cache." }
    };
    var freqMap = { rare: 3, weekly: 1.5, daily: 1, hourly: 0.25, realtime: 0.1 };

    function plan() {
      var type = $(root, '[data-in="asset-type"]').value;
      var freq = $(root, '[data-in="frequency"]').value;
      var out = $(root, '[data-out="plan-report"]');
      if (!out) return null;
      var base = typeMap[type] || typeMap.html;
      var personalized = type === "personalized";
      var ttl = personalized ? 0 : Math.max(0, Math.round(base.ttl * (freqMap[freq] || 1)));
      var label = personalized ? "Bypass shared cache" : ttl >= 86400 ? ttl / 86400 + " days" : ttl >= 3600 ? ttl / 3600 + " hours" : ttl + " seconds";
      var directive = personalized ? "private, no-store" : base.directive;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num" style="font-size:1.1rem">' + esc(label) + "</div><div class=\"label\">Starting TTL</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:0.95rem;max-width:260px">' + esc(directive) + "</div><div class=\"label\">Cache-Control</div></div>" +
        "</div><p>" + esc(base.note) + "</p>" +
        '<p class="currency-note">Planning default, not a vendor rule. Tune TTLs against your own publishing cadence and verify freshness after launch.</p>';
      return { ttl: ttl, directive: directive };
    }
    $all(root, "select").forEach(function (el) { el.addEventListener("change", plan); });
    var copy = $(root, '[data-action="copy-plan"]');
    if (copy) copy.addEventListener("click", function () {
      var p = plan();
      if (p && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText("Cache-Control: " + p.directive).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy directive"; }, 1400); });
      }
    });
    plan();
  }

  /* ============================================================
     35. Cache key collision checker
     ============================================================ */
  function initKeyCollision(root) {
    function run() {
      var raw = ($(root, '[data-in="paths"]').value || "").trim();
      var out = $(root, '[data-out="collision-report"]');
      if (!out) return;
      if (!raw) { out.textContent = "Paste one path per line to check for shared-base collisions."; return; }
      var groups = {};
      raw.split(/\n/).map(function (p) { return p.trim(); }).filter(Boolean).forEach(function (p) {
        var q = p.indexOf("?");
        var base = q === -1 ? p : p.slice(0, q);
        var qs = q === -1 ? "" : p.slice(q + 1);
        var norm = base.replace(/\/+$/, "") || "/";
        (groups[norm] = groups[norm] || []).push({ raw: p, qs: qs });
      });
      var collisions = Object.keys(groups).filter(function (k) { return groups[k].length > 1; });
      var total = Object.keys(groups).reduce(function (n, k) { return n + groups[k].length; }, 0);
      var html = '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + total + "</div><div class=\"label\">Paths parsed</div></div>" +
        '<div class="result-stat"><div class="num">' + collisions.length + "</div><div class=\"label\">Shared-base groups</div></div></div>";
      if (!collisions.length) {
        html += "<p>No paths share a normalized base path.</p>";
      } else {
        collisions.forEach(function (k) {
          var rows = groups[k].map(function (g) { return "<tr><td><code>" + esc(g.raw) + "</code></td><td>" + (g.qs ? "differs by query" : "no query") + "</td></tr>"; }).join("");
          html += '<div class="result-title">' + esc(k) + "</div><table>" + rows + "</table>";
        });
        html += '<p class="currency-note">If the query parameters change the response (filters, locale, device), keep them in the cache key. Click-ID and tracking tags can be stripped. Cookie- or role-dependent responses should be private.</p>';
      }
      out.innerHTML = html;
    }
    var ta = $(root, '[data-in="paths"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     36. Image density planner (batch)
     ============================================================ */
  function initImgDensity(root) {
    function run() {
      var count = num($(root, '[data-in="count"]'), 0);
      var kb = num($(root, '[data-in="kb"]'), 0);
      var fmt = $(root, '[data-in="format"]').value;
      var out = $(root, '[data-out="density-report"]');
      if (!out) return;
      var ratio = fmt === "avif" ? 0.62 : 0.72;
      var totalKb = count * kb;
      var afterKb = totalKb * ratio;
      var savedKb = totalKb - afterKb;
      var gb = function (k) { return (k / 1024 / 1024).toFixed(2); };
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + gb(totalKb) + " GB</div><div class=\"label\">Current JPEG total</div></div>" +
        '<div class="result-stat"><div class="num">' + gb(afterKb) + " GB</div><div class=\"label\">After " + esc(fmt.toUpperCase()) + "</div></div>" +
        '<div class="result-stat"><div class="num">' + gb(savedKb) + " GB</div><div class=\"label\">Approx. saved</div></div>" +
        "</div>" +
        '<p class="currency-note">Heuristic compression ratio (' + (fmt === "avif" ? "AVIF ~62%" : "WebP ~72%") + " of JPEG). Real savings depend on image content, detail, transparency and chosen quality; encode samples before migrating the catalog.</p>";
    }
    $all(root, "input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     37. Geo routing rule builder
     ============================================================ */
  function initGeoRule(root) {
    function parse() {
      var raw = ($(root, '[data-in="rules"]').value || "").trim();
      var out = $(root, '[data-out="geo-report"]');
      if (!out) return [];
      if (!raw) { out.textContent = "Enter one rule per line: region | path | destination."; return []; }
      var rows = [], bad = 0;
      raw.split(/\n/).forEach(function (line) {
        line = line.trim();
        if (!line) return;
        var parts = line.split(/\s*\|\s*/);
        if (parts.length >= 3 && parts[0] && parts[1] && parts[2]) {
          rows.push([parts[0].trim(), parts[1].trim(), parts[2].trim()]);
        } else { bad++; }
      });
      var rules = rows.map(function (r) { return "If region = " + r[0] + " and path starts with " + r[1] + " → " + r[2]; });
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + rows.length + "</div><div class=\"label\">Valid rules</div></div>" +
        (bad ? '<div class="result-stat"><div class="num">' + bad + "</div><div class=\"label\">Skipped lines</div></div>" : "") +
        "</div>" +
        (rules.length ? '<div class="code-out">' + esc(rules.join("\n")) + "</div>" : "<p>No valid triples parsed yet.</p>") +
        '<p class="currency-note">Readable planning format; translate region codes and wildcard syntax to your provider\'s routing or edge-function rule model. Keep rules ordered specific-to-broad and avoid redirect loops.</p>';
      return rules;
    }
    var ta = $(root, '[data-in="rules"]');
    if (ta) ta.addEventListener("input", parse);
    var copy = $(root, '[data-action="copy-geo"]');
    if (copy) copy.addEventListener("click", function () {
      var rules = parse();
      if (rules.length && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(rules.join("\n")).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy rules"; }, 1400); });
      }
    });
    parse();
  }

  /* ============================================================
     38. Cache stampede estimator
     ============================================================ */
  function initStampede(root) {
    function run() {
      var conc = num($(root, '[data-in="concurrency"]'), 0);
      var miss = num($(root, '[data-in="miss"]'), 0) / 100;
      var ms = num($(root, '[data-in="origin-ms"]'), 0);
      var out = $(root, '[data-out="stampede-report"]');
      if (!out) return;
      var misses = Math.round(conc * miss);
      var risk = misses === 0 ? "No projected misses" : ms >= 500 && misses >= 100 ? "High stampede risk" : ms >= 200 || misses >= 50 ? "Moderate origin pressure" : "Limited pressure";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + misses + "</div><div class=\"label\">Concurrent misses</div></div>" +
        '<div class="result-stat"><div class="num">' + ms + " ms</div><div class=\"label\">Origin latency</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:1.05rem">' + esc(risk) + "</div><div class=\"label\">Risk read</div></div>" +
        "</div>" +
        '<p class="currency-note">Local planning model, not a backend capacity measurement. Reduce risk by warming critical paths before expiry, staggering TTLs, and adding an origin shield to consolidate repeated misses.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     39. Cookie-free static asset audit
     ============================================================ */
  function initCookieAudit(root) {
    var STATIC = /\.(css|js|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|mp4|webm)(\?|#|$)/i;
    function run() {
      var raw = ($(root, '[data-in="lines"]').value || "").trim();
      var out = $(root, '[data-out="cookie-report"]');
      if (!out) return;
      if (!raw) { out.textContent = "Paste request paths and Cookie header lines to audit."; return; }
      var lines = raw.split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      var lastStatic = null, flagged = [], plain = [], cookies = 0;
      lines.forEach(function (line) {
        if (/^cookie\s*:/i.test(line)) {
          cookies++;
          if (lastStatic) flagged.push(lastStatic);
          lastStatic = null;
        } else if (STATIC.test(line)) {
          plain.push(line);
          lastStatic = line;
        }
      });
      var rows = flagged.map(function (p) { return "<tr><td><code>" + esc(p) + "</code></td><td>carries a cookie — review</td></tr>"; }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + plain.length + "</div><div class=\"label\">Static paths</div></div>" +
        '<div class="result-stat"><div class="num">' + flagged.length + "</div><div class=\"label\">Cookie-bearing</div></div>" +
        "</div>" +
        (rows ? "<table>" + rows + "</table>" : "<p>No static path was paired with a Cookie header.</p>") +
        '<p class="currency-note">Local text audit only; confirm cookies in dev tools or curl. Move static assets to a cookie-free path/subdomain so the shared cache can serve them.</p>';
    }
    var ta = $(root, '[data-in="lines"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     40. CDN bill splitter
     ============================================================ */
  function initBillSplit(root) {
    function run() {
      var fee = num($(root, '[data-in="fee"]'), 0);
      var gb = num($(root, '[data-in="gb"]'), 0);
      var req = num($(root, '[data-in="requests"]'), 0);
      var out = $(root, '[data-out="bill-report"]');
      if (!out) return;
      var perGb = gb > 0 ? fee / gb : null;
      var perReq = req > 0 ? fee / req : null;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + (perGb === null ? "—" : "$" + perGb.toFixed(3)) + "</div><div class=\"label\">Per GB</div></div>" +
        '<div class="result-stat"><div class="num">' + (perReq === null ? "—" : "$" + perReq.toFixed(6)) + "</div><div class=\"label\">Per request</div></div>" +
        "</div>" +
        '<p class="currency-note">Blended averages from your monthly total; they exclude security, media, storage and support add-ons, taxes and overage. Compare against published per-GB and per-request models in the pricing comparison.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     41. Image format fallback checker
     ============================================================ */
  function initFallbackCheck(root) {
    function run() {
      var raw = ($(root, '[data-in="formats"]').value || "").toLowerCase();
      var out = $(root, '[data-out="fallback-report"]');
      if (!out) return;
      if (!raw.trim()) { out.textContent = "Paste image formats or source entries to check a fallback."; return; }
      var has = function (re) { return re.test(raw); };
      var avif = has(/avif/), webp = has(/webp/), jpg = has(/jpe?g/), png = has(/png/), gif = has(/gif/);
      var modern = avif || webp;
      var fallback = jpg || png || gif;
      var verdict = modern && !fallback ? "Modern formats only — add a JPEG/PNG fallback" : fallback ? "Baseline fallback present" : "No recognizable image format detected";
      var list = [avif && "AVIF", webp && "WebP", jpg && "JPEG", png && "PNG", gif && "GIF"].filter(Boolean).join(", ");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num" style="font-size:1rem">' + esc(verdict) + "</div><div class=\"label\">Check result</div></div>" +
        '<div class="result-stat"><div class="num" style="font-size:0.95rem">' + esc(list || "—") + "</div><div class=\"label\">Formats found</div></div>" +
        "</div>" +
        '<p class="currency-note">Recognizes extensions and image/... type labels. A &lt;picture&gt; lists modern sources first and the JPEG/PNG baseline in the &lt;img&gt; fallback; verify real samples in older browsers.</p>';
    }
    var ta = $(root, '[data-in="formats"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     42. Edge rule order checker
     ============================================================ */
  function initRuleOrder(root) {
    function breadth(path) {
      var p = path.replace(/^\//, "").replace(/\*+$/, "");
      if (!p || p === "*") return 3;
      if (/\*/.test(path)) return 2;
      return 1;
    }
    function run() {
      var raw = ($(root, '[data-in="rules"]').value || "").trim();
      var out = $(root, '[data-out="order-report"]');
      if (!out) return;
      if (!raw) { out.textContent = "Paste one rule per line: path | action."; return; }
      var rules = [], bad = 0;
      raw.split(/\n/).forEach(function (line) {
        line = line.trim();
        if (!line) return;
        var parts = line.split(/\s*\|\s*/);
        if (parts.length >= 2 && parts[0]) rules.push({ path: parts[0], action: parts.slice(1).join(" | "), b: breadth(parts[0]) });
        else bad++;
      });
      var conflicts = [];
      for (var i = 0; i < rules.length; i++) {
        for (var j = i + 1; j < rules.length; j++) {
          if (rules[i].b >= 2 && rules[j].b === 1 && rules[i].b >= rules[j].b) {
            conflicts.push([rules[i], rules[j]]);
          }
        }
      }
      var rows = rules.map(function (r, i) {
        return "<tr><td>" + (i + 1) + "</td><td><code>" + esc(r.path) + "</code></td><td>" + esc(r.action) + "</td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + rules.length + "</div><div class=\"label\">Rules parsed</div></div>" +
        '<div class="result-stat"><div class="num">' + conflicts.length + "</div><div class=\"label\">Possible overrides</div></div>" +
        (bad ? '<div class="result-stat"><div class="num">' + bad + "</div><div class=\"label\">Skipped lines</div></div>" : "") +
        "</div>" +
        (rows ? "<table>" + rows + "</table>" : "") +
        (conflicts.length ? "<p>Broad wildcard rules appear before narrower ones; reorder specific rules first.</p>" : "<p>No broad-before-narrow ordering conflict detected.</p>") +
        '<p class="currency-note">Readable risk view, not a deployment simulator. Confirm evaluation order and syntax in your provider\'s edge rule engine.</p>';
    }
    var ta = $(root, '[data-in="rules"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     43. Bitrate ladder planner
     ============================================================ */
  function initLadder(root) {
    function run() {
      var h = num($(root, '[data-in="height"]'), 0);
      var kbps = num($(root, '[data-in="kbps"]'), 0);
      var out = $(root, '[data-out="ladder-report"]');
      if (!out) return;
      if (h <= 0 || kbps <= 0) { out.textContent = "Enter source height and bitrate to plan the ladder."; return; }
      var steps = [1.0, 0.75, 0.55, 0.38];
      var rows = steps.map(function (s) {
        var rh = Math.round(h * s / 2) * 2;
        var rk = Math.round(kbps * s * s / 50) * 50;
        return "<tr><td>" + rh + "p</td><td>~" + rk + " kbps</td><td>" + Math.round(s * 100) + "% of source pixels</td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-title">Suggested renditions (from ' + Math.round(h) + "p / " + Math.round(kbps) + " kbps)</div>" +
        "<table>" + rows + "</table>" +
        '<p class="currency-note">Heuristic ladder scaled by height and pixel ratio; encode against real footage, movement and player targets. Confirm codec, segment length and DRM/signing with your encoder and player.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     44. Origin miss cost calculator
     ============================================================ */
  function initOriginCost(root) {
    function run() {
      var gb = num($(root, '[data-in="miss-gb"]'), 0);
      var req = num($(root, '[data-in="miss-req"]'), 0);
      var gbPrice = num($(root, '[data-in="gb-price"]'), 0);
      var reqPrice = num($(root, '[data-in="req-price"]'), 0);
      var out = $(root, '[data-out="origin-report"]');
      if (!out) return;
      var gbCost = gb * gbPrice;
      var reqCost = (req / 1000) * reqPrice;
      var total = gbCost + reqCost;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + money(gbCost) + "</div><div class=\"label\">Bandwidth misses</div></div>" +
        '<div class="result-stat"><div class="num">' + money(reqCost) + "</div><div class=\"label\">Request misses</div></div>" +
        '<div class="result-stat"><div class="num">' + money(total) + "</div><div class=\"label\">Estimated origin bill / month</div></div>" +
        "</div>" +
        '<p class="currency-note">Planning estimate from the rates you enter, not a vendor quote. Raising cache hit ratio cuts both the GB and request portions that reach the origin.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     45. Request budget planner
     ============================================================ */
  function initReqBudget(root) {
    function run() {
      var mau = num($(root, '[data-in="mau"]'), 0);
      var pages = num($(root, '[data-in="pages"]'), 1);
      var assets = num($(root, '[data-in="assets"]'), 1);
      var kb = num($(root, '[data-in="kb"]'), 0);
      var out = $(root, '[data-out="budget-report"]');
      if (!out) return;
      var requests = mau * pages * assets;
      var deliveredGb = requests * kb / 1024 / 1024;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(requests) + "</div><div class=\"label\">Requests / month</div></div>" +
        '<div class="result-stat"><div class="num">' + deliveredGb.toFixed(2) + " GB</div><div class=\"label\">Delivered / month</div></div>" +
        '<div class="result-stat"><div class="num">' + (assets > 0 ? Math.round(kb * assets) : 0) + " KB</div><div class=\"label\">Per page payload</div></div>" +
        "</div>" +
        '<p class="currency-note">Upper planning estimate; repeat visits and cached assets lower the real average. Compare against per-GB and per-request billing in the pricing models guide.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     46. Redirect URL validator
     ============================================================ */
  function initUrlValid(root) {
    function validate(line) {
      var issues = [];
      if (!/^\s*https?:\/\//i.test(line) && !/^\//.test(line.trim())) issues.push("missing scheme");
      if (/\s/.test(line.trim())) issues.push("contains spaces");
      if (/https?:\/\/[^/]*\/\//i.test(line)) issues.push("double slash");
      if (/[^\x20-\x7E]/.test(line)) issues.push("non-ASCII / encoded char");
      return issues;
    }
    function parse() {
      var raw = ($(root, '[data-in="urls"]').value || "").trim();
      var out = $(root, '[data-out="valid-report"]');
      if (!out) return [];
      if (!raw) { out.textContent = "Paste one destination URL per line to validate."; return []; }
      var rows = [], valid = [];
      raw.split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (line) {
        var issues = validate(line);
        if (issues.length) rows.push([line, issues.join(", ")]); else { rows.push([line, "OK"]); valid.push(line); }
      });
      var table = rows.map(function (r) {
        return "<tr><td><code>" + esc(r[0]) + "</code></td><td>" + esc(r[1]) + "</td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + valid.length + "</div><div class=\"label\">Valid entries</div></div>" +
        '<div class="result-stat"><div class="num">' + (rows.length - valid.length) + "</div><div class=\"label\">Needs review</div></div>" +
        "</div>" +
        "<table>" + table + "</table>" +
        '<p class="currency-note">Local format check only; it does not probe whether the destination resolves. Verify live redirects after cutover.</p>';
      return valid;
    }
    var ta = $(root, '[data-in="urls"]');
    if (ta) ta.addEventListener("input", parse);
    var copy = $(root, '[data-action="copy-valid"]');
    if (copy) copy.addEventListener("click", function () {
      var valid = parse();
      if (valid.length && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(valid.join("\n")).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy valid URLs"; }, 1400); });
      }
    });
    parse();
  }

  /* ============================================================
     47. Page asset extractor
     ============================================================ */
  function initAssetList(root) {
    function extract(html) {
      var found = { img: [], script: [], link: [], source: [] };
      var reImg = /<img[^>]+src=["']([^"']+)["']/gi;
      var reScript = /<script[^>]+src=["']([^"']+)["']/gi;
      var reLink = /<link[^>]+href=["']([^"']+)["']/gi;
      var reSource = /<source[^>]+src=["']([^"']+)["']/gi;
      var m;
      while ((m = reImg.exec(html))) found.img.push(m[1]);
      while ((m = reScript.exec(html))) found.script.push(m[1]);
      while ((m = reLink.exec(html))) found.link.push(m[1]);
      while ((m = reSource.exec(html))) found.source.push(m[1]);
      return found;
    }
    function parse() {
      var html = ($(root, '[data-in="html"]').value || "");
      var out = $(root, '[data-out="asset-report"]');
      if (!out) return [];
      if (!html.trim()) { out.textContent = "Paste an HTML fragment to extract its asset references."; return []; }
      var found = extract(html);
      var groups = [["Images", found.img], ["Scripts", found.script], ["Stylesheets", found.link], ["Sources", found.source]];
      var all = [];
      var summary = groups.map(function (g) {
        var uniq = Array.prototype.slice.call(new Set(g[1]));
        all = all.concat(uniq);
        return "<tr><td>" + esc(g[0]) + "</td><td>" + uniq.length + "</td></tr>";
      }).join("");
      var list = Array.prototype.slice.call(new Set(all)).map(function (u) { return "<li><code>" + esc(u) + "</code></li>"; }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + new Set(all).size + "</div><div class=\"label\">Unique assets</div></div>" +
        "</div><table>" + summary + "</table>" +
        (list ? "<ul>" + list + "</ul>" : "<p>No external asset references found.</p>") +
        '<p class="currency-note">Parsed locally from the markup you paste; referenced URLs are not fetched. Inline scripts, styles and data URIs are not listed.</p>';
      return Array.prototype.slice.call(new Set(all));
    }
    var ta = $(root, '[data-in="html"]');
    if (ta) ta.addEventListener("input", parse);
    var copy = $(root, '[data-action="copy-assets"]');
    if (copy) copy.addEventListener("click", function () {
      var all = parse();
      if (all.length && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(all.join("\n")).then(function () { copy.textContent = "Copied!"; setTimeout(function () { copy.textContent = "Copy asset list"; }, 1400); });
      }
    });
    parse();
  }

  /* ============================================================
     48. Response header size auditor
     ============================================================ */
  function initHdrSize(root) {
    function run() {
      var raw = ($(root, '[data-in="headers"]').value || "").trim();
      var out = $(root, '[data-out="size-report"]');
      if (!out) return;
      if (!raw) { out.textContent = "Paste raw response headers to estimate their size."; return; }
      var seen = {}, fields = [], dup = 0, bytes = 0, long = [];
      raw.split(/\n/).forEach(function (line) {
        line = line.trim();
        if (!line || /^HTTP\//.test(line) || line[0] === "<") return;
        var idx = line.indexOf(":");
        if (idx === -1) return;
        var key = line.slice(0, idx).trim();
        var k = key.toLowerCase();
        bytes += line.length;
        if (seen[k]) { dup++; return; }
        seen[k] = true;
        fields.push(key);
        if (line.length > 120) long.push(key);
      });
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">~' + bytes + " B</div><div class=\"label\">Estimated header bytes</div></div>" +
        '<div class="result-stat"><div class="num">' + fields.length + "</div><div class=\"label\">Unique fields</div></div>" +
        (dup ? '<div class="result-stat"><div class="num">' + dup + "</div><div class=\"label\">Duplicates</div></div>" : "") +
        "</div>" +
        (long.length ? "<p>Long headers: " + long.map(esc).join(", ") + ".</p>" : "<p>No unusually long header fields detected.</p>") +
        '<p class="currency-note">Approximate UTF-8 character length; excludes HTTP/2 framing and compression overhead. Trim cookies, debug and unused custom headers on public responses.</p>';
    }
    var ta = $(root, '[data-in="headers"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     49. Migration readiness score
     ============================================================ */
  function initMigReadiness(root) {
    var boxes = $all(root, '[data-in="readiness"]');
    function labelOf(cb) {
      var lab = cb.closest("label");
      return lab ? lab.textContent.trim() : cb.value;
    }
    function run() {
      var out = $(root, '[data-out="readiness-report"]');
      if (!out) return;
      var total = boxes.length, done = boxes.filter(function (b) { return b.checked; });
      var pct = total ? Math.round(done.length / total * 100) : 0;
      var open = boxes.filter(function (b) { return !b.checked; }).map(labelOf);
      var verdict = pct >= 90 ? "Ready to schedule cutover" : pct >= 60 ? "Mostly ready — close the open gates" : "Not ready yet — finish preparation first";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + pct + "%</div><div class=\"label\">Readiness</div></div>" +
        '<div class="result-stat"><div class="num">' + done.length + "/" + total + "</div><div class=\"label\">Gates closed</div></div>" +
        "</div>" +
        "<p><strong>" + esc(verdict) + ".</strong></p>" +
        (open.length ? "<ul>" + open.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul>" : "<p>All preparation gates are checked. Keep the old provider reachable for rollback during the switch.</p>") +
        '<p class="currency-note">Local self-audit only; the score does not guarantee a clean cutover. Test the new edge on staging before changing production DNS.</p>';
    }
    boxes.forEach(function (b) { b.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     50. Vendor shortlist matcher
     ============================================================ */
  function initShortlist(root) {
    var sceneSel = $(root, '[data-in="scene"]');
    var priBoxes = $all(root, '[data-in="priority"]');
    var sceneMap = {
      static: { cat: "Broad all-rounder edge platform", why: "A blog, docs or static site values simple DNS onboarding, broad reach and a low-cost entry more than programmable edge logic." },
      ecommerce: { cat: "Security-bundled delivery platform", why: "Stores need catalog and image caching plus WAF, bot control and checkout protection, with enough edge scale for launch spikes." },
      media: { cat: "Media-focused delivery CDN", why: "Video and image-heavy traffic benefits from media features, efficient segment and image delivery, and bandwidth-focused pricing." },
      saas: { cat: "Programmable API / SaaS edge", why: "API-first products need fine-grained cache control, edge routing and request shaping for read-heavy and authenticated responses." },
      enterprise: { cat: "Programmable or cloud-native enterprise edge", why: "High-traffic global workloads favor real-time cache control, edge logic, observability and an enterprise support model." }
    };
    function run() {
      var out = $(root, '[data-out="shortlist-report"]');
      if (!out) return;
      var scene = sceneSel ? sceneSel.value : "static";
      var pri = priBoxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      var base = sceneMap[scene] || sceneMap.static;
      var notes = [];
      if (pri.indexOf("free") !== -1) notes.push("Favor a provider with a free or low-cost starter plan before committing to paid tiers.");
      if (pri.indexOf("budget") !== -1) notes.push("Compare lightweight usage-priced plans that bill per GB and per request predictably.");
      if (pri.indexOf("security") !== -1) notes.push("Weight bundled WAF, DDoS and bot management higher in the shortlist.");
      if (pri.indexOf("logic") !== -1) notes.push("Prioritize providers that expose programmable edge logic and real-time configuration.");
      if (pri.indexOf("media") !== -1) notes.push("Check image resizing, video segment caching and signed media access in each plan.");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + esc(base.cat) + "</div><div class=\"label\">Shortlist category</div></div>" +
        "</div>" +
        "<p>" + esc(base.why) + "</p>" +
        (notes.length ? "<ul>" + notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" : "") +
        '<p class="currency-note">A local starting shortlist based on your scenario and priorities, not a final recommendation. Estimate your volume and score concrete providers before choosing.</p>';
    }
    if (sceneSel) sceneSel.addEventListener("change", run);
    priBoxes.forEach(function (b) { b.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     51. Contract risk checklist
     ============================================================ */
  function initContract(root) {
    var boxes = $all(root, '[data-in="contract"]');
    function labelOf(cb) {
      var lab = cb.closest("label");
      return lab ? lab.textContent.trim() : cb.value;
    }
    function run() {
      var out = $(root, '[data-out="contract-report"]');
      if (!out) return;
      var total = boxes.length;
      var open = boxes.filter(function (b) { return !b.checked; }).map(labelOf);
      var level = open.length === 0 ? "Low" : open.length <= 2 ? "Medium" : "High";
      var color = level === "Low" ? "Low" : level === "Medium" ? "Medium" : "High";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + level + "</div><div class=\"label\">Open-contract risk</div></div>" +
        '<div class="result-stat"><div class="num">' + open.length + "/" + total + "</div><div class=\"label\">Clauses to confirm</div></div>" +
        "</div>" +
        (open.length ? "<p>Confirm these clauses in writing before signing:</p><ul>" + open.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul>" : "<p>All listed commercial clauses are confirmed. Keep the signed terms and overage definitions on file.</p>") +
        '<p class="currency-note">' + esc(color) + " risk is a local self-review based on the clauses you ticked; it does not replace legal review of the final contract.</p>";
    }
    boxes.forEach(function (b) { b.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     52. Request vs bandwidth unit cost
     ============================================================ */
  function initUnitCost(root) {
    function run() {
      var gb = num($(root, '[data-in="gb"]'), 0);
      var req = num($(root, '[data-in="req"]'), 0);
      var gbTotal = num($(root, '[data-in="gb-total"]'), 0);
      var reqTotal = num($(root, '[data-in="req-total"]'), 0);
      var out = $(root, '[data-out="unit-report"]');
      if (!out) return;
      var perGb = gb > 0 ? gbTotal / gb : 0;
      var per1k = req > 0 ? reqTotal / (req / 1000) : 0;
      var total = gbTotal + reqTotal;
      var bwShare = total > 0 ? gbTotal / total * 100 : 0;
      var lean = bwShare >= 60 ? "Bandwidth-heavy" : bwShare <= 40 ? "Request-heavy" : "Balanced";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">$' + perGb.toFixed(2) + "</div><div class=\"label\">Per GB</div></div>" +
        '<div class="result-stat"><div class="num">$' + per1k.toFixed(3) + "</div><div class=\"label\">Per 1k requests</div></div>" +
        '<div class="result-stat"><div class="num">' + lean + "</div><div class=\"label\">Traffic lean</div></div>" +
        "</div>" +
        '<p>Bandwidth makes up about ' + Math.round(bwShare) + "% of the bill. " +
        (lean === "Bandwidth-heavy" ? "Focus comparison on per-GB rates, compression and media optimization." : lean === "Request-heavy" ? "Compare plans that bundle or cap request counts and reduce tiny-file requests." : "Compare both billing dimensions and watch which side grows first.") + "</p>" +
        '<p class="currency-note">Derived from the bill portions you enter; vendor rates and overage terms still need checking against the actual plan.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     53. Asset cache priority sorter
     ============================================================ */
  function initPriority(root) {
    var longBand = { image: 1, font: 1, media: 1, doc: 1, document: 1, video: 1, audio: 1 };
    var mediumBand = { js: 1, css: 1, script: 1, style: 1 };
    function band(type) {
      var t = String(type).toLowerCase().trim();
      if (longBand[t]) return "Long-lived static";
      if (mediumBand[t]) return "Medium-lived static";
      return "Careful / dynamic";
    }
    function parse() {
      var text = ($(root, '[data-in="assets"]').value || "").trim();
      var rows = [];
      if (text) {
        text.split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (line) {
          var parts = line.split(/[,;]/);
          var type = (parts[0] || "").trim();
          var kb = parseFloat(parts[1]);
          if (type && isFinite(kb)) rows.push({ type: type, kb: kb, band: band(type) });
        });
      }
      return rows;
    }
    function run() {
      var out = $(root, '[data-out="priority-report"]');
      if (!out) return;
      var rows = parse();
      if (!rows.length) { out.textContent = "Paste one asset per line as type,KB to rank cache priorities."; return; }
      rows.sort(function (a, b) { return b.kb - a.kb; });
      var totalKb = rows.reduce(function (s, r) { return s + r.kb; }, 0);
      var bands = {};
      rows.forEach(function (r) { bands[r.band] = (bands[r.band] || 0) + r.kb; });
      var bandList = Object.keys(bands).map(function (b) { return "<tr><td>" + esc(b) + "</td><td>" + Math.round(bands[b]) + " KB</td></tr>"; }).join("");
      var table = rows.map(function (r) {
        return "<tr><td><code>" + esc(r.type) + "</code></td><td>" + r.kb + " KB</td><td>" + esc(r.band) + "</td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + rows.length + "</div><div class=\"label\">Assets</div></div>" +
        '<div class="result-stat"><div class="num">' + Math.round(totalKb) + " KB</div><div class=\"label\">Total listed</div></div>" +
        "</div>" +
        "<table>" + bandList + "</table>" +
        "<table><tr><th>Type</th><th>Size</th><th>Cache band</th></tr>" + table + "</table>" +
        '<p class="currency-note">Local ranking of the assets you paste. Long-lived static files should use versioned or hashed filenames; dynamic and personalized responses should bypass the cache.</p>';
    }
    var ta = $(root, '[data-in="assets"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     54. Bandwidth growth forecaster
     ============================================================ */
  function initForecast(root) {
    function run() {
      var gbNow = num($(root, '[data-in="gb-now"]'), 0);
      var growth = num($(root, '[data-in="growth"]'), 0);
      var months = Math.max(1, Math.round(num($(root, '[data-in="months"]'), 6)));
      var price = num($(root, '[data-in="gb-price"]'), 0);
      var out = $(root, '[data-out="forecast-report"]');
      if (!out) return;
      var g = growth / 100;
      var rows = [], lastGb = gbNow, lastCost = gbNow * price;
      for (var m = 1; m <= months; m++) {
        var gb = gbNow * Math.pow(1 + g, m);
        var cost = gb * price;
        lastGb = gb; lastCost = cost;
        rows.push("<tr><td>Month " + m + "</td><td>" + Math.round(gb) + " GB</td><td>" + money(cost) + "</td></tr>");
      }
      var growthPct = gbNow > 0 ? Math.round((lastGb / gbNow - 1) * 100) : 0;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + Math.round(lastGb) + " GB</div><div class=\"label\">Month " + months + " volume</div></div>" +
        '<div class="result-stat"><div class="num">' + money(lastCost) + "</div><div class=\"label\">Month " + months + " bandwidth</div></div>" +
        '<div class="result-stat"><div class="num">+' + growthPct + "%</div><div class=\"label\">Volume growth</div></div>" +
        "</div>" +
        "<table><tr><th>Period</th><th>Delivered</th><th>Est. bandwidth</th></tr>" + rows.join("") + "</table>" +
        '<p class="currency-note">Compound-growth planning projection, not a vendor quote. Actual volume depends on launches, seasonality and caching improvements.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     55. SLA downtime credit estimator
     ============================================================ */
  function initSlaCredit(root) {
    function run() {
      var fee = num($(root, '[data-in="fee"]'), 0);
      var down = num($(root, '[data-in="downtime"]'), 0);
      var sla = num($(root, '[data-in="sla"]'), 99.9);
      var out = $(root, '[data-out="credit-report"]');
      if (!out) return;
      var minutesInMonth = 43200;
      var allowed = (1 - sla / 100) * minutesInMonth;
      var breached = down > allowed;
      var excess = Math.max(0, down - allowed);
      var credit = 0;
      if (breached && fee > 0) {
        var ratio = Math.min(excess / allowed, 1);
        credit = fee * Math.min(0.10, ratio * 0.10);
      }
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + Math.round(allowed) + " min</div><div class=\"label\">Allowed downtime</div></div>" +
        '<div class="result-stat"><div class="num">' + (breached ? "Breached" : "Within SLA") + "</div><div class=\"label\">Status</div></div>" +
        '<div class="result-stat"><div class="num">' + money(credit) + "</div><div class=\"label\">Indicative credit</div></div>" +
        "</div>" +
        "<p>" + (breached ? "Recorded downtime exceeds the allowed " + Math.round(allowed) + " minutes." : "Recorded downtime stays within the SLA allowance of " + Math.round(allowed) + " minutes.") + "</p>" +
        '<p class="currency-note">Indicative estimate only. Real service credits follow the contract\'s credit bands, eligible windows and exclusions; confirm them in the SLA schedule.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     56. Origin redundancy checker
     ============================================================ */
  function initRedundancy(root) {
    var boxes = $all(root, '[data-in="redundancy"]');
    function labelOf(cb) {
      var lab = cb.closest("label");
      return lab ? lab.textContent.trim() : cb.value;
    }
    function run() {
      var out = $(root, '[data-out="redundancy-report"]');
      if (!out) return;
      var total = boxes.length;
      var done = boxes.filter(function (b) { return b.checked; });
      var open = boxes.filter(function (b) { return !b.checked; }).map(labelOf);
      var level = done.length >= 5 ? "High" : done.length >= 3 ? "Medium" : "Low";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + level + "</div><div class=\"label\">Resilience level</div></div>" +
        '<div class="result-stat"><div class="num">' + done.length + "/" + total + "</div><div class=\"label\">Measures in place</div></div>" +
        "</div>" +
        (open.length ? "<p>Resilience gaps to close:</p><ul>" + open.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul>" : "<p>All listed redundancy measures are in place. Validate failover on staging to confirm it works under origin loss.</p>") +
        '<p class="currency-note">Local self-audit; it does not test real failover. Cutover behaviour, health checks and backup sources should be verified in a staging drill.</p>';
    }
    boxes.forEach(function (b) { b.addEventListener("change", run); });
    run();
  }

  /* ============================================================
     57. Cost scenario compare (A vs B)
     ============================================================ */
  function initScenarioCost(root) {
    function scenario(prefix) {
      var gb = num($(root, '[data-in="' + prefix + '-gb"]'), 0);
      var req = num($(root, '[data-in="' + prefix + '-req"]'), 0);
      var gbPrice = num($(root, '[data-in="' + prefix + '-gb-price"]'), 0);
      var reqPrice = num($(root, '[data-in="' + prefix + '-req-price"]'), 0);
      var bw = gb * gbPrice;
      var rq = (req / 1000) * reqPrice;
      return { gb: gb, req: req, bw: bw, rq: rq, total: bw + rq };
    }
    function run() {
      var out = $(root, '[data-out="scenario-report"]');
      if (!out) return;
      var a = scenario("a");
      var b = scenario("b");
      var diff = Math.abs(a.total - b.total);
      var cheaper = a.total < b.total ? "A" : b.total < a.total ? "B" : "tie";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + money(a.total) + "</div><div class=\"label\">Scenario A / month</div></div>" +
        '<div class="result-stat"><div class="num">' + money(b.total) + "</div><div class=\"label\">Scenario B / month</div></div>" +
        '<div class="result-stat"><div class="num">' + money(diff) + "</div><div class=\"label\">Difference</div></div>" +
        "</div>" +
        "<table><tr><th>Scenario</th><th>Bandwidth</th><th>Requests</th><th>Total</th></tr>" +
        "<tr><td>A</td><td>" + money(a.bw) + "</td><td>" + money(a.rq) + "</td><td>" + money(a.total) + "</td></tr>" +
        "<tr><td>B</td><td>" + money(b.bw) + "</td><td>" + money(b.rq) + "</td><td>" + money(b.total) + "</td></tr></table>" +
        "<p>" + (cheaper === "tie" ? "The two scenarios estimate the same monthly bill at your inputs." : "Scenario " + cheaper + " costs less for this traffic mix.") + "</p>" +
        '<p class="currency-note">Based on the rates and volumes you enter; add overage, egress, security and support add-ons before comparing real plan totals.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     58. Migration risk ranker
     ============================================================ */
  function initRiskRank(root) {
    var rank = { high: 0, medium: 1, low: 2 };
    function parse() {
      var text = ($(root, '[data-in="risks"]').value || "").trim();
      var rows = [];
      if (text) {
        text.split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean).forEach(function (line) {
          var parts = line.split(/[,;]/);
          var desc = (parts[0] || "").trim();
          var level = String((parts[1] || "medium")).toLowerCase().trim();
          if (!/^(high|medium|low)$/.test(level)) level = "medium";
          if (desc) rows.push({ desc: desc, level: level });
        });
      }
      return rows;
    }
    function run() {
      var out = $(root, '[data-out="risk-report"]');
      if (!out) return;
      var rows = parse();
      if (!rows.length) { out.textContent = "Paste one risk per line as description,level (high/medium/low)."; return; }
      rows.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
      var counts = { high: 0, medium: 0, low: 0 };
      rows.forEach(function (r) { counts[r.level]++; });
      var high = rows.filter(function (r) { return r.level === "high"; });
      var table = rows.map(function (r) {
        return "<tr><td><code>" + esc(r.desc) + "</code></td><td>" + esc(r.level) + "</td></tr>";
      }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + counts.high + "</div><div class=\"label\">High</div></div>" +
        '<div class="result-stat"><div class="num">' + counts.medium + "</div><div class=\"label\">Medium</div></div>" +
        '<div class="result-stat"><div class="num">' + counts.low + "</div><div class=\"label\">Low</div></div>" +
        "</div>" +
        (high.length ? "<p>Resolve before cutover:</p><ul>" + high.map(function (h) { return "<li>" + esc(h.desc) + "</li>"; }).join("") + "</ul>" : "<p>No high-severity risks listed.</p>") +
        "<table><tr><th>Risk</th><th>Severity</th></tr>" + table + "</table>" +
        '<p class="currency-note">Ranks only the risks you enter locally; it does not discover configuration issues on its own. Validate the setup on staging before cutover.</p>';
    }
    var ta = $(root, '[data-in="risks"]');
    if (ta) ta.addEventListener("input", run);
    run();
  }

  /* ============================================================
     59. Game patch estimator
     ============================================================ */
  function initGamePatch(root) {
    function run() {
      var players = num($(root, '[data-in="players"]'), 0);
      var patchGb = num($(root, '[data-in="patch-gb"]'), 0);
      var price = num($(root, '[data-in="gb-price"]'), 0);
      var mbps = num($(root, '[data-in="mbps"]'), 1);
      var out = $(root, '[data-out="patch-report"]');
      if (!out) return;
      var totalGb = players * patchGb;
      var totalTb = totalGb / 1024;
      var cost = totalGb * price;
      var seconds = mbps > 0 ? (patchGb * 8 * 1024) / mbps : 0;
      var timeText = seconds >= 60 ? Math.round(seconds / 60) + " min" : Math.max(1, Math.round(seconds)) + " s";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(totalGb) + " GB</div><div class=\"label\">Total delivery</div></div>" +
        '<div class="result-stat"><div class="num">' + money(cost) + "</div><div class=\"label\">Egress estimate</div></div>" +
        '<div class="result-stat"><div class="num">' + timeText + "</div><div class=\"label\">Per-player download</div></div>" +
        "</div>" +
        "<p>That is about " + totalTb.toFixed(1) + " TB moved in one update. Delta patching and content-hashed chunks cut the bytes each player actually fetches.</p>" +
        '<p class="currency-note">Planning estimate from the inputs you provide; real egress depends on your contract, region rates and how much the client already has cached.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     60. Mobile network profile
     ============================================================ */
  function initMobileProfile(root) {
    var profiles = [
      { name: "3G", mbps: 1.6, rtt: 300 },
      { name: "4G", mbps: 9, rtt: 90 },
      { name: "5G", mbps: 45, rtt: 40 },
      { name: "Wi-Fi (congested)", mbps: 25, rtt: 60 }
    ];
    function run() {
      var kb = num($(root, '[data-in="weight-kb"]'), 0);
      var reqs = Math.max(1, Math.round(num($(root, '[data-in="requests"]'), 1)));
      var target = num($(root, '[data-in="target"]'), 3);
      var out = $(root, '[data-out="profile-report"]');
      if (!out) return;
      var rows = profiles.map(function (p) {
        var transferMs = (kb * 8) / p.mbps;
        // assume ~6 parallel connections on mobile: ceil(req/6) round trips
        var rttMs = Math.ceil(reqs / 6) * p.rtt;
        var totalS = (transferMs + rttMs) / 1000;
        return { name: p.name, mbps: p.mbps, seconds: totalS };
      });
      var slowest = rows[0];
      var budget = (target * 1000 - Math.ceil(reqs / 6) * slowest.rtt) / 1000 * slowest.mbps / 8;
      var budgetKb = Math.max(0, budget);
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + slowest.seconds.toFixed(1) + " s</div><div class=\"label\">On 3G</div></div>" +
        '<div class="result-stat"><div class="num">' + rows[1].seconds.toFixed(1) + " s</div><div class=\"label\">On 4G</div></div>" +
        '<div class="result-stat"><div class="num">' + Math.round(budgetKb) + " KB</div><div class=\"label\">Budget for " + target + "s on 3G</div></div>" +
        "</div>" +
        "<table><tr><th>Profile</th><th>Effective speed</th><th>Est. load</th></tr>" +
        rows.map(function (r) {
          return "<tr><td>" + esc(r.name) + "</td><td>" + r.mbps + " Mbps</td><td>" + r.seconds.toFixed(1) + " s</td></tr>";
        }).join("") +
        "</table>" +
        "<p>To reach " + target + "s on the slowest profile you can ship roughly " + Math.round(budgetKb) + " KB at " + reqs + " requests. Cutting request count helps as much as cutting bytes.</p>" +
        '<p class="currency-note">Indicative model using fixed throughput and per-phase latency assumptions; actual cellular performance varies by carrier, region and time of day.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     61. Multi-region PoP planner
     ============================================================ */
  function initPopPlan(root) {
    function run() {
      var totalGb = num($(root, '[data-in="total-gb"]'), 0);
      var missRate = num($(root, '[data-in="miss-rate"]'), 0) / 100;
      var shares = [
        { name: "Asia", v: num($(root, '[data-in="asia"]'), 0) },
        { name: "Europe", v: num($(root, '[data-in="europe"]'), 0) },
        { name: "North America", v: num($(root, '[data-in="namerica"]'), 0) },
        { name: "Other", v: num($(root, '[data-in="other"]'), 0) }
      ];
      var out = $(root, '[data-out="pop-report"]');
      if (!out) return;
      var sum = shares.reduce(function (s, x) { return s + Math.max(0, x.v); }, 0);
      var rows = shares.map(function (x) {
        var share = sum > 0 ? Math.max(0, x.v) / sum : 0;
        var gb = totalGb * share;
        return { name: x.name, share: share, gb: gb, origin: gb * missRate };
      }).sort(function (a, b) { return b.gb - a.gb; });
      var top = rows[0];
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + esc(top.name) + "</div><div class=\"label\">Largest region</div></div>" +
        '<div class="result-stat"><div class="num">' + Math.round(top.share * 100) + "%</div><div class=\"label\">Share of volume</div></div>" +
        '<div class="result-stat"><div class="num">' + Math.round(totalGb * missRate) + " GB</div><div class=\"label\">Total origin load</div></div>" +
        "</div>" +
        "<table><tr><th>Region</th><th>Share</th><th>Delivered</th><th>Origin load</th></tr>" +
        rows.map(function (r) {
          return "<tr><td>" + esc(r.name) + "</td><td>" + Math.round(r.share * 100) + "%</td><td>" + Math.round(r.gb) + " GB</td><td>" + Math.round(r.origin) + " GB</td></tr>";
        }).join("") +
        "</table>" +
        "<p>Prioritize edge presence and regional origins where volume is largest. Shares are normalized to 100%.</p>" +
        '<p class="currency-note">Planning model from your inputs; it does not measure live latency or PoP proximity.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     62. Multi-CDN traffic split
     ============================================================ */
  function initMultiCdn(root) {
    function run() {
      var totalGb = num($(root, '[data-in="total-gb"]'), 0);
      var split = num($(root, '[data-in="split"]'), 70) / 100;
      var aPrice = num($(root, '[data-in="a-price"]'), 0);
      var bPrice = num($(root, '[data-in="b-price"]'), 0);
      var cap = Math.max(1, num($(root, '[data-in="b-capacity"]'), 1));
      var out = $(root, '[data-out="multi-report"]');
      if (!out) return;
      split = Math.min(1, Math.max(0, split));
      var aGb = totalGb * split, bGb = totalGb * (1 - split);
      var aCost = aGb * aPrice, bCost = bGb * bPrice;
      var total = aCost + bCost;
      var bNormal = bGb;
      var bFailover = totalGb;
      var headroom = bNormal > 0 ? bFailover / bNormal : 0;
      var canCarry = headroom <= cap;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + money(total) + "</div><div class=\"label\">Combined cost / month</div></div>" +
        '<div class="result-stat"><div class="num">' + Math.round(split * 100) + "/" + Math.round((1 - split) * 100) + "</div><div class=\"label\">Split A / B</div></div>" +
        '<div class="result-stat"><div class="num">' + headroom.toFixed(1) + "×</div><div class=\"label\">B failover load</div></div>" +
        "</div>" +
        "<table><tr><th>Provider</th><th>Volume</th><th>Cost</th></tr>" +
        "<tr><td>A</td><td>" + Math.round(aGb) + " GB</td><td>" + money(aCost) + "</td></tr>" +
        "<tr><td>B</td><td>" + Math.round(bGb) + " GB</td><td>" + money(bCost) + "</td></tr></table>" +
        "<p>" + (canCarry ? "Provider B has enough headroom (" + cap + "× normal) to absorb full traffic on failover." : "Provider B would need " + headroom.toFixed(1) + "× its normal volume on failover, above the " + cap + "× headroom you declared. Raise the secondary share or its capacity limit.") + "</p>" +
        '<p class="currency-note">Planning estimate from your inputs. Keep the secondary CDN carrying real traffic so its cache stays warm and failover is not a cold start.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ============================================================
     63. CDN security hardening score
     ============================================================ */
  function initHardening(root) {
    var boxes = $all(root, '[data-in="hardening"]');
    function labelOf(cb) {
      var lab = cb.closest("label");
      return lab ? lab.textContent.trim() : cb.value;
    }
    function run() {
      var out = $(root, '[data-out="hardening-report"]');
      if (!out) return;
      var total = boxes.length;
      var done = boxes.filter(function (b) { return b.checked; });
      var pct = total ? Math.round(done.length / total * 100) : 0;
      var grade = pct >= 85 ? "Hardened" : pct >= 50 ? "Partial" : "Critical gaps";
      var open = boxes.filter(function (b) { return !b.checked; }).map(labelOf);
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + grade + "</div><div class=\"label\">Hardening grade</div></div>" +
        '<div class="result-stat"><div class="num">' + pct + "%</div><div class=\"label\">Controls enabled</div></div>" +
        '<div class="result-stat"><div class="num">' + done.length + "/" + total + "</div><div class=\"label\">Gates closed</div></div>" +
        "</div>" +
        (open.length ? "<p>Close these in priority order:</p><ul>" + open.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul>" : "<p>All listed controls are enabled. Re-check after any rule or certificate change, and review logs on a schedule.</p>") +
        '<p class="currency-note">Local self-audit of the controls you tick. Verify each one on the live site — an enabled setting is not the same as a verified behaviour.</p>';
    }
    boxes.forEach(function (b) { b.addEventListener("change", run); });
    run();
  }


  /* ---------- origin shield ---------- */
  function initShield(root) {
    function run() {
      var out = $(root, '[data-out="shield-report"]');
      if (!out) return;
      var req = num($(root, '[data-in="total-req"]'), 0);
      var edge = num($(root, '[data-in="edge-hit"]'), 0) / 100;
      var shield = num($(root, '[data-in="shield-hit"]'), 0) / 100;
      var price = num($(root, '[data-in="origin-cost"]'), 0);
      var before = req * (1 - edge);
      var after = before * (1 - shield);
      var saved = before - after;
      var cut = before > 0 ? saved / before * 100 : 0;
      var costBefore = before / 1000 * price;
      var costAfter = after / 1000 * price;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(before) + '</div><div class="label">Origin requests before shield</div></div>' +
        '<div class="result-stat"><div class="num">' + fmt(after) + '</div><div class="label">Origin requests with shield</div></div>' +
        '<div class="result-stat"><div class="num">' + cut.toFixed(1) + '%</div><div class="label">Origin load removed</div></div>' +
        '<div class="result-stat"><div class="num">' + money(costBefore - costAfter) + '</div><div class="label">Monthly origin cost saved</div></div>' +
        '</div>' +
        '<p>Edge misses: <strong>' + fmt(before) + '</strong> requests. Shield absorbs <strong>' + fmt(saved) + '</strong> of them; the rest reach the origin. Estimated origin request cost falls from ' + money(costBefore) + ' to ' + money(costAfter) + ' per month, before any shield tier fee.</p>' +
        (cut < 40 ? '<p>Consolidation is weak here: most of your traffic looks long-tail, so the extra hop buys little. Re-check after raising the edge hit ratio.</p>' : '<p>Consolidation is strong: a shield tier should pay for itself if its fee is below the monthly saving above.</p>') +
        '<p class="currency-note">Indicative model based on the ratios you enter; it does not measure your live cache.</p>';
    }
    $all(root, "input,select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ---------- TLS / HSTS builder ---------- */
  function initTlsBuilder(root) {
    function run() {
      var out = $(root, '[data-out="tls-report"]');
      if (!out) return;
      var ver = $(root, '[data-in="tls-version"]');
      var age = $(root, '[data-in="hsts-age"]');
      var sub = $(root, '[data-in="subdomains"]');
      var pre = $(root, '[data-in="preload"]');
      var verVal = ver ? ver.value : "1.3";
      var ageVal = age ? age.value : "31536000";
      var header = "Strict-Transport-Security: max-age=" + ageVal;
      if (sub && sub.checked) header += "; includeSubDomains";
      if (pre && pre.checked) header += "; preload";
      var warn = [];
      if (pre && pre.checked && parseInt(ageVal, 10) < 31536000) warn.push("Preload requires a max-age of at least one year (31536000). The current value is rejected by the preload list.");
      if (pre && pre.checked) warn.push("Preload is a one-way door: removal from browser lists takes months. Confirm every subdomain is HTTPS-only first.");
      if (sub && sub.checked && !pre) warn.push("includeSubDomains applies to every subdomain immediately, including internal or legacy hosts.");
      var days = Math.round(parseInt(ageVal, 10) / 86400);
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">TLS ' + esc(verVal) + '</div><div class="label">Minimum version</div></div>' +
        '<div class="result-stat"><div class="num">' + days + '</div><div class="label">HSTS max-age (days)</div></div>' +
        '<div class="result-stat"><div class="num">' + (pre && pre.checked ? "Yes" : "No") + '</div><div class="label">Preload</div></div>' +
        '</div>' +
        '<p><strong>Header to send (HTTPS responses only):</strong></p>' +
        '<pre class="code-block">' + esc(header) + '</pre>' +
        '<p><strong>Policy summary:</strong></p><ul>' +
        '<li>Minimum TLS ' + esc(verVal) + (verVal === "1.3" ? " — modern clients only; keep 1.2 fallback if you still see old browsers." : " — keep TLS 1.3 enabled so modern clients negotiate it.") + '</li>' +
        '<li>Disable TLS 1.0 and 1.1 on every hostname, including subdomains.</li>' +
        '<li>Serve the header over HTTPS only; never on HTTP responses.</li>' +
        '</ul>' +
        (warn.length ? '<p><strong>Check before deploying:</strong></p><ul>' + warn.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + '</ul>' : '<p>Configuration is internally consistent. Roll out with a short max-age first, then raise it.</p>') +
        '<p class="currency-note">Generated locally from your selections. Verify the live header after every change.</p>';
    }
    $all(root, "input,select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ---------- carbon estimator ---------- */
  function initCarbon(root) {
    function run() {
      var out = $(root, '[data-out="carbon-report"]');
      if (!out) return;
      var gb = num($(root, '[data-in="total-gb"]'), 0);
      var kwh = num($(root, '[data-in="kwh-per-gb"]'), 0);
      var inten = num($(root, '[data-in="intensity"]'), 0);
      var hit = num($(root, '[data-in="hit-ratio"]'), 0) / 100;
      var energy = gb * kwh;
      var kg = energy * inten / 1000;
      var originGb = gb * (1 - hit);
      var originAfter = gb * (1 - Math.min(hit + 0.05, 0.99));
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(energy)) + '</div><div class="label">kWh / month (est.)</div></div>' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(kg)) + '</div><div class="label">kg CO2e / month (est.)</div></div>' +
        '<div class="result-stat"><div class="num">' + (kg / 1000).toFixed(1) + '</div><div class="label">tonnes CO2e / year</div></div>' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(originGb)) + '</div><div class="label">GB served from origin</div></div>' +
        '</div>' +
        '<p>At a ' + Math.round(hit * 100) + '% hit ratio, roughly ' + fmt(Math.round(originGb)) + ' GB per month is generated at origin and shipped long-haul — the most energy-intensive part of delivery. Lifting the hit ratio by five points removes about <strong>' + fmt(Math.round(originGb - originAfter)) + ' GB</strong> of origin-served traffic per month.</p>' +
        '<p class="currency-note">Planning estimate only: energy per GB and grid intensity vary widely by region and source. Not a verified carbon disclosure.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- failover simulator ---------- */
  function initFailover(root) {
    function run() {
      var out = $(root, '[data-out="failover-report"]');
      if (!out) return;
      var rps = num($(root, '[data-in="peak-rps"]'), 0);
      var share = num($(root, '[data-in="secondary-share"]'), 0) / 100;
      var cap = num($(root, '[data-in="capacity"]'), 0);
      var warm = num($(root, '[data-in="warm"]'), 0) / 100;
      var load = rps * share;
      var head = cap - load;
      var originSurge = load * (1 - warm);
      var verdict = head >= 0 ? (head / (cap || 1) > 0.3 ? "Comfortable headroom" : "Tight but feasible") : "Capacity gap";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(load)) + '</div><div class="label">Req/s moved to secondary</div></div>' +
        '<div class="result-stat"><div class="num">' + (head >= 0 ? "+" : "") + fmt(Math.round(head)) + '</div><div class="label">Headroom (req/s)</div></div>' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(originSurge)) + '</div><div class="label">Origin req/s during failover</div></div>' +
        '<div class="result-stat"><div class="num">' + esc(verdict) + '</div><div class="label">Verdict</div></div>' +
        '</div>' +
        (head < 0
          ? '<p>The secondary is short by about <strong>' + fmt(Math.round(-head)) + ' req/s</strong> at peak. Either raise capacity, split traffic across providers, or shed non-critical paths during an incident.</p>'
          : '<p>The secondary can absorb the moved traffic with ' + fmt(Math.round(head)) + ' req/s to spare. With ' + Math.round(warm * 100) + '% cache warmth, roughly ' + fmt(Math.round(originSurge)) + ' req/s still reaches your origin — confirm the origin survives that surge.</p>') +
        (warm < 0.15 ? '<p>A cold secondary can push more load onto the origin than the primary outage removed. Carry a small real share through the standby to keep it warm.</p>' : '') +
        '<p class="currency-note">Static model: assumes instantaneous switch and no health-check delay.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- commitment discount ---------- */
  function initCommit(root) {
    function run() {
      var out = $(root, '[data-out="commit-report"]');
      if (!out) return;
      var gb = num($(root, '[data-in="monthly-gb"]'), 0);
      var list = num($(root, '[data-in="list-price"]'), 0);
      var commitGb = num($(root, '[data-in="commit-gb"]'), 0);
      var disc = num($(root, '[data-in="discount"]'), 0) / 100;
      var over = num($(root, '[data-in="overage"]'), 1);
      var commitRate = list * (1 - disc);
      var overRate = commitRate * over;
      var paygo = gb * list;
      var inCommit = Math.min(gb, commitGb);
      var aboveCommit = Math.max(0, gb - commitGb);
      var committed = inCommit * commitRate + aboveCommit * overRate;
      var effective = gb > 0 ? committed / gb : 0;
      var diff = paygo - committed;
      var denom = list - overRate;
      var breakEven = Math.abs(denom) > 1e-9 ? commitGb * (commitRate - overRate) / denom : null;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + money(paygo) + '</div><div class="label">Pay-as-you-go bill</div></div>' +
        '<div class="result-stat"><div class="num">' + money(committed) + '</div><div class="label">Committed bill</div></div>' +
        '<div class="result-stat"><div class="num">' + money(effective) + '</div><div class="label">Effective $/GB</div></div>' +
        '<div class="result-stat"><div class="num">' + (diff >= 0 ? "Save " : "Overpay ") + money(Math.abs(diff)) + '</div><div class="label">Monthly difference</div></div>' +
        '</div>' +
        '<p>Commit rate ' + money(commitRate) + ' per GB; overage ' + money(overRate) + ' per GB (' + over + '× the commit rate). ' +
        (breakEven !== null && isFinite(breakEven) && breakEven > 0
          ? 'Break-even volume is about <strong>' + fmt(Math.round(breakEven)) + ' GB/month</strong> — below that, pay-as-you-go is cheaper.'
          : 'With this overage setting the committed bill never beats pay-as-you-go at scale; re-check the overage multiplier.') +
        '</p>' +
        (diff < 0 ? '<p>At your expected volume the commitment costs more than staying flexible. Either negotiate a deeper discount or reduce the commit size.</p>' : '<p>At your expected volume the commitment saves money. Keep the break-even volume in mind for slow quarters.</p>') +
        '<p class="currency-note">Indicative comparison; excludes support, security add-ons and minimum-spend clauses.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }


  /* ---------- local SVG chart helpers (no charting library) ---------- */
  var CHART_COLORS = ["#2f7dd1", "#7c5cff", "#e8863a", "#27a07a"];

  function svgNode(tag, attrs) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  function drawBarChart(svg, opts) {
    var labels = opts.labels, series = opts.series, unit = opts.unit || "";
    var W = 720, H = 360, m = { top: 24, right: 16, bottom: 78, left: 64 };
    var plotW = W - m.left - m.right, plotH = H - m.top - m.bottom;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", H);
    svg.textContent = "";
    var visible = series.filter(function (x) { return x.show; });
    var maxVal = 1;
    visible.forEach(function (s) { s.values.forEach(function (v) { if (v > maxVal) maxVal = v; }); });
    maxVal = Math.ceil(maxVal * 1.15);

    // gridlines + y labels
    for (var g = 0; g <= 4; g++) {
      var gy = m.top + plotH - (plotH * g / 4);
      svg.appendChild(svgNode("line", { x1: m.left, y1: gy, x2: W - m.right, y2: gy, stroke: "#e3ecf4", "stroke-width": 1 }));
      var lab = svgNode("text", { x: m.left - 8, y: gy + 4, "text-anchor": "end", "font-size": 11, fill: "#5b7288" });
      lab.textContent = Math.round(maxVal * g / 4) + unit;
      svg.appendChild(lab);
    }

    var groupW = plotW / labels.length;
    var barW = Math.min(26, (groupW * 0.6) / Math.max(visible.length, 1));
    labels.forEach(function (lab, i) {
      var gx = m.left + groupW * i + groupW * 0.18;
      visible.forEach(function (s, j) {
        var v = s.values[i];
        var bh = (v / maxVal) * plotH;
        var by = m.top + plotH - bh;
        var bx = gx + j * (barW + 4);
        svg.appendChild(svgNode("rect", { x: bx, y: by, width: barW, height: Math.max(bh, 1), fill: s.color, rx: 3 }));
        var vl = svgNode("text", { x: bx + barW / 2, y: by - 5, "text-anchor": "middle", "font-size": 10, fill: "#33475a" });
        vl.textContent = Math.round(v);
        svg.appendChild(vl);
      });
      var xl = svgNode("text", { x: m.left + groupW * i + groupW / 2, y: H - m.bottom + 22, "text-anchor": "middle", "font-size": 11, fill: "#33475a" });
      xl.textContent = lab;
      svg.appendChild(xl);
    });
  }

  function drawLineChart(svg, opts) {
    var series = opts.series, maxGb = opts.maxGb;
    var W = 720, H = 360, m = { top: 24, right: 24, bottom: 64, left: 76 };
    var plotW = W - m.left - m.right, plotH = H - m.top - m.bottom;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", H);
    svg.textContent = "";
    var visible = series.filter(function (x) { return x.show; });
    var maxBill = 1;
    var N = 24;
    visible.forEach(function (s) {
      for (var i = 0; i <= N; i++) {
        var gb = maxGb * i / N;
        var bill = s.fixed + s.rate * gb;
        if (bill > maxBill) maxBill = bill;
      }
    });
    maxBill = Math.ceil(maxBill * 1.1);

    function X(gb) { return m.left + (gb / maxGb) * plotW; }
    function Y(bill) { return m.top + plotH - (bill / maxBill) * plotH; }

    for (var g = 0; g <= 4; g++) {
      var gy = m.top + plotH - (plotH * g / 4);
      svg.appendChild(svgNode("line", { x1: m.left, y1: gy, x2: W - m.right, y2: gy, stroke: "#e3ecf4", "stroke-width": 1 }));
      var lab = svgNode("text", { x: m.left - 8, y: gy + 4, "text-anchor": "end", "font-size": 11, fill: "#5b7288" });
      lab.textContent = "$" + Math.round(maxBill * g / 4);
      svg.appendChild(lab);
    }
    for (var x = 0; x <= 4; x++) {
      var gx = m.left + plotW * x / 4;
      var xl = svgNode("text", { x: gx, y: H - m.bottom + 22, "text-anchor": "middle", "font-size": 11, fill: "#33475a" });
      xl.textContent = Math.round(maxGb * x / 4 / 1000) + "k GB";
      svg.appendChild(xl);
    }

    visible.forEach(function (s) {
      var pts = [];
      for (var i = 0; i <= N; i++) {
        var gb = maxGb * i / N;
        pts.push(X(gb).toFixed(1) + "," + Y(s.fixed + s.rate * gb).toFixed(1));
      }
      svg.appendChild(svgNode("polyline", { points: pts.join(" "), fill: "none", stroke: s.color, "stroke-width": 2.5, "stroke-linejoin": "round" }));
    });
  }

  /* ---------- RTT chart tool ---------- */
  function initRttChart(root) {
    var REGIONS = ["NA East", "NA West", "Europe", "SE Asia", "East Asia", "S America"];
    var BASE = {
      cf:     [18, 22, 21, 48, 52, 68],
      bunny:  [24, 28, 25, 55, 58, 74],
      fastly: [19, 21, 20, 50, 54, 66]
    };
    var NAMES = { cf: "Cloudflare", bunny: "Bunny CDN", fastly: "Fastly" };
    function run() {
      var svg = $(root, '[data-chart="rtt"]');
      var out = $(root, '[data-out="rtt-report"]');
      if (!svg) return;
      var factor = num($(root, '[data-in="factor"]'), 1);
      var show = {
        cf: $(root, '[data-in="show-cf"]').checked,
        bunny: $(root, '[data-in="show-bunny"]').checked,
        fastly: $(root, '[data-in="show-fastly"]').checked
      };
      var series = ["cf", "bunny", "fastly"].map(function (k, i) {
        return { name: NAMES[k], color: CHART_COLORS[i], show: show[k],
          values: BASE[k].map(function (v) { return Math.round(v * factor); }) };
      });
      drawBarChart(svg, { labels: REGIONS, series: series, unit: " ms" });
      if (out) {
        var active = series.filter(function (x) { return x.show; });
        var fastest = active.map(function (s) {
          var avg = Math.round(s.values.reduce(function (a, b) { return a + b; }, 0) / s.values.length);
          return { name: s.name, avg: avg };
        }).sort(function (a, b) { return a.avg - b.avg; });
        out.innerHTML =
          (fastest.length ? "<p>Indicative regional averages: " + fastest.map(function (x) { return esc(x.name) + " " + x.avg + " ms"; }).join(" · ") + ".</p>" : "<p>Toggle at least one provider to see the chart.</p>") +
          '<p class="currency-note">Reference ranges only. RTT depends on your visitors\' regions and last-mile; measure your own traffic after cutover.</p>';
      }
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ---------- cost curve tool ---------- */
  function initCostCurve(root) {
    function plan(key, label, color) {
      return {
        label: label, color: color,
        fixed: num($(root, '[data-in="' + key + '-fixed"]'), 0),
        rate: num($(root, '[data-in="' + key + '-gb"]'), 0),
        show: true
      };
    }
    function run() {
      var svg = $(root, '[data-chart="cost"]');
      var out = $(root, '[data-out="cost-report"]');
      if (!svg) return;
      var maxGb = Math.max(num($(root, '[data-in="max-gb"]'), 200000), 1000);
      var plans = [
        plan("a", "Plan A", CHART_COLORS[0]),
        plan("b", "Plan B", CHART_COLORS[1]),
        plan("c", "Plan C", CHART_COLORS[2])
      ];
      drawLineChart(svg, { series: plans, maxGb: maxGb });

      function crossover(p, q) {
        if (Math.abs(p.rate - q.rate) < 1e-9) return null;
        var gb = (q.fixed - p.fixed) / (p.rate - q.rate);
        return gb > 0 && gb < maxGb ? gb : null;
      }
      var notes = [];
      [["Plan A", plans[0], "Plan B", plans[1]], ["Plan B", plans[1], "Plan C", plans[2]]].forEach(function (pair) {
        var gb = crossover(pair[1], pair[3]);
        if (gb) notes.push(pair[0] + " vs " + pair[2] + " cross at about " + fmt(Math.round(gb)) + " GB/mo");
      });
      if (out) {
        out.innerHTML =
          "<p>Lines: monthly bill against delivered GB. " + (notes.length ? "Break-even: " + notes.join("; ") + "." : "No crossover inside this volume range — one plan is cheapest across it.") + "</p>" +
          '<p class="currency-note">Bandwidth-only model: excludes request fees, storage, security add-ons and support. Enter your real volume before choosing.</p>';
      }
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }


  /* ---------- ROI payback ---------- */
  function initRoi(root) {
    function run() {
      var out = $(root, '[data-out="roi-report"]');
      if (!out) return;
      var old = num($(root, '[data-in="old-bill"]'), 0);
      var cdn = num($(root, '[data-in="cdn-fee"]'), 0);
      var hit = num($(root, '[data-in="hit"]'), 0) / 100;
      var oneoff = num($(root, '[data-in="oneoff"]'), 0);
      var newOrigin = old * (1 - hit);
      var newMonthly = newOrigin + cdn;
      var saving = old - newMonthly;
      var payback = saving > 0 ? oneoff / saving : null;
      var yearNet = saving * 12 - oneoff;
      var roi = oneoff > 0 ? yearNet / oneoff * 100 : 0;
      var verdict = saving <= 0 ? "No positive saving at these inputs"
        : payback === null ? "—"
        : payback <= 12 ? "Payback within a year"
        : payback <= 24 ? "Payback in 1–2 years"
        : "Long payback; check non-cost reasons";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + money(saving) + '</div><div class="label">Monthly saving</div></div>' +
        '<div class="result-stat"><div class="num">' + (payback === null ? "—" : payback.toFixed(1) + " mo") + '</div><div class="label">Payback period</div></div>' +
        '<div class="result-stat"><div class="num">' + money(yearNet) + '</div><div class="label">First-year net</div></div>' +
        '<div class="result-stat"><div class="num">' + roi.toFixed(0) + "%</div><div class=\"label\">One-off ROI</div></div>" +
        '</div>' +
        '<p>New monthly estimate: ' + money(newOrigin) + ' origin cost at a ' + Math.round(hit * 100) + '% hit ratio, plus ' + money(cdn) + ' CDN fee. ' + esc(verdict) + '.</p>' +
        (yearNet < 0 ? '<p>At these assumptions the first year does not recover the one-off work. Rerun with a pessimistic hit ratio before committing.</p>' : '<p>Record the traffic, hit ratio and pricing assumptions alongside this result; compare actuals after the first real month.</p>') +
        '<p class="currency-note">Indicative business model, not a vendor quote or finance statement.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- DNS TTL planner ---------- */
  function initDnsTtl(root) {
    function run() {
      var out = $(root, '[data-out="ttl-report"]');
      if (!out) return;
      var type = $(root, '[data-in="record-type"]').value;
      var freq = $(root, '[data-in="frequency"]').value;
      var fo = $(root, '[data-in="failover"]').checked;
      var ttl;
      var why = [];
      if (fo) { ttl = 60; why.push("Failover speed matters, so the record should expire quickly for a fast DNS switch."); }
      else if (type === "txt") { ttl = 300; why.push("TXT and verification records are short-lived to avoid stale verification values."); }
      else if (freq === "rare") { ttl = 3600; why.push("Rarely changed records can sit on a long TTL to reduce DNS query load."); }
      else if (freq === "monthly") { ttl = 300; why.push("Monthly changes fit a five-minute TTL: propagation is quick without aggressive query volume."); }
      else { ttl = 60; why.push("Daily or on-deploy changes need a short TTL so new values propagate promptly."); }
      var secs = ttl;
      var label = secs >= 3600 ? secs / 3600 + " hour" : secs >= 300 ? Math.round(secs / 60) + " minutes" : secs + " seconds";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + secs + "s" + '</div><div class="label">Suggested TTL</div></div>' +
        '<div class="result-stat"><div class="num">' + label + '</div><div class="label">Human-readable</div></div>' +
        '</div>' +
        '<p><strong>Why:</strong> ' + why.map(esc).join(" ") + '</p>' +
        '<ul><li>Keep a short TTL where health-based failover or quick redeploy matters most.</li>' +
        '<li>Raise the TTL on static mail and verification records to cut resolver load.</li>' +
        '<li>Test propagation after a change so you know the real expiry behavior of your DNS provider.</li></ul>' +
        '<p class="currency-note">Starting recommendation; tune to your provider\'s minimum TTL and change cadence.</p>';
    }
    $all(root, "input,select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ---------- purge frequency planner ---------- */
  function initPurge(root) {
    function run() {
      var out = $(root, '[data-out="purge-report"]');
      if (!out) return;
      var updates = num($(root, '[data-in="updates"]'), 0);
      var share = num($(root, '[data-in="share"]'), 0) / 100;
      var ttl = num($(root, '[data-in="ttl"]'), 0);
      var cost = num($(root, '[data-in="cost"]'), 0);
      var purges = updates * 30 * share;
      var purgeCost = purges / 1000 * cost;
      var verdict;
      if (share < 0.3 && ttl <= 60) verdict = "Letting the TTL age out may be cheaper than purging on every update.";
      else if (share >= 0.7) verdict = "Most updates need immediate freshness; keep targeted purges and prefer hashed filenames for versioned assets.";
      else verdict = "Mix immediate purges on changed objects with TTL expiry for the rest.";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(purges)) + '</div><div class="label">Purges / month</div></div>' +
        '<div class="result-stat"><div class="num">' + money(purgeCost) + '</div><div class="label">Est. purge cost / month</div></div>' +
        '<div class="result-stat"><div class="num">' + ttl + " min" + '</div><div class="label">Current TTL</div></div>' +
        '</div>' +
        '<p>' + esc(verdict) + '</p>' +
        '<p>Each forced purge drops the object from cache, so the first later request misses to origin. Frequent purges quietly lower the hit ratio even when the purge bill itself stays small.</p>' +
        '<p class="currency-note">Planning estimate; purge pricing varies by provider and rule scope.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- bot traffic estimator ---------- */
  function initBot(root) {
    function run() {
      var out = $(root, '[data-out="bot-report"]');
      if (!out) return;
      var req = num($(root, '[data-in="requests"]'), 0);
      var bot = num($(root, '[data-in="bot-share"]'), 0) / 100;
      var cache = num($(root, '[data-in="cache-share"]'), 0) / 100;
      var botReq = req * bot;
      var human = req - botReq;
      var cachedHuman = human * cache;
      var dynamicHuman = human - cachedHuman;
      var botUncached = botReq * 0.5;
      var origin = dynamicHuman + botUncached;
      var originShare = req > 0 ? origin / req * 100 : 0;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(botReq)) + '</div><div class="label">Bot requests</div></div>' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(cachedHuman)) + '</div><div class="label">Cached human requests</div></div>' +
        '<div class="result-stat"><div class="num">' + fmt(Math.round(origin)) + '</div><div class="label">Est. origin requests</div></div>' +
        '<div class="result-stat"><div class="num">' + originShare.toFixed(1) + "%</div><div class=\"label\">Share reaching origin</div></div>" +
        '</div>' +
        '<p>Human traffic splits into cached static assets and uncached dynamic or personalized responses. Roughly half of bot traffic is treated as non-cached and directed to the origin until you block abusive clients at the edge.</p>' +
        '<p>Measure the real bot split from your own logs before sizing origin capacity; pricing and comparison sites typically see higher scraper shares than internal tools.</p>' +
        '<p class="currency-note">Indicative split, not a traffic audit.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- cache warmup planner ---------- */
  function initWarmup(root) {
    function run() {
      var out = $(root, '[data-out="warmup-report"]');
      if (!out) return;
      var objects = num($(root, '[data-in="objects"]'), 0);
      var sizeMb = num($(root, '[data-in="size-mb"]'), 0);
      var band = num($(root, '[data-in="band"]'), 1);
      var gb = objects * sizeMb / 1024;
      var minutes = band > 0 ? gb * 8192 / (band * 60) : 0;
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + gb.toFixed(1) + " GB" + '</div><div class="label">Warming transfer</div></div>' +
        '<div class="result-stat"><div class="num">' + fmt(objects) + '</div><div class="label">Top objects</div></div>' +
        '<div class="result-stat"><div class="num">' + minutes.toFixed(1) + " min" + '</div><div class="label">Est. warmup time</div></div>' +
        '</div>' +
        '<p>At ' + band + ' Mbps of origin-to-edge warmup bandwidth, pulling the top ' + fmt(objects) + ' objects takes roughly ' + minutes.toFixed(1) + ' minutes and moves about ' + gb.toFixed(1) + ' GB. Prioritize the hottest paths first; long-tail objects can cold-start on first request.</p>' +
        '<p class="currency-note">Planning estimate; actual time depends on origin speed, regional edge placement and contention.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }


  /* ---------- PoP node lookup (static reference) ---------- */
  function initPop(root) {
    var POP = {
      cloudflare: { na: ["Ashburn", "Chicago", "Dallas", "Los Angeles", "New York", "San Jose", "Seattle", "Toronto", "Miami"], europe: ["Amsterdam", "Berlin", "Frankfurt", "London", "Madrid", "Manchester", "Milan", "Paris", "Stockholm", "Warsaw"], asia: ["Bangkok", "Hong Kong", "Jakarta", "Mumbai", "Osaka", "Seoul", "Singapore", "Taipei", "Tokyo"], oc: ["Auckland", "Sydney"] },
      bunny: { na: ["Ashburn", "Chicago", "Dallas", "Los Angeles", "New York", "Toronto"], europe: ["Amsterdam", "Frankfurt", "London", "Madrid", "Milan", "Paris", "Stockholm"], asia: ["Mumbai", "Singapore", "Sydney", "Tokyo"], oc: ["Sydney"] },
      fastly: { na: ["Ashburn", "Chicago", "Dallas", "Los Angeles", "New York", "San Jose", "Seattle", "Toronto"], europe: ["Amsterdam", "Frankfurt", "London", "Madrid", "Milan", "Paris", "Stockholm"], asia: ["Mumbai", "Osaka", "Seoul", "Singapore", "Sydney", "Tokyo"], oc: ["Auckland", "Sydney"] },
      keycdn: { na: ["Ashburn", "Chicago", "Dallas", "Los Angeles", "New York", "Toronto"], europe: ["Amsterdam", "Frankfurt", "London", "Paris", "Stockholm"], asia: ["Mumbai", "Singapore", "Sydney", "Tokyo"], oc: ["Sydney"] },
      gcore: { na: ["Ashburn", "Dallas", "Los Angeles", "New York", "Toronto"], europe: ["Amsterdam", "Berlin", "Frankfurt", "London", "Madrid", "Milan", "Paris", "Warsaw"], asia: ["Almaty", "Mumbai", "Seoul", "Singapore", "Tokyo"], oc: ["Sydney"] },
      edgeone: { na: ["Ashburn", "Dallas", "Los Angeles", "New York", "Toronto"], europe: ["Frankfurt", "London", "Paris"], asia: ["Hong Kong", "Mumbai", "Seoul", "Shanghai", "Singapore", "Taipei", "Tokyo"], oc: ["Sydney"] }
    };
    function run() {
      var out = $(root, '[data-out="pop-report"]');
      if (!out) return;
      var region = $(root, '[data-in="region"]').value;
      var provider = $(root, '[data-in="provider"]').value;
      var map = POP[provider] || {};
      var cities = [];
      if (region === "global") {
        Object.keys(map).forEach(function (r) { cities = cities.concat(map[r]); });
      } else {
        cities = map[region] || [];
      }
      var chips = cities.map(esc).join(", ");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + cities.length + '</div><div class="label">Reference PoPs</div></div>' +
        '<div class="result-stat"><div class="num">' + esc(region) + '</div><div class="label">Region</div></div>' +
        '</div>' +
        (cities.length ? '<p><strong>Locations:</strong> ' + chips + '</p>' : '<p>No reference PoP listed for this combination. Confirm coverage on the provider\'s official map.</p>') +
        '<p class="currency-note">Static reference list; PoP counts and cities change. Verify the current edge locations against the provider\'s coverage page before capacity planning.</p>';
    }
    $all(root, "select").forEach(function (el) { el.addEventListener("change", run); });
    run();
  }

  /* ---------- Certificate expiry checker ---------- */
  function initCert(root) {
    function run() {
      var out = $(root, '[data-out="cert-report"]');
      if (!out) return;
      var expVal = $(root, '[data-in="expiry"]').value;
      var warn = num($(root, '[data-in="warn-days"]'), 30);
      if (!expVal) { out.innerHTML = '<p>Pick an expiry date to check the remaining time.</p>'; return; }
      var expiry = new Date(expVal + "T23:59:59");
      var today = new Date();
      var days = Math.ceil((expiry - today) / 86400000);
      var status, label;
      if (days < 0) { status = "Expired"; label = "expired"; }
      else if (days <= warn) { status = "Renewal needed"; label = "warning"; }
      else { status = "Valid"; label = "ok"; }
      var advice = days < 0
        ? "The certificate has passed its expiry. Replace it immediately; visitors see a browser warning until a valid chain is served."
        : days <= warn
        ? "You are inside the renewal window. Renew and rotate the key now, leaving time for edge propagation and rollback."
        : "The certificate still has time, but schedule renewal ahead of the expiry date rather than waiting for the last week.";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + days + ' days</div><div class="label">Remaining</div></div>' +
        '<div class="result-stat"><div class="num">' + esc(status) + '</div><div class="label">Status</div></div>' +
        '</div>' +
        '<p>' + esc(advice) + '</p>' +
        '<p class="currency-note">Computed from the date you entered and the browser clock; this tool does not fetch a live certificate. Inspect the actual edge certificate to confirm its expiry.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- Bulk purge generator ---------- */
  function initBulkPurge(root) {
    function run() {
      var out = $(root, '[data-out="purge-report"]');
      if (!out) return;
      var raw = $(root, '[data-in="paths"]').value || "";
      var mode = $(root, '[data-in="mode"]').value;
      var dedupe = $(root, '[data-in="dedupe"]').checked;
      var lines = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      var seen = {}; var list = [];
      lines.forEach(function (l) {
        if (dedupe && seen[l]) return;
        seen[l] = true; list.push(l);
      });
      var modeLabel = mode === "url" ? "Exact URLs" : mode === "prefix" ? "Path prefixes" : "Surrogate / cache keys";
      var note = mode === "url"
        ? "Only the listed objects are purged; unrelated cached assets stay on the edge."
        : mode === "prefix"
        ? "A prefix purge drops every object under the path — review scope so you do not invalidate unrelated content."
        : "Surrogate/key purges invalidate every object tagged with that key; confirm which objects share each tag.";
      var rows = list.map(function (l, i) { return '<li>' + esc(l) + '</li>'; }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + list.length + '</div><div class="label">Purge entries</div></div>' +
        '<div class="result-stat"><div class="num">' + esc(modeLabel) + '</div><div class="label">Mode</div></div>' +
        '</div>' +
        (list.length ? '<ul class="purge-list">' + rows + '</ul>' : '<p>Paste one path or URL per line to build the batch list.</p>') +
        '<p>' + esc(note) + '</p>' +
        '<p class="currency-note">The list is generated locally; send it through your CDN\'s purge API or dashboard. Respect per-request and monthly purge quotas.</p>';
    }
    $all(root, "input,select,textarea").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  /* ---------- Multi-CDN split simulator ---------- */
  function initSplitSim(root) {
    function run() {
      var out = $(root, '[data-out="split-report"]');
      if (!out) return;
      var traffic = num($(root, '[data-in="traffic"]'), 0);
      var shareA = num($(root, '[data-in="share-a"]'), 50) / 100;
      var priceA = num($(root, '[data-in="price-a"]'), 0);
      var priceB = num($(root, '[data-in="price-b"]'), 0);
      var gbA = traffic * shareA;
      var gbB = traffic - gbA;
      var costA = gbA * priceA;
      var costB = gbB * priceB;
      var bill = costA + costB;
      var avg = traffic > 0 ? bill / traffic : 0;
      var balance = shareA >= 0.4 && shareA <= 0.6
        ? "Balanced split: either side has reasonable headroom if the other degrades."
        : shareA > 0.6
        ? "Provider A carries most traffic; the backup side has limited headroom if A drops capacity."
        : "Provider B carries most traffic; the backup side has limited headroom if B drops capacity.";
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + fmt(gbA) + " GB</div><div class=\"label\">To provider A</div></div>" +
        '<div class="result-stat"><div class="num">' + fmt(gbB) + " GB</div><div class=\"label\">To provider B</div></div>" +
        '<div class="result-stat"><div class="num">' + money(bill) + '</div><div class="label">Blended monthly bill</div></div>' +
        '<div class="result-stat"><div class="num">$' + avg.toFixed(3) + "</div><div class=\"label\">Effective $/GB</div></div>" +
        '</div>' +
        '<p>' + esc(balance) + '</p>' +
        '<p>Provider A: ' + money(costA) + " for " + fmt(gbA) + " GB at " + money(priceA) + "/GB. Provider B: " + money(costB) + " for " + fmt(gbB) + " GB at " + money(priceB) + "/GB.</p>" +
        '<p class="currency-note">Indicative pricing model; excludes request fees, storage, support and the cold-cache miss penalty on a backup CDN.</p>';
    }
    $all(root, "input").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- CNAME chain auditor ---------- */
  function initCname(root) {
    function run() {
      var out = $(root, '[data-out="cname-report"]');
      if (!out) return;
      var raw = $(root, '[data-in="chain"]').value || "";
      var lines = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
      if (!lines.length) { out.innerHTML = '<p>Paste the CNAME chain, one record per line, to audit depth and loops.</p>'; return; }
      var ipRe = /^\d{1,3}(\.\d{1,3}){3}$/;
      var seen = {}; var dupes = []; var loop = false;
      lines.forEach(function (name, i) {
        if (seen[name]) { dupes.push(name); if (!loop) loop = true; }
        seen[name] = true;
      });
      var early = {};
      lines.forEach(function (name, i) {
        if (ipRe.test(name)) return;
        if (early[name]) loop = true;
        early[name] = true;
      });
      var depth = lines.filter(function (l) { return !ipRe.test(l); }).length;
      var status = loop ? "Loop / duplicate detected" : depth > 2 ? "Deep chain" : "Short chain";
      var advice = loop
        ? "A name repeats earlier in the chain, so the record may loop back or resolve incorrectly. Flatten the chain to a single CNAME to the edge endpoint."
        : depth > 2
        ? "The chain has several alias hops. Each adds a DNS query; flatten extra layers where the DNS provider allows."
        : "The chain resolves in a normal number of hops.";
      var rows = lines.map(function (l, i) { return '<li>' + (i + 1) + ". " + esc(l) + '</li>'; }).join("");
      out.innerHTML =
        '<div class="result-grid">' +
        '<div class="result-stat"><div class="num">' + depth + '</div><div class="label">Alias hops</div></div>' +
        '<div class="result-stat"><div class="num">' + esc(status) + '</div><div class="label">Audit</div></div>' +
        '</div>' +
        '<ol class="purge-list">' + rows + '</ol>' +
        '<p>' + esc(advice) + '</p>' +
        '<p class="currency-note">Local text audit only; it does not query live DNS. Confirm resolution with an authoritative DNS lookup.</p>';
    }
    $all(root, "textarea").forEach(function (el) { el.addEventListener("input", run); });
    run();
  }

  /* ---------- dispatcher ---------- */
  var registry = {
    "cost-calculator": initCostCalculator,
    "cache-savings": initCacheSavings,
    "header-analyzer": initHeaderAnalyzer,
    "security-header-score": initSecurityScore,
    "cache-control-generator": initCacheControl,
    "image-planner": initImagePlanner,
    "selector-quiz": initSelectorQuiz,
    "compression-estimator": initCompressionEstimator,
    "latency-benchmark": initLatencyBenchmark,
    "ttl-converter": initTtlConverter,
    "cache-key-builder": initCacheKeyBuilder,
    "scorecard": initScorecard,
    "redirect-chain": initRedirectChain,
    "sla-calc": initSlaCalc,
    "page-weight": initPageWeight,
    "url-cleaner": initUrlCleaner,
    "waterfall": initWaterfall,
    "asset-cache": initAssetCache,
    "status-code": initStatusCode,
    "cors-gen": initCorsGen,
    "cache-bust": initCacheBust,
    "ttl-expiry": initTtlExpiry,
    "img-format": initImgFormat,
    "query-parse": initQueryParse,
    "aspect-ratio": initAspectRatio,
    "bw-convert": initBwConvert,
    "redirect-pick": initRedirectPick,
    "region-latency": initRegionLatency,
    "redirect-map": initRedirectMap,
    "purge-gen": initPurgeGen,
    "header-normalize": initHeaderNormalize,
    "bw-estimate": initBwEstimate,
    "coverage-score": initCoverageScore,
    "ttl-plan": initTtlPlan,
    "key-collision": initKeyCollision,
    "img-density": initImgDensity,
    "geo-rule": initGeoRule,
    "stampede": initStampede,
    "cookie-audit": initCookieAudit,
    "bill-split": initBillSplit,
    "fallback-check": initFallbackCheck,
    "rule-order": initRuleOrder,
    "ladder": initLadder,
    "origin-cost": initOriginCost,
    "req-budget": initReqBudget,
    "url-valid": initUrlValid,
    "asset-list": initAssetList,
    "hdr-size": initHdrSize,
    "mig-readiness": initMigReadiness,
    "shortlist": initShortlist,
    "contract": initContract,
    "unit-cost": initUnitCost,
    "priority": initPriority,
    "forecast": initForecast,
    "sla-credit": initSlaCredit,
    "redundancy": initRedundancy,
    "scenario-cost": initScenarioCost,
    "risk-rank": initRiskRank,
    "game-patch": initGamePatch,
    "mobile-profile": initMobileProfile,
    "pop-plan": initPopPlan,
    "multi-cdn": initMultiCdn,
    "hardening": initHardening,
    "shield": initShield,
    "tls-builder": initTlsBuilder,
    "carbon": initCarbon,
    "failover": initFailover,
    "commit": initCommit,
    "rtt-chart": initRttChart,
    "cost-curve": initCostCurve,
    "roi": initRoi,
    "dns-ttl": initDnsTtl,
    "purge": initPurge,
    "bot": initBot,
    "warmup": initWarmup,
    "pop": initPop,
    "cert": initCert,
    "bulk-purge": initBulkPurge,
    "split-sim": initSplitSim,
    "cname": initCname
  };


  /* ---------- homepage static charts (embedded reference data) ---------- */
  function initHomeCharts() {
    var rtt = document.querySelector('[data-home-chart="rtt"]');
    if (rtt) {
      var REGIONS = ["NA East", "NA West", "Europe", "SE Asia", "East Asia", "S America"];
      var BASE = { cf: [18,22,21,48,52,68], bunny: [24,28,25,55,58,74], fastly: [19,21,20,50,54,66] };
      var NAMES = { cf: "Cloudflare", bunny: "Bunny CDN", fastly: "Fastly" };
      var state = { cf: true, bunny: true, fastly: true };
      var svg = rtt.querySelector("svg");
      function draw() {
        var series = ["cf","bunny","fastly"].map(function (k, i) {
          return { name: NAMES[k], color: CHART_COLORS[i], show: state[k], values: BASE[k] };
        });
        drawBarChart(svg, { labels: REGIONS, series: series, unit: " ms" });
      }
      rtt.querySelectorAll(".home-legend button").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var k = btn.dataset.series;
          state[k] = !state[k];
          btn.classList.toggle("off", !state[k]);
          draw();
        });
      });
      draw();
    }

    var cost = document.querySelector('[data-home-chart="cost"]');
    if (cost) {
      var plans = [
        { label: "Entry usage", color: CHART_COLORS[0], fixed: 0,    rate: 0.025, show: true },
        { label: "Mid tier",    color: CHART_COLORS[1], fixed: 49,   rate: 0.018, show: true },
        { label: "Enterprise",  color: CHART_COLORS[2], fixed: 299,  rate: 0.011, show: true }
      ];
      drawLineChart(cost.querySelector("svg"), { series: plans, maxGb: 200000 });
    }
  }

  function boot() {
    Object.keys(registry).forEach(function (key) {
      var root = document.querySelector('[data-tool="' + key + '"]');
      if (root) { try { registry[key](root); } catch (e) { /* keep other tools alive */ } }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  document.addEventListener("DOMContentLoaded", initHomeCharts);
})();
