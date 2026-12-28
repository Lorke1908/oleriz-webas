/* Behaviour and motion for every page. Uses GSAP, ScrollTrigger and SplitText
   from vendor/. Scrolling itself is the browser's own, so it stays smooth even
   while the page is busy. The page is complete without any of this: each scene
   adds its own starting state, so nothing is hidden if a script fails. */
(function () {
  "use strict";

  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  /* ---- Things that work without any animation library ---- */
  var toggle = $(".menu-toggle");
  var nav = $("#siteNav");

  function setMenu(open) {
    root.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.addEventListener("click", function () { setMenu(!root.classList.contains("menu-open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && root.classList.contains("menu-open")) { setMenu(false); toggle.focus(); }
  });
  $(".site-header > .btn").addEventListener("click", function () { setMenu(false); });

  /* The header gathers into one bar once the page moves, and a marker slides to the
     link for whichever section is being read. After a click it goes straight to the
     destination, without stopping at the sections passed on the way. Where sections
     are is measured once and after every resize, never while scrolling. */
  var header = $("#siteHeader");
  var marker = $(".nav-marker");
  var places = [];                         // [{ link, top }] in page order
  var current = null, tight = null;
  var goal = null, goalTimer = null;       // the link a click is scrolling to

  function measurePlaces() {
    places = $$(".site-nav > a").map(function (a) {
      var section = a.hash && a.pathname === location.pathname && $(a.hash);
      return section && { link: a, top: pageTop(section) };
    }).filter(Boolean);
    var end = $("#kontaktai");             // the contact section has a button, not a link
    if (end) places.push({ link: null, top: pageTop(end) });
    updateHeader();
    placeMarker();
  }
  // a stacked panel sticks to the top, so ask where it would be without that
  function pageTop(el) {
    var y = 0;
    if (getComputedStyle(el).position === "sticky") {
      for (var s = el.parentNode.firstElementChild; s && s !== el; s = s.nextElementSibling) y += s.offsetHeight;
      el = el.parentNode;
    }
    return y + el.getBoundingClientRect().top + window.scrollY;
  }
  function updateHeader() {
    var y = window.scrollY, here = goal;
    if (tight !== y > 40) { tight = y > 40; header.classList.toggle("tight", tight); }
    if (!here) places.forEach(function (p) { if (p.top <= y + window.innerHeight * 0.4) here = p.link; });
    if (here === current) return;
    if (current) current.removeAttribute("aria-current");
    current = here;
    if (here) here.setAttribute("aria-current", "true");
    placeMarker();
  }
  function placeMarker() {
    marker.classList.toggle("on", !!current);
    if (!current) return;
    marker.style.transform = "translateX(" + current.offsetLeft + "px)";
    marker.style.width = current.offsetWidth + "px";
  }
  function arrive() { clearTimeout(goalTimer); if (goal) { goal = null; updateHeader(); } }
  /* Links to a section are scrolled here, because the browser would aim at where a
     stacked panel is stuck right now instead of at its place in the page. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[href*='#']");
    if (!a || !a.hash || a.pathname !== location.pathname || e.metaKey || e.ctrlKey || e.shiftKey || a.classList.contains("skip")) return;
    var section = $(a.hash);
    if (!section) return;
    e.preventDefault();
    history.pushState(null, "", a.hash);
    if (nav.contains(a)) {
      goal = a;
      clearTimeout(goalTimer);
      goalTimer = setTimeout(arrive, 1800);  // for browsers without scrollend
    }
    window.scrollTo({ top: pageTop(section) + 1, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    updateHeader();
  });
  window.addEventListener("scrollend", arrive);
  window.addEventListener("scroll", updateHeader, { passive: true });
  window.addEventListener("resize", measurePlaces);
  window.addEventListener("load", measurePlaces);
  if (document.fonts) document.fonts.ready.then(measurePlaces);
  measurePlaces();

  // letters of the footer name hop when touched
  $$(".wordmark").forEach(function (w) {
    var name = w.textContent;
    w.textContent = "";
    name.split("").forEach(function (c) {
      var letter = document.createElement("span"), inner = document.createElement("i");
      inner.textContent = c;
      letter.appendChild(inner);
      w.appendChild(letter);
      letter.addEventListener("pointerenter", function () {
        inner.classList.add("hop");
        setTimeout(function () { inner.classList.remove("hop"); }, 170);
      });
    });
  });

  /* Questions: on wide screens one answer is always showing, and a light purple tab
     slides to its question. On phones they fold open and shut as usual. */
  var asked = $$(".faq details");
  if (asked.length) {
    var side = window.matchMedia("(min-width:1100px)");
    var tab = document.createElement("div");
    tab.className = "faq-mark";
    tab.setAttribute("aria-hidden", "true");
    $(".faq-list").insertBefore(tab, $(".faq-list").firstChild);
    var placeTab = function () {
      var now = asked.filter(function (d) { return d.open; })[0];
      if (side.matches && !now) { now = asked[0]; now.open = true; }
      if (!side.matches || !now) return;
      var q = $("summary", now);
      tab.style.height = q.offsetHeight + "px";
      tab.style.transform = "translateY(" + q.offsetTop + "px)";
    };
    asked.forEach(function (d) {
      $("summary", d).addEventListener("click", function (e) {
        if (side.matches && d.open) { e.preventDefault(); return; }
        asked.forEach(function (o) { if (o !== d) o.open = false; });   // for browsers without <details name>
      });
      d.addEventListener("toggle", placeTab);
    });
    if (!side.matches) {   // at once, not unfolding: the page must not grow after jumping to a section
      var list = $(".faq-list");
      list.classList.add("at-once");
      asked[0].open = true;
      list.offsetHeight;
      requestAnimationFrame(function () { requestAnimationFrame(function () { list.classList.remove("at-once"); }); });
    }
    window.addEventListener("resize", placeTab);
    if (document.fonts) document.fonts.ready.then(placeTab);
    placeTab();
  }

  function fillMessage(score) {
    var box = $("#f-msg");
    if (box && !box.value) box.value = box.dataset.testMessage.replace("{score}", score);
  }
  var fromTest = /[?&]testas=([0-8])(&|$)/.exec(location.search);
  if (fromTest) fillMessage(fromTest[1]);

  /* A copy of each form goes to the CRM, if site.json has its address. The email
     is sent separately, so a problem with the CRM never loses a message. */
  function copyToCrm(url, data) {
    return !!(url && navigator.sendBeacon && navigator.sendBeacon(url, JSON.stringify(data)));
  }
  var contactForm = $('form[name="contact"]');
  if (contactForm) setUpContact();

  /* Several needs can be picked, but at least one. They are sent as one line of
     text, because repeated fields can overwrite each other on the way. */
  function setUpContact() {
    var types = $$('[name="type"]', contactForm);
    var picked = function () {
      return types.filter(function (t) { return t.checked; }).map(function (t) { return t.value; }).join(", ");
    };
    var check = function () {
      if (types.length) types[0].setCustomValidity(picked() ? "" : $(".chips", contactForm).dataset.required);
    };
    types.forEach(function (t) { t.addEventListener("change", check); });
    window.addEventListener("pageshow", check);   // the browser may restore earlier choices
    check();

    contactForm.addEventListener("formdata", function (e) {
      if (picked()) e.formData.set("type", picked());
    });
    /* The form is sent in the background, so a slow or failing email service never
       shows the visitor an error. Once the CRM has the message, the visitor goes to
       the thanks page even if the email fails. If neither works, the form is sent
       the old way, straight to the email service. */
    var button = $('button[type="submit"]', contactForm);
    window.addEventListener("pageshow", function () { button.disabled = false; });
    contactForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      var f = contactForm.elements;
      var fields = {
        type: picked(), name: f.name.value, email: f.email.value,
        phone: f.phone.value, message: f.message.value
      };
      var inCrm = copyToCrm(contactForm.dataset.crm,
        Object.assign({ form: "contact", _honey: f._honey.value }, fields));
      var thanks = function () { window.location.href = f._next.value; };
      var stop = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (stop) stop.abort(); }, 10000);
      fetch(contactForm.action.replace("formsubmit.co/", "formsubmit.co/ajax/"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(Object.assign({
          _subject: f._subject.value, _template: "table", _honey: f._honey.value
        }, fields)),
        signal: stop ? stop.signal : undefined
      }).then(function (r) {
        return r.json().then(function (d) {
          if (!r.ok || String(d.success) !== "true") throw new Error(d.message || "HTTP " + r.status);
        });
      }).then(thanks, function (err) {
        console.error("Contact form:", err);
        if (inCrm) return thanks();
        button.disabled = false;
        HTMLFormElement.prototype.submit.call(contactForm);
      }).then(function () { clearTimeout(timer); });
    });
  }

  $$(".quiz").forEach(setUpQuiz);
  setUpConsent();

  /* ---- Website test: eight questions, then what to fix ---- */
  function setUpQuiz(quiz) {
    var items = $$(".quiz-list li", quiz).map(function (li) {
      return { q: li.dataset.question, title: $("b", li).textContent, fix: $("span", li).textContent };
    });
    var card = $(".q-card", quiz), text = $(".q-text", quiz), result = $(".q-result", quiz);
    var back = $(".q-back", quiz), form = $("form", quiz), list = $(".q-fixes", quiz);
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    var answers = [], at = 0, score = 0, problems = [];

    quiz.classList.add("on");

    function draw(direction) {
      $(".q-count", quiz).textContent = (at + 1) + " / " + items.length;
      $(".q-bar i", quiz).style.transform = "scaleX(" + at / items.length + ")";
      back.style.visibility = at ? "visible" : "hidden";
      text.textContent = items[at].q;
      // questions flick past like posts in a feed
      if (direction && !calm.matches && text.animate) {
        text.animate([{ transform: "translateY(" + direction * 70 + "px)", opacity: 0 }, { transform: "none", opacity: 1 }],
          { duration: 380, easing: "cubic-bezier(.23,1,.32,1)" });
      }
    }

    function addFixes(fixes) {
      fixes.forEach(function (p) {
        var li = document.createElement("li"), b = document.createElement("b");
        b.textContent = p.title;
        li.appendChild(b);
        li.appendChild(document.createTextNode(p.fix));
        list.appendChild(li);
      });
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    }

    function finish() {
      problems = items.filter(function (_, i) { return answers[i] !== "yes"; });
      score = items.length - problems.length;
      $(".q-score", quiz).textContent = score + " / " + items.length;
      $(".q-verdict", quiz).textContent = score >= 7 ? quiz.dataset.high : score >= 4 ? quiz.dataset.mid : quiz.dataset.low;
      $(".q-discuss", quiz).href = $("#kontaktai") ? "#kontaktai" : quiz.dataset.home + "?testas=" + score + "#kontaktai";
      list.textContent = "";
      form.hidden = problems.length <= 2;
      card.hidden = true;
      result.hidden = false;
      quiz.classList.add("done");
      addFixes(problems.slice(0, 2));
      $(".q-score", quiz).focus({ preventScroll: true });
      if (result.getBoundingClientRect().top < 90) result.scrollIntoView({ block: "center" });
    }

    $(".q-answers", quiz).addEventListener("click", function (e) {
      var b = e.target.closest("[data-answer]");
      if (!b) return;
      answers[at] = b.dataset.answer;
      if (at === items.length - 1) { finish(); return; }
      at += 1;
      draw(1);
    });
    back.addEventListener("click", function () { if (at) { at -= 1; draw(-1); } });
    $(".quiz-again", quiz).addEventListener("click", function () {
      answers = []; at = 0;
      result.hidden = true; card.hidden = false;
      quiz.classList.remove("done");
      draw();
      text.focus({ preventScroll: true });
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    });
    $(".q-discuss", quiz).addEventListener("click", function () { fillMessage(score); });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var button = $("button", form), error = $(".q-error", form);
      button.disabled = true;
      error.hidden = true;
      copyToCrm(quiz.dataset.crm, {
        form: "test", _honey: form.elements._honey.value, email: form.elements.email.value,
        score: score + " / " + items.length,
        fixes: problems.map(function (p) { return p.title; }).join("; "),
        marketing: form.elements.marketing.checked
      });
      fetch("https://formsubmit.co/ajax/" + quiz.dataset.email, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          _subject: "Svetainės testas: " + score + " iš " + items.length,
          _template: "table",
          _honey: form.elements._honey.value,
          email: form.elements.email.value,
          rezultatas: score + " iš " + items.length,
          taisyti: problems.map(function (p) { return p.title; }).join("; "),
          sutinka_gauti_pasiulymus: form.elements.marketing.checked ? "taip" : "ne"
        })
      }).then(function (r) {
        return r.json().then(function (d) {
          if (!r.ok || String(d.success) !== "true") throw new Error(d.message || "HTTP " + r.status);
        });
      }).then(function () {
        form.hidden = true;
        addFixes(problems.slice(2));
        track("Lead", "generate_lead");
      }).catch(function (err) {
        console.error("Test form:", err);
        error.hidden = false;
      }).then(function () { button.disabled = false; });
    });

    draw();
  }

  /* ---- Cookie consent and tracking. Does nothing until an ID is added. ---- */
  function track(metaEvent, googleEvent) {
    if (window.fbq) window.fbq("track", metaEvent);
    if (window.gtag) window.gtag("event", googleEvent);
  }
  function setUpConsent() {
    var box = $("#consent"), open = $("#consentOpen");
    var ga = box.dataset.ga, pixel = box.dataset.pixel, key = "oleriz-slapukai";
    if (!ga && !pixel) return;
    var saved = null;
    try { saved = localStorage.getItem(key); } catch (e) { /* storage blocked: ask each time */ }
    open.hidden = false;
    open.addEventListener("click", function () { box.hidden = false; $("button", box).focus(); });

    function load(src) {
      var s = document.createElement("script");
      s.async = true; s.src = src;
      document.head.appendChild(s);
    }
    function start() {
      if (ga) {
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        gtag("js", new Date());
        gtag("config", ga);
        load("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(ga));
      }
      if (pixel) {
        var f = window.fbq = function () { if (f.callMethod) f.callMethod.apply(f, arguments); else f.queue.push(arguments); };
        window._fbq = f; f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
        load("https://connect.facebook.net/en_US/fbevents.js");
        fbq("init", pixel);
        fbq("track", "PageView");
      }
      if (document.body.classList.contains("thanks-page")) track("Lead", "generate_lead");
    }
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-consent]");
      if (!b) return;
      var before = saved;
      saved = b.dataset.consent;
      try { localStorage.setItem(key, saved); } catch (err) { /* asked again next visit */ }
      box.hidden = true;
      if (saved === "yes" && before !== "yes") start();
      if (saved === "no" && before === "yes") {        // withdrawn: clear cookies, stop scripts
        document.cookie.split(";").forEach(function (c) {
          var n = c.split("=")[0].trim();
          if (!/^_(ga|fb)/.test(n)) return;
          var host = location.hostname, end = "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
          document.cookie = n + end;
          document.cookie = n + end + "; domain=" + host;
          document.cookie = n + end + "; domain=." + host.split(".").slice(-2).join(".");
        });
        location.reload();
      }
    });
    if (saved === "yes") start();
    else if (saved !== "no") box.hidden = false;
  }

  var opening = $("#opening");
  var show = function () { if (opening) opening.classList.add("started"); };
  if (!window.gsap || !window.ScrollTrigger || !window.SplitText) { show(); return; }
  gsap.registerPlugin(ScrollTrigger, SplitText);
  ScrollTrigger.config({ ignoreMobileResize: true });
  ScrollTrigger.addEventListener("refresh", measurePlaces);

  var mm = gsap.matchMedia();
  var tidy = [];                           // what to undo when the layout changes
  var ready = document.fonts ? document.fonts.ready : Promise.resolve();

  ready.then(function () {
    mm.add({
      motion: "(prefers-reduced-motion: no-preference)",
      wide: "(min-width: 821px)"
    }, function (ctx) {
      if (!ctx.conditions.motion) return;
      var undo = opening && open(ctx.conditions.wide);
      show();
      if ($(".panels")) panels();
      headings();
      rest();
      ScrollTrigger.refresh();
      landOnSection();
      return function () { if (undo) undo(); tidy.splice(0).forEach(function (f) { f(); }); };
    });
    show();   // also where nothing above ran: a phone set to reduce motion
  });

  /* Coming from another page to a section: the opening has just grown taller, so
     the place the browser went to is no longer right. Only once, on arrival. */
  var landed = false;
  function landOnSection() {
    var section = !landed && /^#[\w-]+$/.test(location.hash) && $(location.hash);
    landed = true;
    if (section) window.scrollTo({ top: pageTop(section) + 1, behavior: "instant" });
  }

  /* ---- Opening: photo, ad, tap, shop, six doughnuts, order, enquiry ---- */
  function open(wide) {
    opening.classList.add("live");
    var q = function (s) { return $(s, opening); };
    var stage = q(".stage"), hero = q(".hero"), frame = q(".hero-photo"), photo = $("img", frame);
    var shot = q(".shot"), world = q(".world"), big = q(".big"), wipe = q(".wipe"), toast = q(".toast"), tap = q(".tap");
    var donuts = $$("img", big), names = $$(".flavour b", opening), wells = $$(".tray i", opening);
    var colour = donuts.map(function (d) { return d.dataset.color; });
    var W, H, card, cx, cy, lid, gap, base, bx, by, bs, phone;

    // centre of something inside the stage, before any transforms
    function spot(el) {
      var x = el.offsetWidth / 2, y = el.offsetHeight / 2;
      while (el && el !== stage) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
      return { x: x, y: y };
    }
    function measure() {
      W = stage.clientWidth; H = stage.clientHeight;
      var under = 84 + W * 0.17;                  // phones: header, then the big word
      card = Math.round(wide ? Math.min(W * 0.34, H * 0.5, 480) : Math.min(W * 0.76, H - under - 200, 400));
      cx = Math.round(wide ? W * 0.72 : W / 2);
      cy = Math.round(wide ? H / 2 + 26 : under + 100 + card / 2 + Math.max(0, H - under - 200 - card) / 2);
      lid = wide ? 92 : 74;                       // the shop window starts under the header
      gap = wide ? Math.round(W * 0.045) : 8;
      base = wide ? 20 : 8;
      var set = function (k, v) { stage.style.setProperty(k, v + "px"); };
      set("--card", card); set("--cx", cx); set("--cy", cy); set("--lid", lid); set("--gap", gap); set("--base", base);
      var above = q(".chrome-top").offsetHeight, below = q(".chrome-bottom").offsetHeight;
      set("--ad-top", cy - card / 2 - above);
      set("--ad-height", card + above + below);

      // where the big doughnut stands in the shop: right half, or between the text and the tray
      if (wide) {
        bs = Math.min((H - lid - base) * 0.84, W * 0.42);
        bx = W - gap - W * 0.025 - bs / 2;
        by = lid + (H - lid - base) * 0.53;
      } else {
        var copy = q(".win-copy"), order = q(".win-order"), side = q(".win-side");
        var top = side.offsetTop + copy.offsetTop + copy.offsetHeight, end = side.offsetTop + order.offsetTop;
        bs = Math.min(W * 0.94, (end - top) * 1.12);
        bx = W / 2;
        by = (top + end) / 2;
      }
      set("--bx", bx); set("--by", by); set("--bs", bs);

      // where the phone in the photo is on screen; the photo covers its frame like a background
      var look = wide ? { w: 2400, h: 1746, x: 0.262, y: 0.598, ox: 0.5, oy: 0 } : { w: 1000, h: 1310, x: 0.18, y: 0.564, ox: 0.5, oy: 0 };
      var k = Math.max(frame.offsetWidth / look.w, frame.offsetHeight / look.h);
      phone = {
        x: frame.offsetLeft + (frame.offsetWidth - look.w * k) * look.ox + look.x * look.w * k,
        y: frame.offsetTop + (frame.offsetHeight - look.h * k) * look.oy + look.y * look.h * k
      };
    }
    measure();

    /* The shop. "Picked" is how many doughnuts are in the box; the one on show is the
       next in line. It follows the scroll in steps, each step plays by itself, and any
       step can be cut short by the next. */
    var line = [0, 1, 2, 3, 4, 1, 0], picked = -1;
    wells.forEach(function (w, i) {
      var top = document.createElement("img");
      top.alt = ""; top.src = donuts[line[i] % donuts.length].dataset.above;
      w.appendChild(top);
      gsap.set(top, { autoAlpha: 0, rotation: i * 63 });
    });
    function pick(n) {
      if (n === picked) return;
      var was = picked, now = line[n] % donuts.length, forward = n > was, first = was < 0;
      var last = first ? now : line[was] % donuts.length;
      picked = n;
      wells.forEach(function (w, i) {
        var top = w.firstChild;
        if (i < n && !(forward && i === n - 1 && !first)) gsap.to(top, { autoAlpha: 1, scale: 1, duration: 0.15, overwrite: true });
        else if (i >= n) gsap.to(top, { autoAlpha: 0, scale: 1.25, duration: 0.15, overwrite: true });
      });
      names.forEach(function (b, i) {
        if (i === now) gsap.fromTo(b, { yPercent: first ? 0 : forward ? 110 : -110, autoAlpha: 1 }, { yPercent: 0, duration: 0.45, ease: "power3.out", overwrite: true });
        else gsap.to(b, { yPercent: forward ? -110 : 110, duration: first ? 0 : 0.35, ease: "power3.out", overwrite: true, onComplete: function () { gsap.set(b, { autoAlpha: 0 }); } });
      });
      if (first) {
        shot.style.backgroundColor = colour[now];
        gsap.set(donuts, { autoAlpha: function (i) { return i === now ? 1 : 0; } });
        return;
      }
      // the new colour spreads from behind the doughnut
      gsap.killTweensOf(wipe);
      shot.style.backgroundColor = colour[last];
      wipe.style.backgroundColor = colour[now];
      gsap.fromTo(wipe, { scale: 0.3, autoAlpha: 1 }, { scale: 6, duration: 0.85, ease: "power2.inOut", onComplete: function () {
        shot.style.backgroundColor = colour[now];
        gsap.set(wipe, { autoAlpha: 0 });
      } });
      donuts.forEach(function (d, i) {
        if (i === now) {
          gsap.set(d, { zIndex: 1 });
          gsap.fromTo(d, forward ? { x: W * 0.55, y: 0, rotation: 95, scale: 0.8, autoAlpha: 1 } : { x: 0, y: -H * 0.12, rotation: -14, scale: 0.86, autoAlpha: 0 },
            { x: 0, y: 0, rotation: 0, scale: 1, autoAlpha: 1, duration: 0.8, ease: "back.out(1.15)", overwrite: true });
        } else if (i === last && forward) {
          var well = wells[n - 1], to = spot(well);
          gsap.set(d, { zIndex: 2 });
          gsap.to(d, { x: to.x - bx, y: to.y - by, scale: well.offsetWidth * 1.08 / bs, rotation: 40, duration: 0.5, ease: "power2.inOut", overwrite: true, onComplete: function () {
            gsap.set(d, { autoAlpha: 0 });
            if (picked >= n) gsap.fromTo(well.firstChild, { autoAlpha: 1, scale: 1.22 }, { scale: 1, duration: 0.4, ease: "back.out(2.4)", overwrite: true });
          } });
        } else gsap.to(d, { autoAlpha: 0, duration: 0.15, overwrite: true });
      });
    }
    pick(0);

    // ordered: a handful of sprinkles
    var bits = [], party = false;
    for (var b = 0; b < (wide ? 46 : 30); b++) {
      var bit = document.createElement("i");
      bit.style.backgroundColor = ["#EE3F80", "#5B55E0", "#FFFFFF", "#FFC21A", "#93AE55"][b % 5];
      q(".sprinkles").appendChild(bit); bits.push(bit);
    }
    function sprinkle(on) {
      if (on === party) return;
      party = on;
      gsap.killTweensOf(bits);
      if (!on) { gsap.set(bits, { autoAlpha: 0 }); return; }
      bits.forEach(function (el) {
        var across = gsap.utils.random(-0.52, 0.52) * W, up = gsap.utils.random(0.12, 0.46) * H, t = gsap.utils.random(0.45, 0.7);
        gsap.fromTo(el, { x: W / 2, y: H * 0.42, rotation: gsap.utils.random(0, 360), scale: gsap.utils.random(0.7, 1.25), autoAlpha: 1 },
          { x: W / 2 + across, rotation: "+=" + gsap.utils.random(-540, 540), duration: t * 3.1, ease: "power1.out" });
        gsap.to(el, { y: H * 0.42 - up, duration: t, ease: "power2.out" });
        gsap.to(el, { y: H * 1.1, duration: t * 2.1, ease: "power2.in", delay: t });
      });
    }

    var words = $$(".words span", opening);
    var splits = words.map(function (w) { return SplitText.create(w, { type: "chars", mask: "chars", charsClass: "ch" }); });
    var title = SplitText.create(q("h1"), { type: "words,chars", mask: "chars", charsClass: "ch" });
    var copy = SplitText.create(q(".win-copy strong"), { type: "words", mask: "words", wordsClass: "ln" });
    var siteRest = [q(".win-copy p"), q(".flavour"), q(".tray"), q(".site-button")];

    // arriving: the photo opens by itself (styles.css), the headline rises over it
    gsap.from(title.chars, { yPercent: 125, duration: 1, ease: "expo.out", stagger: 0.02, delay: 0.25 });
    // both ends are given: the button has a transition of its own, and from() alone left it 26px low
    gsap.fromTo($$(".hero-sub > *", opening), { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: "expo.out", delay: 0.75, stagger: 0.08, clearProps: "transform" });

    /* The shop window's crop: 0 is the square in the ad, 1 the open window. Worked out
       here, because GSAP cannot tween between two inset() shapes in every case. */
    var crop = {
      at: 0,
      get open() { return this.at; },
      set open(p) {
        this.at = p;
        var a = [cy - card / 2, W - cx - card / 2, H - cy - card / 2, cx - card / 2, 0], b = [lid, gap, base, gap, wide ? 28 : 22];
        var v = a.map(function (n, i) { return (n + (b[i] - n) * p).toFixed(1) + "px"; });
        shot.style.clipPath = "inset(" + v.slice(0, 4).join(" ") + " round " + v[4] + ")";
      }
    };
    crop.open = 0;

    gsap.set(splits[0].chars.concat(splits[1].chars, splits[2].chars, copy.words), { yPercent: 130 });
    gsap.set(siteRest, { y: 40, autoAlpha: 0 });
    gsap.set(q(".win-bar"), { yPercent: -101 });
    gsap.set(toast, { y: -50, scale: 0.88, autoAlpha: 0 });

    var STEP = 0.5, steps = line.length - 1;
    var tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: { trigger: opening, start: "top top", end: "bottom bottom", scrub: 0.35 },
      onUpdate: function () {
        var t = tl.time(), from = tl.labels.shop;
        pick(t < from ? 0 : Math.min(steps, Math.floor((t - from) / STEP) + 1));
        sprinkle(t > tl.labels.sent + 0.8);
      }
    });

    // the ad springs out of the phone in the photo while the photo lifts away
    tl.fromTo(photo, { scale: 1, transformOrigin: function () { return (phone.x - frame.offsetLeft) + "px " + (phone.y - frame.offsetTop) + "px"; } }, { scale: 1.3, duration: 1.2, ease: "power1.inOut" }, 0)
      .to(q(".hero-sub"), { autoAlpha: 0, duration: 0.3, ease: "none" }, 0.1)
      .set(tap, { scale: 1 }, 0)
      .fromTo(world, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.05, ease: "none" }, 0.04)
      .fromTo(world,
        { x: function () { return phone.x - cx; }, y: function () { return phone.y - cy; }, scale: 0.07, rotation: -24 },
        { x: 0, y: 0, scale: 1, rotation: 0, duration: 1.15, ease: "power2.inOut" }, 0.04)
      .to(hero, { y: function () { return -H * 1.06; }, duration: 0.85, ease: "power2.in" }, 0.35)
      .to(splits[0].chars, { yPercent: 0, duration: 0.55, stagger: 0.025, ease: "power3.out" }, 1);

    // tap the ad
    tl.fromTo(tap,
        { x: function () { return W * 0.95; }, y: function () { return H * 1.1; }, scale: 1 },
        { x: function () { return cx + card * 0.32; }, y: function () { return cy + card / 2 + 34; }, duration: 0.8, ease: "power3.out" }, 1.6)
      .to(tap, { scale: 0.72, duration: 0.12 })
      .to(q(".ad-foot span"), { scale: 0.93, duration: 0.12 }, "<")
      .to(tap, { scale: 1.5, autoAlpha: 0, duration: 0.2 })
      .to(splits[0].chars, { yPercent: -130, duration: 0.45, stagger: 0.025, ease: "power3.in" }, "<-0.1")
      .to(splits[1].chars, { yPercent: 0, duration: 0.55, stagger: 0.025, ease: "power3.out" }, "<0.25")
      .addLabel("open", "+=0.35");

    // the ad opens into the shop
    tl.fromTo(crop, { open: 0 }, { open: 1, duration: 1.3, ease: "power3.inOut" }, "open")
      .fromTo(big,
        { x: function () { return cx - bx; }, y: function () { return cy - by; }, scale: function () { return card * 0.98 / bs; } },
        { x: 0, y: 0, scale: 1, duration: 1.3, ease: "power3.inOut" }, "open")
      .to(q(".ad-shadow"), { autoAlpha: 0, duration: 0.3 }, "open")
      .to(q(".chrome-top"), { y: function () { return -H * 0.62; }, autoAlpha: 0, duration: 1, ease: "power3.inOut" }, "open")
      .to(q(".chrome-bottom"), { y: function () { return H * 0.62; }, autoAlpha: 0, duration: 1, ease: "power3.inOut" }, "open")
      .to(splits[1].chars, { yPercent: -130, duration: 0.4, stagger: 0.02, ease: "power3.in" }, "open+=0.05")
      .to(q(".win-bar"), { yPercent: 0, duration: 0.45, ease: "power3.out" }, "open+=1.05")
      .to(copy.words, { yPercent: 0, duration: 0.6, stagger: 0.07, ease: "power3.out" }, "open+=1.05")
      .to(siteRest, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.06, ease: "power3.out" }, "open+=1.2")
      .set(tap, { x: function () { return W * 0.9; }, y: function () { return H * 1.1; }, scale: 1 }, "open+=1.6")
      .to(tap, { autoAlpha: 1, duration: 0.05 }, "<")
      .to(tap, { x: function () { return bx + bs * 0.2; }, y: function () { return by + bs * 0.24; }, duration: 0.6, ease: "power3.out" }, "<")
      .addLabel("shop", "open+=2.35");

    // six taps, six doughnuts in the box
    for (var n = 0; n < steps; n++) {
      tl.to(tap, { scale: 0.7, duration: 0.09, ease: "power2.out" }, "shop+=" + (n * STEP - 0.09))
        .to(tap, { scale: 1, duration: 0.16, ease: "power2.out" }, "shop+=" + n * STEP);
    }

    // order the box, get the enquiry
    var small = wide ? 0.58 : 0.72;
    tl.to(tap, { x: function () { return spot(q(".site-button")).x + 40; }, y: function () { return spot(q(".site-button")).y + 10; }, duration: 0.6, ease: "power3.inOut" }, "shop+=" + (steps * STEP + 0.05))
      .to(tap, { scale: 0.72, duration: 0.12 })
      .to(q(".site-button"), { scale: 0.94, duration: 0.12 }, "<")
      .to(tap, { scale: 1.5, autoAlpha: 0, duration: 0.2 })
      .to(q(".site-button"), { scale: 1, duration: 0.2 }, "<")
      .addLabel("sent")
      .to(world, {                         // shrinks towards the top middle; the transform turns round (cx, cy)
        scale: small,
        x: function () { return (W / 2 - cx) * (1 - small); },
        y: function () { return 94 - lid * small - cy * (1 - small); },
        duration: 1.1, ease: "power3.inOut"
      }, "sent")
      .to(splits[2].chars, { yPercent: 0, duration: 0.6, stagger: 0.03, ease: "power3.out" }, "sent+=0.6")
      .to(toast, { y: 0, scale: 1, autoAlpha: 1, duration: 0.45, ease: "back.out(1.8)" }, "sent+=0.85")
      .to({}, { duration: 0.7 });

    /* Every tween notes where it starts the first time it plays. After a new window size
       those notes are wrong, so go back to the beginning, measure, and play it through
       once unseen. Doing this from the middle would freeze the scene there. */
    var stale = false;
    function rehearse() { tl.invalidate().progress(1, true).progress(0, true); }
    function refit() {
      if (stage.clientWidth === W && stage.clientHeight === H) return;
      tl.progress(0, true);
      measure();
      rehearse();
      stale = true;
    }
    function resume() {
      if (!stale) return;
      stale = false;
      tl.progress(tl.scrollTrigger.progress);
    }
    rehearse();
    ScrollTrigger.addEventListener("refreshInit", refit);
    ScrollTrigger.addEventListener("refresh", resume);

    return function () {
      ScrollTrigger.removeEventListener("refreshInit", refit);
      ScrollTrigger.removeEventListener("refresh", resume);
      gsap.killTweensOf(donuts.concat(names, bits, wipe));
      bits.forEach(function (el) { el.remove(); });
      wells.forEach(function (w) { gsap.killTweensOf(w.firstChild); w.textContent = ""; });
      shot.style.backgroundColor = "";
      gsap.set($$(".hero,.hero-photo img,.hero-sub,.hero-sub > *,.arrive,.world,.shot,.big,.big img,.wipe,.ad-shadow,.chrome,.ad-foot span,.win-bar,.win-copy p,.flavour,.flavour b,.tray,.site-button,.toast,.tap", opening), { clearProps: "all" });
      splits.concat(title, copy).forEach(function (s) { s.revert(); });
      opening.classList.remove("live");
    };
  }

  /* ---- Service panels ---- */
  function panels() {
    if (window.matchMedia("(min-width:1100px) and (min-height:760px)").matches) {
      [[".panel-ads", ".panel-sites"], [".panel-sites", ".panel-auto"]].forEach(function (p) {
        gsap.to(p[0] + " > *", {
          scale: 0.94, yPercent: -5, ease: "none",
          scrollTrigger: { trigger: p[1], start: "top bottom", end: "top top", scrub: true }
        });
      });
    }
    var whileSeen = function (trigger, more) {
      return Object.assign({ trigger: trigger, start: "top 80%", end: "bottom top", toggleActions: "play pause resume pause" }, more);
    };

    // three ads start equal, two are switched off, the best one takes the budget
    var v = $$(".variant");
    gsap.timeline({ repeat: -1, repeatDelay: 2.2, defaults: { duration: 0.7, ease: "power3.inOut" }, scrollTrigger: whileSeen(".test") })
      .set(v, { scale: 1, opacity: 1 })
      .fromTo($$(".variant > span"), { scaleX: 0.06 }, { scaleX: function (i) { return [0.42, 0.8, 0.3][i]; }, duration: 1.5, ease: "power2.out", stagger: 0.1 })
      .to([v[0], v[2]], { scale: 0.86, opacity: 0.38, stagger: 0.12 }, "+=0.2")
      .to(v[1], { scale: 1.16, ease: "back.out(1.6)" }, "<0.2")
      .to($("span", v[1]), { scaleX: 1 }, "<")
      .to(v, { scale: 1, opacity: 1 }, "+=2");

    // both devices browse the same website
    $$(".mini").forEach(function (m) {
      gsap.fromTo(m, { y: 0 }, {
        y: function () { return Math.min(0, m.parentNode.clientHeight - m.offsetHeight); },
        duration: 3.6, ease: "power2.inOut", repeat: -1, yoyo: true, repeatDelay: 1.1, delay: 0.8,
        scrollTrigger: whileSeen(".devices", { invalidateOnRefresh: true })
      });
    });
    gsap.from(".phone", { yPercent: 45, ease: "none", scrollTrigger: { trigger: ".devices", start: "top bottom", end: "center center", scrub: 0.4 } });

    overnight();
  }

  /* ---- Automation: the night is played once, then it stays morning ---- */
  function overnight() {
    var panel = $(".panel-auto"), after = $(".work-ground");
    if (!panel) return;
    var q = function (s) { return $(s, panel); }, all = function (s) { return $$(s, panel); };
    var wide = window.matchMedia("(min-width:1100px)").matches;
    var marks = all(".letter mark"), slips = all(".slip"), clock = all(".clock b"), approve = all(".approve i");
    var client = [q(".slip-client b")].concat(all(".slip-client p"));   // name, thing, need
    var booking = q(".slip-booking b"), rows = all(".slip-quote p");
    var reply = SplitText.create(q(".slip-reply p"), { type: "words" });
    var flying = [], tl = null, dawn = null;

    [panel, after].forEach(function (el) { if (el) el.classList.add("night"); });
    panel.classList.add("before");
    gsap.set(clock, { visibility: "visible" });
    gsap.set(clock[1], { yPercent: 110 });
    gsap.set(approve[0], { visibility: "visible" });
    gsap.set(approve[1], { yPercent: 101 });
    gsap.set(client.concat(rows, reply.words, booking, q(".approve")), { autoAlpha: 0 });

    var on = function (i) { return function () { slips[i].classList.add("on"); }; };
    var light = function (i) { return function () { marks[i].classList.add("lit"); }; };

    // a word lifts out of the message and becomes a line on a card
    function fly(from, to) {
      var home = panel.getBoundingClientRect(), k = panel.offsetWidth / home.width;   // the panel may be scaled
      var a = from.getClientRects()[0], b = to.getBoundingClientRect();
      var size = parseFloat(getComputedStyle(from).fontSize), end = parseFloat(getComputedStyle(to).fontSize);
      var el = document.createElement("span");
      el.className = "fly"; el.textContent = from.textContent; el.style.fontSize = size + "px";
      el.setAttribute("aria-hidden", "true");
      panel.appendChild(el); flying.push(el);
      return gsap.timeline()
        .fromTo(el, { x: (a.left - home.left) * k, y: (a.top - home.top) * k, scale: 1 },
          { x: (b.left - home.left) * k, duration: 0.75, ease: "power2.inOut" }, 0)
        .to(el, { y: (b.top - home.top) * k, scale: end / size, duration: 0.75, ease: "power3.in" }, 0)
        .to(el, { autoAlpha: 0, duration: 0.16 }, 0.72)
        .to(to, { autoAlpha: 1, duration: 0.16 }, 0.72)
        .add(function () { el.remove(); });
    }

    function play() {
      tl = gsap.timeline();
      marks.forEach(function (m, i) { tl.add(light(i), 0.5 + i * 0.22); });
      tl.add(on(0), 1.7)
        .add(function () { fly(marks[3], client[0]); }, 1.65)
        .add(function () { fly(marks[1], client[1]); }, 1.83)
        .add(function () { fly(marks[0], client[2]); }, 1.98)
        .add(answer, 2.8).add(price, 3.9)
        .add(function () { fly(marks[2], booking); }, 4.75).add(on(3), 4.9)
        .add(ask, 5.6).add(morning, 6.4);
    }
    function answer() { on(1)(); gsap.to(reply.words, { autoAlpha: 1, duration: 0.18, stagger: 0.06, delay: 0.15 }); }
    function price() { on(2)(); gsap.fromTo(rows, { y: 12 }, { y: 0, autoAlpha: 1, duration: 0.4, stagger: 0.14, ease: "power3.out", delay: 0.15 }); }
    function ask() { gsap.fromTo(q(".approve"), { y: 12 }, { y: 0, autoAlpha: 1, duration: 0.4, ease: "power3.out" }); }
    function morning() {
      dawn = gsap.timeline()
        .to(clock, { yPercent: "-=110", duration: 1, ease: "power3.inOut" }, 0)
        .fromTo(q(".sun"), { scale: 0.3, autoAlpha: 1, yPercent: 20 }, { yPercent: -28, duration: 0.8, ease: "power2.out" }, 0)
        .to(q(".sun"), { scale: wide ? 7 : 9, duration: 1.1, ease: "power2.in" }, 0.6)
        .add(day, 1.35)
        .to(q(".approve"), { scale: 0.95, duration: 0.12 }, 2.3)
        .to(q(".approve"), { scale: 1, duration: 0.3, ease: "back.out(3)" })
        .to(approve[1], { yPercent: 0, duration: 0.45, ease: "power3.out" }, "<")
        .set(approve[0], { autoAlpha: 0 });
    }
    function day() {
      [panel, after].forEach(function (el) { if (el) el.classList.remove("night"); });
      panel.classList.remove("before");
      gsap.set(q(".sun"), { autoAlpha: 0, delay: 0.6 });
    }
    var when = function (el, start, go) { ScrollTrigger.create({ trigger: el, start: start, once: true, onEnter: go }); };
    if (wide) when(q(".letter"), "top 58%", play);
    else {                                  // phones: each card as the reader reaches it
      when(q(".letter"), "top 60%", function () { marks.forEach(function (m, i) { gsap.delayedCall(0.3 + i * 0.22, light(i)); }); });
      when(slips[0], "top 74%", function () { on(0)(); gsap.to(client, { autoAlpha: 1, duration: 0.25, stagger: 0.12, delay: 0.15 }); });
      when(slips[1], "top 74%", answer);
      when(slips[2], "top 74%", price);
      when(slips[3], "top 68%", function () { on(3)(); gsap.to(booking, { autoAlpha: 1, duration: 0.25, delay: 0.15 }); gsap.delayedCall(0.4, ask); gsap.delayedCall(1.1, morning); });
    }

    // back to the finished morning when the layout changes
    tidy.push(function () {
      if (tl) tl.kill();
      if (dawn) dawn.kill();
      day();
      flying.forEach(function (el) { el.remove(); });
      reply.revert();
      gsap.set(clock.concat(approve, client, rows, booking, q(".approve"), q(".sun")), { clearProps: "all" });
    });
  }

  /* ---- Section headings rise line by line ---- */
  function headings() {
    $$(".panel h2, .work h2, .process h2, .faq h2, .contact h2, .quiz-intro h2").forEach(function (h) {
      SplitText.create(h, {
        type: "lines", mask: "lines", linesClass: "ln", autoSplit: true,
        onSplit: function (s) {
          return gsap.from(s.lines, {
            yPercent: 125, duration: 1, ease: "expo.out", stagger: 0.09,
            scrollTrigger: { trigger: h, start: "top 86%", once: true }
          });
        }
      });
    });
  }

  function rest() {
    // each step takes on full ink as it reaches the reader
    $$(".process li").forEach(function (li) {
      gsap.fromTo($("h3", li), { opacity: 0.16 }, { opacity: 1, ease: "none",
        scrollTrigger: { trigger: li, start: "top 88%", end: "top 58%", scrub: true } });
    });
    // the footer name stands up as the page lifts off it
    var end = $("main");
    if ($(".wordmark") && $(".home")) {
      gsap.fromTo(".wordmark span", { yPercent: 105 }, { yPercent: 0, ease: "power2.out", stagger: 0.09,
        scrollTrigger: { trigger: end, start: "bottom bottom", end: function () { return "+=" + $(".site-footer").offsetHeight; }, scrub: 0.3, invalidateOnRefresh: true } });
    }
  }
})();
