/* Hydroponic Learning Site — interaction rules:
   - choices confirm, never score
   - one step at a time, no timers, no scores
   - hints help, they never mark anything wrong
   - ordering, feeling and task-board taps are stored nowhere
   - the only preferences kept on this device are language and
     read-aloud state; nothing is sent anywhere, no student data
   - without JavaScript every step stays visible, both languages
     show, and the buttons do nothing, so the printed copy and a
     broken script both fail safe. */

(function () {
  "use strict";

  var LANG_KEY = "hls-lang";
  var SVG_NS = "http://www.w3.org/2000/svg";

  /* ---------- Language: one language on screen at a time ---------- */

  function getLang() {
    try {
      return localStorage.getItem(LANG_KEY) === "my" ? "my" : "en";
    } catch (e) {
      return "en";
    }
  }

  function applyLang(lang) {
    var html = document.documentElement;
    html.classList.toggle("lang-my", lang === "my");
    html.classList.toggle("lang-en", lang !== "my");
    html.lang = lang === "my" ? "ms" : "en";
    var title = document.querySelector("title");
    if (title) {
      if (lang === "my" && title.dataset.titleMs) {
        title.textContent = title.dataset.titleMs;
      } else if (title.dataset.titleEn) {
        title.textContent = title.dataset.titleEn;
      }
    }
    document.querySelectorAll(".lang-toggle button").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String((btn.dataset.lang === "my") === (lang === "my")));
    });
  }

  function setLang(lang) {
    applyLang(lang);
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch (e) { /* private mode: the choice lasts this visit only */ }
  }

  /* Wrap English text only inside bilingual blocks:
     - EN mode hides the Malay lines (.ms)
     - MY mode hides the English (.en)
     Blocks with no Malay line (teacher notes, headings without a
     Malay pair) are left alone and stay readable in both modes. */
  function wrapEnglish() {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    var node;
    while ((node = walker.nextNode())) {
      var parent = node.parentNode;
      if (!parent || parent.nodeType !== 1) continue;
      if (parent.namespaceURI === SVG_NS) continue;
      var tag = parent.nodeName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "TITLE" ||
          tag === "TEXTAREA" || tag === "OPTION") continue;
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      if (parent.closest('[lang="ms"]')) continue;
      if (parent.closest(".en")) continue;
      if (parent.closest(".lang-toggle, .tts, .strip-btns, .page-nav, .card-viewer, .trouble-dialog")) continue;
      if (hasMsAncestor(parent)) nodes.push(node);
    }
    nodes.forEach(function (text) {
      var span = document.createElement("span");
      span.className = "en";
      text.parentNode.insertBefore(span, text);
      span.appendChild(text);
    });
  }

  function hasMsAncestor(el) {
    // Wrap English only when this text sits in a block that also carries a
    // Malay line. Walk up a few levels so nested inline markup is handled.
    var cur = el;
    for (var i = 0; i < 5 && cur && cur.nodeType === 1 && cur !== document.body; i++) {
      if (cur.querySelector && cur.querySelector('[lang="ms"]')) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  document.querySelectorAll(".lang-toggle button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      setLang(btn.dataset.lang === "my" ? "my" : "en");
    });
  });

  function currentLang() {
    return document.documentElement.classList.contains("lang-my") ? "my" : "en";
  }

  /* ---------- Feedback line: one language on screen, both in the DOM ---------- */
  function say(el, en, ms) {
    if (!el) return;
    var keepTts = Array.prototype.slice.call(el.querySelectorAll(".tts"));
    el.innerHTML = "";
    var enSpan = document.createElement("span");
    enSpan.className = "en";
    enSpan.textContent = en;
    el.appendChild(enSpan);
    if (ms) {
      var msSpan = document.createElement("span");
      msSpan.className = "ms";
      msSpan.setAttribute("lang", "ms");
      msSpan.textContent = ms;
      el.appendChild(document.createTextNode(" "));
      el.appendChild(msSpan);
    }
    keepTts.forEach(function (pill) { el.appendChild(pill); });
  }

  /* ---------- Read aloud: one play/stop pill per text part ---------- */

  var speechOK = "speechSynthesis" in window;
  var currentBtn = null;
  var currentUtterance = null;

  var TTS_TARGETS = "h1, .lede, .big-text, .step-say, .hint, .vocab, " +
                    "figcaption, .what, .viewer-cap";

  function blockText(el, lang) {
    if (lang === "my") {
      var parts = Array.prototype.slice.call(el.querySelectorAll('[lang="ms"]')).filter(function (n) {
        return !n.closest("[hidden]") && !n.closest(".tts") && n.textContent.trim();
      }).map(function (n) { return n.textContent.trim(); });
      if (parts.length) return parts.join(" ").replace(/\s+/g, " ").trim();
    }
    var clone = el.cloneNode(true);
    clone.querySelectorAll("[hidden], .ms, [lang='ms'], .tts, .tts-holder, .tts-answer-holder").forEach(function (x) {
      x.parentNode.removeChild(x);
    });
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function pickVoice(lang) {
    var voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    var starts = lang === "my" ? ["ms", "id"] : ["en"];
    var preferred = lang === "my" ? ["ms-my", "ms_my", "id-id", "id_id", "ms", "id"] : ["en-my", "en_my", "en-gb", "en_gb", "en-us", "en_us", "en"];
    for (var p = 0; p < preferred.length; p++) {
      for (var j = 0; j < voices.length; j++) {
        var code = (voices[j].lang || "").toLowerCase().replace('_','-');
        if (code === preferred[p] || code.indexOf(preferred[p]) === 0) return voices[j];
      }
    }
    for (var i = 0; i < starts.length; i++) {
      for (var k = 0; k < voices.length; k++) {
        var code2 = (voices[k].lang || "").toLowerCase();
        if (code2.indexOf(starts[i]) === 0) return voices[k];
      }
    }
    return null;
  }

  function setBtnLabel(btn, playing) {
    var en = btn.querySelector(".tts-en");
    var ms = btn.querySelector(".tts-ms");
    if (en) en.textContent = playing ? "Stop" : "Read";
    if (ms) ms.textContent = playing ? "Henti" : "Baca";
    btn.classList.toggle("is-playing", playing);
    btn.setAttribute("aria-pressed", String(playing));
  }

  var currentReadingEl = null;

  function stopSpeak() {
    if (speechOK) window.speechSynthesis.cancel();
    if (currentBtn) setBtnLabel(currentBtn, false);
    if (currentReadingEl) currentReadingEl.classList.remove("is-reading");
    currentBtn = null;
    currentUtterance = null;
    currentReadingEl = null;
  }

  /* Click the text itself: speak that part, in the chosen language. */
  function speakDirect(el, en, ms) {
    if (!speechOK || !el) return;
    var text = currentLang() === "my" && ms ? ms : en;
    if (!text) return;
    if (currentUtterance && currentReadingEl === el) {
      stopSpeak();
      return;
    }
    stopSpeak();
    var utterance = new SpeechSynthesisUtterance(text);
    var voice = pickVoice(currentLang());
    if (voice) utterance.voice = voice;
    utterance.lang = currentLang() === "my" ? "ms-MY" : "en-US";
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.volume = 0.9;
    utterance.onend = function () { if (currentUtterance === utterance) stopSpeak(); };
    utterance.onerror = function () { if (currentUtterance === utterance) stopSpeak(); };
    currentUtterance = utterance;
    currentReadingEl = el;
    el.classList.add("is-reading");
    window.speechSynthesis.speak(utterance);
  }

  document.querySelectorAll(".tap-read").forEach(function (el) {
    if (el.classList.contains("trouble-card")) return;
    el.addEventListener("click", function () {
      speakDirect(el, el.dataset.readEn || blockText(el, "en"), el.dataset.readMs || "");
    });
  });

  function speakBlock(btn, target, lang) {
    var text = blockText(target, lang);
    if (!text) return;
    stopSpeak();
    var utterance = new SpeechSynthesisUtterance(text);
    var voice = pickVoice(lang);
    if (voice) utterance.voice = voice;
    utterance.lang = lang === "my" ? "ms-MY" : "en-US";
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.volume = 0.9;
    utterance.onend = function () {
      if (currentUtterance === utterance) stopSpeak();
    };
    utterance.onerror = function () {
      if (currentUtterance === utterance) stopSpeak();
    };
    currentBtn = btn;
    currentUtterance = utterance;
    setBtnLabel(btn, true);
    window.speechSynthesis.speak(utterance);
  }

  function createTtsButton(target) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tts";
    btn.setAttribute("aria-pressed", "false");
    btn.innerHTML =
      '<svg class="icon" aria-hidden="true"><use href="#i-sound"></use></svg>' +
      '<span class="tts-en en">Read</span>' +
      '<span class="tts-ms ms" lang="ms">Baca</span>';
    btn.setAttribute("aria-label", "Read this section aloud");
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (currentBtn === btn) {
        stopSpeak();
        return;
      }
      speakBlock(btn, target, currentLang());
    });
    return btn;
  }

  if (speechOK) {
    // Voices load asynchronously in some browsers.
    window.speechSynthesis.getVoices();
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", function () {
        window.speechSynthesis.getVoices();
      });
    }

    // One read button per section, placed at the end of its text.
    var main = document.querySelector("main");
    if (main) {
      var h1 = main.querySelector("h1");
      var introNodes = [];
      if (h1) {
        introNodes.push(h1);
        var sib = h1.nextElementSibling;
        while (sib && !sib.matches(".card, .card-group, .lesson, section, .board-tabs, .system-switch, figure, .teacher")) {
          introNodes.push(sib);
          sib = sib.nextElementSibling;
        }
      }
      if (introNodes.length) {
        var holder = document.createElement("div");
        holder.hidden = true;
        introNodes.forEach(function (n) {
          n.setAttribute("data-read-section", "");
          var c = n.cloneNode(true);
          c.querySelectorAll(".tts").forEach(function (x) { x.parentNode.removeChild(x); });
          holder.appendChild(c);
        });
        document.body.appendChild(holder);
        var host = introNodes[introNodes.length - 1];
        host.appendChild(createTtsButton(holder));
      }
    }

    var SECTION_SELECTORS =
      "main > .card, main > .card-group, main > .lesson > .step, " +
      "main > figure, main > .teacher, main > details.teacher-note, main > .board-stage";
    document.querySelectorAll(SECTION_SELECTORS).forEach(function (section) {
      if (section.querySelector(".card, .card-group, .step, .board-stage")) return;
      if (section.hasAttribute("data-split-read")) return;
      if (section.hasAttribute("data-answer-read")) return;
      if (section.querySelector(".tts")) return;
      section.setAttribute("data-read-section", "");
      var target = section.querySelector(".teacher-note-body") || section;
      if (target !== section) target.setAttribute("data-read-section", "");
      var host = (section.matches("details.teacher-note") && section.querySelector("summary")) ? section.querySelector("summary") : target;
      host.appendChild(createTtsButton(target));
    });

    // Small pills remain only where there is no section button.
    document.querySelectorAll(TTS_TARGETS).forEach(function (target) {
      if (target.closest(".teacher")) return;
      if (target.closest("[data-read-section]")) return;
      target.appendChild(createTtsButton(target));
    });
  }

  /* ---- Picture choices: one pick, gentle confirmation ---- */
  document.querySelectorAll("[data-choices]").forEach(function (group) {
    var msg = group.parentElement.querySelector(".choice-msg");
    var thanks = group.dataset.thanks;
    var thanksMs = group.dataset.thanksMs;
    group.querySelectorAll(".choice").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var alreadyChosen = group.querySelector('.choice[aria-pressed="true"]');
        var changed = alreadyChosen && alreadyChosen !== btn;
        group.querySelectorAll(".choice").forEach(function (other) {
          other.setAttribute("aria-pressed", "false");
        });
        btn.setAttribute("aria-pressed", "true");
        if (thanks) {
          say(msg, thanks, thanksMs);
          return;
        }
        var en = "You chose: " + btn.dataset.label + ".";
        var ms = "Awak pilih: " + ((btn.querySelector(".ms") || {}).textContent || "") + ".";
        if (changed) {
          // Effort-based praise: changing your mind is part of learning.
          en += " You can change your choice any time.";
          ms += " Awak boleh tukar pilihan bila-bila masa.";
        }
        say(msg, en, ms);
      });
    });
  });

  /* ---- Hints: show a gentle hint, never a mark ---- */
  document.querySelectorAll("[data-hint]").forEach(function (btn) {
    var panelId = btn.getAttribute("aria-controls");
    var panel = panelId ? document.getElementById(panelId) : null;
    if (!panel) return;
    var label = btn.querySelector("[data-hint-label]");
    var labelMs = btn.querySelector("[data-hint-label-ms]");
    btn.addEventListener("click", function () {
      var open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", open ? "false" : "true");
      panel.hidden = open;
      if (label) label.textContent = open ? "Show a hint" : "Hide the hint";
      if (labelMs) labelMs.textContent = open ? "Tunjuk petunjuk" : "Sembunyi petunjuk";
    });
  });

  /* ---- Put the steps in order: tap in sequence, gentle retry ---- */
  document.querySelectorAll("[data-order]").forEach(function (block) {
    var buttons = block.querySelectorAll("[data-order-val]");
    var msg = block.querySelector(".order-msg");
    var reset = block.querySelector("[data-order-reset]");
    var total = buttons.length;
    var expected = 1;

    function markDone(btn) {
      btn.classList.add("is-done");
      btn.setAttribute("aria-pressed", "true");
      btn.disabled = true;
    }

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.disabled) return;
        if (Number(btn.dataset.orderVal) === expected) {
          markDone(btn);
          expected += 1;
          if (expected > total) {
            say(
              msg,
              "You put the steps in order. Well done.",
              "Awak susun langkah mengikut urutan dengan betul. Syabas."
            );
            if (reset) reset.hidden = false;
          } else if (expected === total) {
            say(msg, "Good. Now the last step.", "Bagus. Sekarang langkah terakhir.");
          } else {
            say(msg, "Good. Now the next step.", "Bagus. Sekarang langkah seterusnya.");
          }
        } else {
          // Same tone as the portal's "Try again" — never "wrong".
          say(
            msg,
            "Almost. Try that step one more time.",
            "Hampir betul. Cuba langkah itu sekali lagi."
          );
        }
      });
    });

    if (reset) {
      reset.addEventListener("click", function () {
        expected = 1;
        buttons.forEach(function (btn) {
          btn.disabled = false;
          btn.classList.remove("is-done");
          btn.setAttribute("aria-pressed", "false");
        });
        say(msg, "", "");
        reset.hidden = true;
      });
    }
  });

  /* ---- Lesson steps: show one at a time ---- */
  document.querySelectorAll("[data-lesson]").forEach(function (lesson) {
    var steps = Array.prototype.slice.call(lesson.querySelectorAll(".step"));
    var prevs = lesson.querySelectorAll("[data-prev]");
    var nexts = lesson.querySelectorAll("[data-next]");
    var counter = lesson.querySelector("[data-step-count]");
    var dots = lesson.querySelectorAll(".dots li");
    var index = 0;
    var firstRender = true;

    function render() {
      steps.forEach(function (step, i) {
        step.classList.toggle("is-active", i === index);
      });
      dots.forEach(function (dot, i) {
        dot.classList.toggle("is-current", i === index);
        dot.classList.toggle("is-done", i < index);
      });
      if (counter) {
        say(
          counter,
          "Step " + (index + 1) + " of " + steps.length,
          "Langkah " + (index + 1) + " daripada " + steps.length
        );
      }
      // Every step has its own Back / Next button. Keep them all in sync.
      prevs.forEach(function (btn) {
        btn.disabled = index === 0;
      });
      nexts.forEach(function (btn) {
        // The last step carries its own "Go to Plant Check-in" button.
        btn.hidden = index === steps.length - 1;
      });

      // On load, keep the goal and materials visible. Only move the page
      // when the learner actually changes step.
      if (firstRender) {
        firstRender = false;
        return;
      }

      var heading = steps[index].querySelector("h2");
      if (heading) {
        heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      }
      lesson.scrollIntoView({ block: "start", behavior: "auto" });
    }

    prevs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (index > 0) {
          index -= 1;
          render();
        }
      });
    });
    nexts.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (index < steps.length - 1) {
          index += 1;
          render();
        } else if (btn.dataset.href) {
          window.location.href = btn.dataset.href;
        }
      });
    });

    render();
  });
  /* ---- Visual markers: make notes and the choice strip unmistakable ---- */
  document.querySelectorAll(".strip").forEach(function (strip) {
    if (strip.querySelector(".strip-kicker")) return;
    var kicker = document.createElement("div");
    kicker.className = "strip-kicker";
    kicker.innerHTML =
      '<svg class="icon" aria-hidden="true"><use href="#i-person"></use></svg>' +
      '<span>For you<span class="ms" lang="ms">Untuk awak</span></span>';
    strip.insertBefore(kicker, strip.firstChild);
  });

  document.querySelectorAll(".callout, .hint").forEach(function (note) {
    if (note.querySelector(".note-icon")) return;
    var icon = document.createElement("span");
    icon.className = "note-icon";
    icon.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-person"></use></svg>';
    note.insertBefore(icon, note.firstChild);
  });
  /* ---- Choice strip: help, break, watch, my turn, finished ----
     The five messages are the same on every page, so the Malay
     pair lives here instead of in every button. */
  var STRIP_MSGS = {
    "Help is coming. An adult will help you.":
      "Bantuan akan sampai. Orang dewasa akan membantu awak.",
    "Take a break. You can come back later.":
      "Berehat seketika. Awak boleh kembali kemudian.",
    "You can watch. Watching is part of the activity.":
      "Awak boleh memerhati. Memerhati sebahagian daripada aktiviti.",
    "Your turn. Try a step if you want.":
      "Giliran awak. Cuba satu langkah jika mahu.",
    "Finished. We tidy up and wash our hands.":
      "Selesai. Kita kemas dan basuh tangan."
  };

  var stripMsg = document.querySelector(".strip-msg");
  var stripButtons = document.querySelectorAll(".strip-btns button");

  stripButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var alreadyOn = btn.classList.contains("is-on");
      stripButtons.forEach(function (other) {
        other.classList.remove("is-on");
      });
      if (alreadyOn) {
        if (stripMsg) say(stripMsg, "", "");
        return;
      }
      btn.classList.add("is-on");
      say(stripMsg, btn.dataset.msg, STRIP_MSGS[btn.dataset.msg] || "");
    });
  });

  /* ---- Kratky / NFT switch: choose a system, not a level ---- */
  document.querySelectorAll(".system-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      var system = tab.dataset.system;
      document.querySelectorAll(".system-tab").forEach(function (other) {
        other.setAttribute("aria-pressed", String(other === tab));
      });
      document.querySelectorAll("[data-system-panel]").forEach(function (panel) {
        panel.hidden = panel.dataset.systemPanel !== system;
      });
      var viewer = document.getElementById("card-viewer");
      if (viewer) viewer.hidden = true;
    });
  });
  /* ---- Visual task board: five stages, tap cards, nothing stored ---- */
  document.querySelectorAll("[data-board]").forEach(function (board) {
    var tabs = Array.prototype.slice.call(board.querySelectorAll(".board-tab"));
    var stages = Array.prototype.slice.call(board.querySelectorAll(".board-stage"));

    function showStage(index) {
      tabs.forEach(function (tab, i) {
        tab.setAttribute("aria-pressed", String(i === index));
      });
      stages.forEach(function (stage, i) {
        stage.hidden = i !== index;
      });
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () {
        showStage(i);
      });
    });

    stages.forEach(function (stage) {
      var cards = Array.prototype.slice.call(stage.querySelectorAll(".task-card"));
      var done = stage.querySelector(".board-done");

      function refresh() {
        if (!done) return;
        var allDone = cards.length > 0 && cards.every(function (card) {
          return card.classList.contains("is-done");
        });
        done.hidden = !allDone;
      }

      cards.forEach(function (card) {
        card.addEventListener("click", function () {
          var on = card.classList.toggle("is-done");
          card.setAttribute("aria-pressed", String(on));
          refresh();
        });
      });

      refresh();
    });

    if (stages.length) showStage(0);
  });

  /* ---- Flash cards: gallery, tap to open the viewer, arrows to move ---- */
  (function viewer() {
    var panel = document.getElementById("card-viewer");
    if (!panel) return;
    function visibleThumbs() {
      return Array.prototype.slice.call(document.querySelectorAll(".card-thumb")).filter(function (t) {
        var panel = t.closest("[data-system-panel]");
        return !panel || !panel.hidden;
      });
    }
    var thumbs = visibleThumbs();
    if (!thumbs.length) return;

    var img = panel.querySelector(".viewer-img");
    var cap = panel.querySelector(".viewer-cap");
    var closeBtn = panel.querySelector(".viewer-close");
    var prevBtn = panel.querySelector("[data-viewer-prev]");
    var nextBtn = panel.querySelector("[data-viewer-next]");
    var index = 0;
    var opener = null;

    function render() {
      var thumb = thumbs[index];
      var source = thumb.querySelector("img");
      if (img && source) {
        img.src = source.getAttribute("src");
        img.alt = source.alt || "";
      }
      if (cap) {
        var en = thumb.dataset.capEn || "";
        var ms = thumb.dataset.capMs || "";
        say(cap, en, ms);
      }
    }

    function open(thumb) {
      thumbs = visibleThumbs();
      index = Math.max(0, thumbs.indexOf(thumb));
      opener = thumb || thumbs[0];
      render();
      panel.hidden = false;
      if (closeBtn) closeBtn.focus();
    }

    function close() {
      panel.hidden = true;
      if (opener) opener.focus();
    }

    function move(step) {
      thumbs = visibleThumbs();
      index = (index + step + thumbs.length) % thumbs.length;
      opener = thumbs[index];
      render();
    }

    Array.prototype.slice.call(document.querySelectorAll(".card-thumb")).forEach(function (thumb) {
      thumb.addEventListener("click", function () {
        open(thumb);
      });
    });

    if (closeBtn) closeBtn.addEventListener("click", close);
    if (prevBtn) prevBtn.addEventListener("click", function () { move(-1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { move(1); });

    panel.addEventListener("click", function (event) {
      if (event.target === panel) close();
    });

    document.addEventListener("keydown", function (event) {
      if (panel.hidden) return;
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    });
  })();

  /* Paper carries the full teacher notes even when the on-screen drawer
     was closed. Restore the drawer state after printing. */
  var openedForPrint = [];
  var stagesForPrint = [];
  window.addEventListener("beforeprint", function () {
    openedForPrint = Array.prototype.slice.call(document.querySelectorAll("details.teacher, details.fund-fold"));
    openedForPrint.forEach(function (d) {
      d.dataset.wasOpen = d.open ? "1" : "";
      d.open = true;
    });
    // Paper shows every stage of the chosen system, not just the open tab.
    stagesForPrint = Array.prototype.slice.call(document.querySelectorAll(".board-stage[hidden]"));
    stagesForPrint.forEach(function (s) { s.hidden = false; });
  });
  window.addEventListener("afterprint", function () {
    openedForPrint.forEach(function (d) {
      d.open = d.dataset.wasOpen === "1";
    });
    stagesForPrint.forEach(function (s) { s.hidden = true; });
    openedForPrint = [];
    stagesForPrint = [];
  });
  /* ---- Troubleshoot tiles: open what / effect / fix, then read once ---- */
  (function troubleDetail() {
    var panel = document.getElementById("trouble-detail");
    if (!panel) return;
    var cards = Array.prototype.slice.call(document.querySelectorAll(".trouble-card"));
    if (!cards.length) return;
    var title = panel.querySelector(".detail-title");
    var rows = Array.prototype.slice.call(panel.querySelectorAll(".detail-row"));
    var body = panel.querySelector(".detail-body");
    var closeBtn = panel.querySelector(".viewer-close");
    var detailImg = panel.querySelector(".detail-img");
    var opener = null;
    var readBtn = null;

    function fill(row, en, ms) {
      var p = row.querySelector(".detail-text");
      if (p) say(p, en, ms);
    }

    function fillImg(row, src, alt) {
      if (!row) return;
      var im = row.querySelector(".detail-row-img");
      if (!im) return;
      if (src) {
        im.src = src;
        im.alt = alt || "";
        im.hidden = false;
        row.classList.add("has-img");
      } else {
        im.hidden = true;
        im.removeAttribute("src");
        row.classList.remove("has-img");
      }
    }

    function open(card) {
      opener = card;
      var hasParts = !!(card.dataset.imgWhat || card.dataset.imgEffect || card.dataset.imgFix);
      if (detailImg) {
        detailImg.hidden = !card.dataset.img || hasParts;
        if (card.dataset.img && !hasParts) {
          detailImg.src = card.dataset.img;
          detailImg.alt = card.querySelector("img") ? card.querySelector("img").alt : "";
        }
      }
      if (title) say(title, card.dataset.detailWhatEn || "", card.dataset.detailWhatMs || "");
      if (rows[0]) fill(rows[0], card.dataset.detailWhatEn || "", card.dataset.detailWhatMs || "");
      if (rows[1]) fill(rows[1], card.dataset.detailEffectEn || "", card.dataset.detailEffectMs || "");
      if (rows[2]) fill(rows[2], card.dataset.detailFixEn || "", card.dataset.detailFixMs || "");
      if (rows[3]) { fill(rows[3], card.dataset.detailCareEn || "", card.dataset.detailCareMs || ""); rows[3].hidden = !card.dataset.detailCareEn; }
      var altText = card.querySelector("img") ? card.querySelector("img").alt : "";
      if (rows[0]) fillImg(rows[0], card.dataset.imgWhat || "", altText);
      if (rows[1]) fillImg(rows[1], card.dataset.imgEffect || "", altText);
      if (rows[2]) fillImg(rows[2], card.dataset.imgFix || "", altText);
      if (rows[3]) fillImg(rows[3], "", "");
      if (body && !readBtn) {
        readBtn = createTtsButton(body);
        body.appendChild(readBtn);
      }
      panel.hidden = false;
      if (closeBtn) closeBtn.focus();
      if (readBtn) readBtn.click();
    }

    function close() {
      stopSpeak();
      panel.hidden = true;
      if (opener) opener.focus();
    }

    cards.forEach(function (card) {
      card.addEventListener("click", function () { open(card); });
    });
    if (closeBtn) closeBtn.addEventListener("click", close);
    panel.addEventListener("click", function (event) {
      if (event.target === panel) close();
    });
    document.addEventListener("keydown", function (event) {
      if (!panel.hidden && event.key === "Escape") close();
    });
  })();
  /* ---- Check-in: Read says the question and the chosen answer only ---- */
  (function answerOnlyRead() {
    var cards = document.querySelectorAll("[data-answer-read]");
    if (!cards.length) return;
    Array.prototype.slice.call(cards).forEach(function (card) {
      var group = card.querySelector("[data-choices]");
      var h2 = card.querySelector("h2");
      if (!h2) return;
      var msNode = h2.querySelector('.ms');
      var enCopy = h2.cloneNode(true);
      enCopy.querySelectorAll('.ms').forEach(function (x) { x.parentNode.removeChild(x); });
      var qEn = (enCopy.textContent || "").replace(/\s+/g, " ").trim();
      var qMs = msNode ? msNode.textContent.replace(/\s+/g, " ").trim() : "";

      var holder = document.createElement("div");
      holder.className = "tts-answer-holder";
      say(holder, qEn, qMs);
      document.body.appendChild(holder);
      card.appendChild(createTtsButton(holder));

      if (!group) return;
      group.addEventListener("click", function (event) {
        var btn = event.target.closest(".choice");
        if (!btn || !group.contains(btn)) return;
        var labelEn = btn.dataset.label || "";
        var msEl = btn.querySelector(".ms");
        var labelMs = msEl ? msEl.textContent.replace(/\s+/g, " ").trim() : "";
        say(holder,
          qEn + (labelEn ? " You chose: " + labelEn + "." : ""),
          qMs + (labelMs ? " Awak pilih: " + labelMs + "." : ""));
      });
    });
  })();
  /* ---- Growth timeline: move the line, change the picture and the words ---- */
  (function growthTimeline() {
    var wrap = document.querySelector(".growth-timeline");
    if (!wrap) return;
    var stages = [
      { day: 0,  src: "assets/img/growth/day-00.png", alt: "A germinated seed on a wet sponge with two small leaves.",
        en: "Day 0. The seed has germinated on a wet sponge. Two small leaves are open. Keep the sponge wet.",
        ms: "Hari 0. Benih telah bercambah di atas span basah. Dua daun kecil terbuka. Pastikan span sentiasa basah." },
      { day: 3,  src: "assets/img/growth/day-03.png", alt: "A small sprout with two leaves in a net pot.",
        en: "Day 3. A tiny sprout comes out. Give it light.",
        ms: "Hari 3. Tunas kecil keluar. Beri ia cahaya." },
      { day: 6,  src: "assets/img/growth/day-06.png", alt: "A small seedling with two leaves on a sponge.",
        en: "Day 6. Two small leaves open. The roots start to grow.",
        ms: "Hari 6. Dua daun kecil terbuka. Akar mula tumbuh." },
      { day: 9,  src: "assets/img/growth/day-09.png", alt: "A seedling with four leaves and short roots.",
        en: "Day 9. More leaves grow. The roots reach the water.",
        ms: "Hari 9. Lebih banyak daun tumbuh. Akar sampai ke air." },
      { day: 12, src: "assets/img/growth/day-12.png", alt: "A young pak choi plant with long white roots in the water.",
        en: "Day 12. The young plant stands up. Check the water level.",
        ms: "Hari 12. Pokok muda berdiri tegak. Semak paras air." },
      { day: 15, src: "assets/img/growth/day-15.png", alt: "A young plant with wider leaves and longer roots.",
        en: "Day 15. The leaves are wider. The roots are long and white.",
        ms: "Hari 15. Daun lebih lebar. Akar panjang dan putih." },
      { day: 19, src: "assets/img/growth/day-19.png", alt: "A pak choi plant filling the net pot with many roots.",
        en: "Day 19. The plant fills the net pot. Keep the water clean.",
        ms: "Hari 19. Pokok memenuhi net pot. Pastikan air bersih." },
      { day: 23, src: "assets/img/growth/day-23.png", alt: "A pak choi plant with leaves curving inwards.",
        en: "Day 23. The leaves curve in. The plant is growing strong.",
        ms: "Hari 23. Daun melengkung ke dalam. Pokok tumbuh sihat." },
      { day: 27, src: "assets/img/growth/day-27.png", alt: "A near-mature pak choi plant with a firm centre.",
        en: "Day 27. The plant is almost ready. Look at the leaf colour.",
        ms: "Hari 27. Pokok hampir sedia. Lihat warna daun." },
      { day: 30, src: "assets/img/growth/day-30.png", alt: "A mature pak choi plant ready to harvest.",
        en: "Day 30. The plant is ready to harvest. Harvest with an adult.",
        ms: "Hari 30. Pokok sedia dituai. Tuai bersama orang dewasa." }
    ];
    var range = wrap.querySelector(".timeline-range");
    var img = wrap.querySelector(".timeline-img");
    var text = wrap.querySelector(".timeline-text");


    function nearest(day) {
      var best = stages[0];
      var gap = 999;
      for (var i = 0; i < stages.length; i++) {
        var d = Math.abs(stages[i].day - day);
        if (d < gap) { gap = d; best = stages[i]; }
      }
      return best;
    }

    function show(day) {
      var s = nearest(day);
      if (img) { img.src = s.src; img.alt = s.alt; }
      if (text) say(text, s.en, s.ms);
    }

    if (range) range.addEventListener("input", function () { stopSpeak(); show(Number(range.value)); });
    show(0);
  })();
  /* ---- Seedling growth card: one Read above the timeline, one inside it ---- */
  (function splitGrowthRead() {
    var wrap = document.querySelector(".growth-timeline");
    if (!wrap) return;
    var card = wrap.closest(".card");
    if (!card || !card.hasAttribute("data-split-read")) return;
    card.setAttribute("data-read-section", "");

    var holder = document.createElement("div");
    holder.className = "tts-holder";
    holder.setAttribute("aria-hidden", "true");
    Array.prototype.slice.call(card.children).forEach(function (node) {
      if (node === wrap || node.classList.contains("tts")) return;
      var copy = node.cloneNode(true);
      copy.querySelectorAll(".tts").forEach(function (x) { x.parentNode.removeChild(x); });
      holder.appendChild(copy);
    });
    document.body.appendChild(holder);

    var upperBtn = createTtsButton(holder);
    card.insertBefore(upperBtn, wrap);

    var text = wrap.querySelector(".timeline-text");
    if (text) text.appendChild(createTtsButton(text));
  })();
  /* ---------- About: what this site is and who it suits ----------
     The panel is for the adult, not a lesson step. The wording lives
     here once and is injected on every page, so the 11 pages cannot
     drift apart. Short lines only, one Read pill, nothing stored. */
  (function aboutPanel() {
    var head = document.querySelector(".head-row");
    if (!head || document.getElementById("about-dialog")) return;

    var NEED = [
      ["i-person", "Age", "Umur",
        "8 to 18 years. Younger children work with an adult.",
        "8 hingga 18 tahun. Kanak-kanak lebih muda dibimbing orang dewasa."],
      ["i-help", "Support level", "Tahap sokongan",
        "All levels. More help or less help both work.",
        "Semua tahap. Banyak atau sedikit bantuan, kedua-duanya sesuai."],
      ["i-sound", "Talking", "Pertuturan",
        "Speaking, not speaking, or sign only. No speech is needed.",
        "Bercakap, tidak bercakap, atau hanya isyarat. Tiada pertuturan diperlukan."],
      ["i-hello", "Sign only", "Bahasa isyarat sahaja",
        "Bring an adult who signs.",
        "Bawa orang dewasa yang boleh menggunakan bahasa isyarat."],
      ["i-eye", "With others", "Bersama orang lain",
        "One child with one adult at the screen. Watching counts.",
        "Seorang kanak-kanak dengan seorang dewasa di hadapan skrin. Memerhati juga dikira."],
      ["i-water", "Sensory", "Sensori",
        "Calm pictures, no flashing. Kratky is silent. The NFT pages show a pump, so start with Kratky if sound is hard.",
        "Gambar tenang, tiada kilat. Kratky senyap. Halaman NFT menunjukkan pam, jadi mula dengan Kratky jika bunyi mengganggu."],
      ["i-book", "Reading", "Membaca",
        "No reading needed. Pictures and a voice that reads aloud.",
        "Tiada bacaan diperlukan. Gambar dan suara yang membaca kuat."]
    ];

    var PRACTISE = [
      ["Learn the order of a real job: look, watch, try, finish.",
        "Belajar urutan kerja sebenar: lihat, tonton, cuba, selesai."],
      ["Practise choosing, waiting, and asking for a break.",
        "Berlatih memilih, menunggu dan meminta rehat."],
      ["Build plant-care and hand-washing habits.",
        "Membina tabiat menjaga tanaman dan membasuh tangan."],
      ["A first step toward work with real plants.",
        "Langkah pertama ke arah kerja dengan tumbuhan sebenar."]
    ];

    var NOTE = [
      ["A teaching aid, not therapy. No cure is claimed.",
        "Alat bantu mengajar, bukan terapi. Tiada dakwaan menyembuhkan."],
      ["No scores, records or timers are kept.",
        "Tiada markah, rekod atau pemasa disimpan."],
      ["An adult handles nutrients, pumps and tools.",
        "Orang dewasa mengendalikan nutrien, pam dan alat."]
    ];

    function bi(en, ms) {
      return '<span class="en">' + en + '</span>' +
             '<span class="ms" lang="ms">' + ms + '</span>';
    }

    function icon(name) {
      return '<svg class="icon" aria-hidden="true"><use href="#' + name + '"></use></svg>';
    }

    function row(item) {
      return '<div class="about-row">' + icon(item[0]) +
        '<p><strong>' + bi(item[1], item[2]) + '</strong>' +
        bi(item[3], item[4]) + '</p></div>';
    }

    function checkRow(pair) {
      return '<div class="about-row">' + icon("i-check") +
        '<p>' + bi(pair[0], pair[1]) + '</p></div>';
    }

    var body = document.createElement("div");
    body.className = "about-body";
    body.innerHTML =
      '<h2 id="about-title" class="about-title">' + bi("About this site", "Tentang laman ini") + '</h2>' +
      '<p class="about-lead">' +
        bi("A calm, offline learning site for autistic children and students, with any level of support.",
           "Laman pembelajaran yang tenang dan luar talian untuk kanak-kanak dan pelajar autisme, dengan mana-mana tahap sokongan.") +
      '</p>' +
      '<div class="about-group"><h3>' + bi("Who it is for", "Untuk siapa") + '</h3>' +
        NEED.map(row).join("") +
      '</div>' +
      '<div class="about-group"><h3>' + bi("How it can help", "Bagaimana ia membantu") + '</h3>' +
        PRACTISE.map(checkRow).join("") +
      '</div>' +
      '<div class="about-group about-note"><h3>' + bi("Note", "Nota") + '</h3>' +
        NOTE.map(checkRow).join("") +
      '</div>';

    var panel = document.createElement("div");
    panel.className = "viewer-panel about-panel";

    var overlay = document.createElement("div");
    overlay.className = "viewer about-viewer no-print";
    overlay.id = "about-dialog";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "about-title");
    overlay.hidden = true;

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "viewer-close about-close";
    closeBtn.innerHTML = '<span class="en">Close</span> <span class="ms" lang="ms">Tutup</span>';
    closeBtn.addEventListener("click", close);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "about-btn";
    btn.id = "about-open";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-controls", "about-dialog");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = icon("i-help") +
      '<span class="about-label">' + bi("About", "Tentang") + '</span>';
    btn.addEventListener("click", open);

    function open() {
      stopSpeak();
      overlay.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      closeBtn.focus();
    }

    function close() {
      stopSpeak();
      overlay.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      btn.focus();
    }

    body.appendChild(createTtsButton(body));
    panel.appendChild(closeBtn);
    panel.appendChild(body);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    var toggle = head.querySelector(".lang-toggle");
    if (toggle) toggle.insertAdjacentElement("afterend", btn);
    else head.appendChild(btn);

    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) close();
    });
    document.addEventListener("keydown", function (event) {
      if (!overlay.hidden && event.key === "Escape") {
        event.preventDefault();
        close();
      }
    });
  })();
  /* ---------- Boot: language first, then mark the English ---------- */
  var titleEl = document.querySelector("title");
  if (titleEl && !titleEl.dataset.titleEn) titleEl.dataset.titleEn = titleEl.textContent;
  applyLang(getLang());
  wrapEnglish();
})();
