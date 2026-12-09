/* ============================================================
   CDNCompare — Additional live tools (v19)
   Independent IIFE, vanilla JS, no external calls. Boots after
   the DOM is ready and initializes any matching data-tool panel.
   ============================================================ */
(function () {
  "use strict";

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function num(v, f) { var n = parseFloat(v); return isNaN(n) ? f : n; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function stat(label, value) {
    return '<div class="result-stat"><div class="num">' + value + '</div><div class="label">' + label + '</div></div>';
  }

  /* 1. Edge function cold-start estimator --------------------- */
  function initColdStart(root) {
    var out = $("[data-out]", root);
    function run() {
      var initMs = num($("[data-in=init]", root).value, 50);
      var memMb = num($("[data-in=mem]", root).value, 128);
      var deps = num($("[data-in=deps]", root).value, 5);
      var warm = $("[data-in=warm]", root).checked;
      var cold = Math.round(initMs + memMb * 0.12 + deps * 6);
      var effective = warm ? Math.max(2, Math.round(cold * 0.08)) : cold;
      var verdict = effective < 50 ? "Good fit for latency-sensitive edge work"
                  : effective < 150 ? "Acceptable; trim dependencies"
                  : "Too heavy; keep this logic centralized";
      out.innerHTML =
        '<div class="result-grid">' +
        stat("Cold start (ms)", cold) +
        stat("Effective (ms)", effective) +
        stat("Warm hits", warm ? "yes" : "no") +
        "</div><p>" + esc(verdict) + "</p>";
    }
    $all("input", root).forEach(function (i) { i.addEventListener("input", run); i.addEventListener("change", run); });
    run();
  }

  /* 2. Log line parser --------------------------------------- */
  function initLogParser(root) {
    var out = $("[data-out]", root);
    var re = /^(\S+)\s+\S+\s+\S+\s+\[([^\]]+)\]\s+"([A-Z]+)\s+([^"\s]+)[^"]*"\s+(\d{3})\s+(\d+|-)/;
    function parse() {
      var lines = $("[data-in=log]", root).value.split(/\r?\n/).filter(Boolean);
      var rows = [];
      var statusCount = {};
      var totalBytes = 0;
      lines.forEach(function (ln) {
        var m = ln.match(re);
        if (m) {
          var code = m[5], bytes = m[6] === "-" ? 0 : parseInt(m[6], 10);
          statusCount[code] = (statusCount[code] || 0) + 1;
          totalBytes += bytes;
          rows.push({ ip: m[1], method: m[3], path: m[4], code: code, bytes: bytes });
        }
      });
      if (!rows) { out.innerHTML = "<p>No common-format log lines recognized.</p>"; return; }
      var html = '<div class="result-grid">' +
        stat("Parsed lines", rows.length) +
        stat("Total bytes", totalBytes.toLocaleString()) +
        stat("Distinct statuses", Object.keys(statusCount).length) + "</div>";
      html += '<div class="table-wrap"><table class="compare-table"><thead><tr><th>IP</th><th>Method</th><th>Path</th><th>Status</th><th>Bytes</th></tr></thead><tbody>';
      rows.slice(0, 50).forEach(function (r) {
        html += "<tr><td>" + esc(r.ip) + "</td><td>" + esc(r.method) + "</td><td>" +
                esc(r.path) + "</td><td>" + esc(r.code) + "</td><td>" + r.bytes + "</td></tr>";
      });
      html += "</tbody></table></div>";
      out.innerHTML = html;
    }
    $("[data-in=log]", root).addEventListener("input", parse);
    out.innerHTML = "<p>Paste common-format access log lines to parse them locally.</p>";
  }

  /* 3. Global DNS resolution time estimator ------------------ */
  function initDnsGlobal(root) {
    var out = $("[data-out]", root);
    var REG = { "Local resolver": 4, "Same country": 18, "Neighbour region": 35, "Intercontinental": 70 };
    function run() {
      var resolver = $("[data-in=resolver]", root).value;
      var lookups = num($("[data-in=lookups]", root).value, 20);
      var cached = $("[data-in=cached]", root).checked;
      var base = REG[resolver] || 20;
      var single = cached ? Math.max(1, Math.round(base * 0.25)) : base;
      var total = single * lookups;
      out.innerHTML = '<div class="result-grid">' +
        stat("Single lookup (ms)", single) +
        stat(lookups + " lookups (ms)", total) +
        stat("Cached answers", cached ? "yes" : "no") +
        '</div><p>' + esc("Lower TTLs increase fresh lookups; resolver caching hides most DNS latency for returning users.") + "</p>";
    }
    $all("input,select", root).forEach(function (i) { i.addEventListener("input", run); i.addEventListener("change", run); });
    run();
  }

  /* 4. Image CDN monthly cost ------------------------------- */
  function initImageCdnCost(root) {
    var out = $("[data-out]", root);
    function run() {
      var views = num($("[data-in=views]", root).value, 500000);
      var imgs = num($("[data-in=imgs]", root).value, 25);
      var avgKb = num($("[data-in=avg]", root).value, 120);
      var rate = num($("[data-in=rate]", root).value, 0.05);
      var procPer1k = num($("[data-in=proc]", root).value, 1.5);
      var gb = (views * imgs * avgKb) / (1024 * 1024);
      var bwCost = gb * rate;
      var procCost = (views * imgs / 1000) * procPer1k;
      var total = bwCost + procCost;
      out.innerHTML = '<div class="result-grid">' +
        stat("Delivered GB", gb.toFixed(1)) +
        stat("Bandwidth $", bwCost.toFixed(2)) +
        stat("Processing $", procCost.toFixed(2)) +
        stat("Total $", total.toFixed(2)) + "</div>";
    }
    $all("input", root).forEach(function (i) { i.addEventListener("input", run); });
    run();
  }

  /* 5. Protocol picker (HTTP/2 vs HTTP/3) ------------------- */
  function initProtocolPicker(root) {
    var out = $("[data-out]", root);
    function run() {
      var loss = num($("[data-in=loss]", root).value, 1);
      var mobile = $("[data-in=mobile]", root).checked;
      var udp = $("[data-in=udp]", root).checked;
      var score3 = loss * 2 + (mobile ? 6 : 0) + (udp ? 0 : 3);
      var rec = score3 >= 7 ? "Prefer HTTP/3 with HTTP/2 fallback"
                : score3 >= 4 ? "Enable both; negotiate per client"
                : "HTTP/2 is sufficient; keep HTTP/3 available";
      out.innerHTML = '<div class="result-grid">' +
        stat("Packet loss %", loss) +
        stat("Mobile share", mobile ? "high" : "low") +
        stat("UDP allowed", udp ? "yes" : "no") +
        '</div><p>' + esc(rec) + "</p>";
    }
    $all("input", root).forEach(function (i) { i.addEventListener("input", run); i.addEventListener("change", run); });
    run();
  }

  var REGISTRY = {
    "cold-start": initColdStart,
    "log-parser": initLogParser,
    "dns-global": initDnsGlobal,
    "image-cdn-cost": initImageCdnCost,
    "protocol-picker": initProtocolPicker
  };

  function boot() {
    Object.keys(REGISTRY).forEach(function (k) {
      var root = document.querySelector('[data-tool="' + k + '"]');
      if (root) { try { REGISTRY[k](root); } catch (e) { /* keep others alive */ } }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
