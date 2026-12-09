/* ============================================================
   CDNCompare — main runtime (v19)
   Static site bootstrap: navigation, ads, Crisp chat, forms.
   Replace the CONFIG placeholders before launch.
   ============================================================ */
(function () {
  "use strict";

  /* ---------------------------- CONFIG (edit before launch) */
  var CONFIG = {
    // Google AdSense publisher id, e.g. "ca-pub-1234567890123456". Leave "" to show neutral placeholders.
    ADSENSE_PUB_ID: "ca-pub-XXXXXXXXXXXXXXXX",
    // Web3Forms access key from https://web3forms.com. Leave "" to fall back to mailto.
    WEB3FORMS_KEY: "YOUR_WEB3FORMS_KEY",
    // Optional Formspree endpoint, e.g. "https://formspree.io/f/abcdwxyz". Leave "" to ignore.
    FORMSPREE_ENDPOINT: "",
    // Crisp website id from https://app.crisp.chat. Leave "" and no chat loads.
    CRISP_WEBSITE_ID: "CRISP_WEBSITE_ID",
    // Fallback contact email used when no form provider is configured.
    CONTACT_EMAIL: "contact@cdncompare.com"
  };

  function ready(fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  }

  ready(function () {
    initNav();
    initYear();
    initAds();
    initForms();
    initCrisp();
  });

  /* ---------------------------- Mobile navigation */
  function initNav() {
    var toggle = document.querySelector(".nav-toggle");
    var links = document.querySelector(".nav-links");
    if (!toggle || !links) return;
    toggle.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      toggle.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    links.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        links.classList.remove("open");
        toggle.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* ---------------------------- Footer year */
  function initYear() {
    var el = document.querySelector("[data-year]");
    if (el) el.textContent = new Date().getFullYear();
  }

  /* ---------------------------- Google AdSense */
  function adsConfigured() {
    return /^ca-pub-\d{16}$/.test(CONFIG.ADSENSE_PUB_ID);
  }

  function initAds() {
    var slots = Array.prototype.slice.call(document.querySelectorAll(".ad-slot"));
    if (!slots.length) return;

    if (!adsConfigured()) {
      // Neutral placeholders keep layout stable before AdSense approval.
      slots.forEach(function (slot) {
        if (slot.classList.contains("direct-ad")) return; // direct slots have their own content
        slot.innerHTML = '<span class="ad-placeholder-label">Advertisement</span>';
        slot.classList.add("ad-placeholder");
      });
      return;
    }

    // Load the AdSense library once.
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CONFIG.ADSENSE_PUB_ID;
    script.crossOrigin = "anonymous";
    document.head.appendChild(script);

    // Turn every slot into an AdSense ins and queue it.
    window.adsbygoogle = window.adsbygoogle || [];
    slots.forEach(function (slot) {
      if (slot.classList.contains("direct-ad")) return;
      var ins = document.createElement("ins");
      ins.className = "adsbygoogle";
      ins.style.display = "block";
      ins.setAttribute("data-ad-client", CONFIG.ADSENSE_PUB_ID);
      ins.setAttribute("data-ad-slot", slot.getAttribute("data-ad-slot") || "");
      var fmt = slot.getAttribute("data-ad-format");
      if (fmt) ins.setAttribute("data-ad-format", fmt);
      if (fmt === "fluid") ins.setAttribute("data-full-width-responsive", "true");
      slot.innerHTML = "";
      slot.appendChild(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    });
  }

  /* ---------------------------- Crisp chat (site-wide) */
  function crispConfigured() {
    return CONFIG.CRISP_WEBSITE_ID && CONFIG.CRISP_WEBSITE_ID !== "CRISP_WEBSITE_ID";
  }

  function initCrisp() {
    if (!crispConfigured()) return;
    window.$crisp = [];
    window.CRISP_WEBSITE_ID = CONFIG.CRISP_WEBSITE_ID;
    var s = document.createElement("script");
    s.src = "https://client.crisp.chat/l.js";
    s.async = true;
    document.head.appendChild(s);
  }

  /* ---------------------------- Contact forms */
  function initForms() {
    var forms = Array.prototype.slice.call(document.querySelectorAll("[data-contact-form]"));
    forms.forEach(function (form) {
      var status = form.querySelector("[data-form-status]");
      var keyField = form.querySelector('input[name="access_key"]');

      // Prefer Web3Forms when a real key exists.
      if (CONFIG.WEB3FORMS_KEY && CONFIG.WEB3FORMS_KEY !== "YOUR_WEB3FORMS_KEY") {
        if (keyField) keyField.value = CONFIG.WEB3FORMS_KEY;
      } else if (CONFIG.FORMSPREE_ENDPOINT) {
        // Switch the form to Formspree and drop the Web3Forms hidden key.
        form.action = CONFIG.FORMSPREE_ENDPOINT;
        if (keyField) keyField.remove();
      } else {
        // No provider configured: mailto fallback so the message is never lost.
        form.addEventListener("submit", function (e) {
          e.preventDefault();
          var name = (form.querySelector('[name="name"]') || {}).value || "";
          var email = (form.querySelector('[name="email"]') || {}).value || "";
          var message = (form.querySelector('[name="message"]') || {}).value || "";
          var subject = "Message from " + (name || "website visitor");
          var body = "Name: " + name + "%0D%0AEmail: " + email + "%0D%0A%0D%0A" + encodeURIComponent(message);
          window.location.href = "mailto:" + CONFIG.CONTACT_EMAIL + "?subject=" +
            encodeURIComponent(subject) + "&body=" + body;
        });
        return;
      }

      // AJAX submit for Web3Forms / Formspree with inline status.
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var data = new FormData(form);
        var btn = form.querySelector("button[type=submit]");
        if (btn) btn.disabled = true;
        setStatus(status, "Sending…", "pending");
        fetch(form.action, { method: "POST", body: data, headers: { Accept: "application/json" } })
          .then(function (res) {
            return res.json().then(function (json) { return { ok: res.ok, json: json }; });
          })
          .then(function (r) {
            if (r.ok) {
              form.reset();
              setStatus(status, "Thanks — your message has been sent.", "ok");
            } else {
              setStatus(status, (r.json && r.json.errors ? r.json.errors.map(String).join(", ") : "Something went wrong. Please email us."), "err");
            }
          })
          .catch(function () {
            setStatus(status, "Network error. Please email " + CONFIG.CONTACT_EMAIL, "err");
          })
          .finally(function () { if (btn) btn.disabled = false; });
      });
    });
  }

  function setStatus(el, msg, kind) {
    if (!el) return;
    el.textContent = msg;
    el.className = "form-status " + (kind || "");
  }
})();
