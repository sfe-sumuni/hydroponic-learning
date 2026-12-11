/* Enhancement layer — cinematic / crafted / animated / readable.
   Calm rules from the site header apply: no autoplay, no timers
   for the child, no flashing. Motion is user-started and stops
   under prefers-reduced-motion. If this file fails to load, the
   page still works exactly as before. */
(function () {
  "use strict";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduced) document.documentElement.classList.add("motion-ok");

  /* --- Reading progress (transform only, rAF-throttled) --- */
  var bar = document.createElement("div");
  bar.id = "read-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  var ticking = false;
  function progress() {
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    bar.style.transform = "scaleX(" + (max > 0 ? h.scrollTop / max : 0) + ")";
    ticking = false;
  }
  document.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(progress); }
  }, { passive: true });
  progress();

  /* --- Scroll reveal: add .reveal to the main blocks, show once --- */
  if ("IntersectionObserver" in window && !reduced) {
    var targets = document.querySelectorAll(
      "main h2, main figure, main .card, .start-grid .btn, .hero-cine-photo"
    );
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in-view"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    Array.prototype.forEach.call(targets, function (el, i) {
      el.classList.add("reveal");
      el.style.setProperty("--d", (Math.min(i % 4, 3) * 0.07) + "s");
      io.observe(el);
    });
  }

  /* --- Growth timeline: crossfade + "Watch it grow" play button --- */
  var wrap = document.querySelector(".growth-timeline");
  if (wrap) {
    var range = wrap.querySelector(".timeline-range");
    var img = wrap.querySelector(".timeline-img");
    if (img) {
      img.addEventListener("load", function () { img.classList.remove("fading"); });
      if (range) range.addEventListener("input", function () { img.classList.add("fading"); });
    }
    if (range && !reduced) {
      var days = [0, 3, 6, 9, 12, 15, 19, 23, 27, 30];
      var timer = null, idx = 0;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-primary growth-play";
      btn.setAttribute("aria-pressed", "false");
      btn.innerHTML = "Watch it grow<span class=\"ms\" lang=\"ms\">Tonton ia membesar</span>";
      wrap.insertBefore(btn, wrap.querySelector(".timeline-track-wrap"));
      function stop() {
        if (timer) { clearInterval(timer); timer = null; }
        btn.setAttribute("aria-pressed", "false");
        btn.firstChild.textContent = "Watch it grow";
        var ms = btn.querySelector(".ms"); if (ms) ms.textContent = "Tonton ia membesar";
      }
      function step() {
        if (idx >= days.length) { stop(); return; }
        range.value = String(days[idx]);
        range.dispatchEvent(new Event("input", { bubbles: true }));
        idx++;
      }
      btn.addEventListener("click", function () {
        if (timer) { stop(); return; }
        btn.setAttribute("aria-pressed", "true");
        btn.firstChild.textContent = "Stop<span class=\"ms\" lang=\"ms\">Berhenti</span>";
        var ms2 = btn.querySelector(".ms"); if (ms2) ms2.textContent = "Berhenti";
        if (Number(range.value) >= 30) idx = 0;
        step();
        timer = setInterval(step, 1600);
      });
      range.addEventListener("input", stop);
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) stop();
      });
    }
  }
})();
