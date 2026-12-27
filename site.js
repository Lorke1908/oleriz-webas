/* Behaviour and motion for every page. Uses GSAP, ScrollTrigger, SplitText
   and Lenis from vendor/. The page is complete without any of it: each scene
   adds its own starting state, so nothing is hidden if a script fails. */
(function () {
  "use strict";

  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  /* ---- Things that work without any animation library ---- */
  var toggle = $(".menu-toggle");
  var nav = $("#siteNav");
  var lenis = null;

  function setMenu(open) {
    root.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.addEventListener("click", function () { setMenu(!root.classList.contains("menu-open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && root.classList.contains("menu-open")) { setMenu(false); toggle.focus(); }
  });

  document.addEventListener("click", function (e) {
    if (root.classList.contains("menu-open") && !e.target.closest(".site-header")) setMenu(false);
  });

  /* The header never leaves. It tightens once the page moves, and a marker
     slides to the link for whichever section is being read. After a click it goes
     straight to the destination, without stopping at the sections passed on the way. */
  var header = $("#siteHeader");
  var marker = $(".nav-marker");
  var links = $$(".site-nav a");
  var current = null;
  var goal = null;                         // where a clicked link is taking the page

  function updateHeader() {
    header.classList.toggle("tight", window.scrollY > 60);
    var here = null, ahead = goal === null ? 0 : goal - window.scrollY;
    links.forEach(function (a) {
      var section = a.hash && a.pathname === location.pathname && $(a.hash);
      if (section && section.getBoundingClientRect().top - ahead <= window.innerHeight * 0.4) here = a;
    });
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
  window.addEventListener("scroll", updateHeader, { passive: true });
  window.addEventListener("resize", placeMarker);
  if (document.fonts) document.fonts.ready.then(placeMarker);
  updateHeader();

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

  if (!window.gsap || !window.ScrollTrigger || !window.SplitText) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);
  ScrollTrigger.config({ ignoreMobileResize: true });

  var mm = gsap.matchMedia();
  var ready = document.fonts ? document.fonts.ready : Promise.resolve();

  ready.then(function () {
    mm.add({
      motion: "(prefers-reduced-motion: no-preference)",
      wide: "(min-width: 821px)"
    }, function (ctx) {
      if (!ctx.conditions.motion) return;
      var wide = ctx.conditions.wide;
      var undo = [smoothScroll(), feed(), story(wide)];
      panels();
      headings();
      rest();
      ScrollTrigger.refresh();
      return function () { undo.forEach(function (f) { if (f) f(); }); };
    });
  });

  /* ---- Smooth wheel scrolling. Touch keeps the phone's own. ---- */
  function smoothScroll() {
    if (!window.Lenis) return;
    lenis = new Lenis({ lerp: 0.11 });
    lenis.on("scroll", ScrollTrigger.update);

    // Links to a section. Lenis can do this itself (anchors: true), but it stops
    // short of the section when clicks land close together: the browser has already
    // jumped there, and Lenis adds that to the position it remembers.
    var release = function () { goal = null; updateHeader(); };
    var follow = function (e) {
      var a = e.target.closest("a[href*='#']");
      if (!a || !a.hash || a.pathname !== location.pathname || e.metaKey || e.ctrlKey || e.shiftKey) return;
      var section = $(a.hash);
      if (!section) return;
      if (lenis.isScrolling !== "smooth") lenis.reset();   // start from where the page really is
      goal = Math.min(section.getBoundingClientRect().top + window.scrollY, lenis.limit);
      updateHeader();
      lenis.scrollTo(goal, { onComplete: release });
    };
    document.addEventListener("click", follow);
    lenis.on("virtual-scroll", function () { if (goal !== null) release(); });   // the visitor took over
    var tick = function (t) { if (lenis) lenis.raf(t * 1000); };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return function () {
      document.removeEventListener("click", follow);
      gsap.ticker.remove(tick); lenis.destroy(); lenis = null; goal = null;
    };
  }

  /* ---- Hero: the feed flicks past dull posts and stops on an ad ---- */
  function feed() {
    var track = $("#feedTrack");
    if (!track) return;

    var split = SplitText.create(".hero h1", { type: "words,chars", mask: "chars", charsClass: "ch" });
    gsap.from(split.chars, { yPercent: 125, duration: 1.1, ease: "expo.out", stagger: 0.028 });
    gsap.from(".hero-sub", { y: 36, autoAlpha: 0, duration: 0.9, ease: "expo.out", delay: 0.45 });

    var originals = Array.prototype.slice.call(track.children);
    var clones = [];
    for (var n = 0; n < 2; n++) originals.forEach(function (el) {
      var c = el.cloneNode(true); clones.push(c); track.appendChild(c);
    });
    var ads = $$(".ad", track);
    var count = ads.length / 3;
    var box = track.parentNode;
    var at = count - 1;                    // first stop is the second set's first ad
    var live = true, timer = null, flick = null;

    // On phones the feed sits under the text and is cut off at its top edge;
    // stop each ad just below it, with the end of the previous post showing.
    var narrow = window.matchMedia("(max-width:820px)");
    // Phones: ads slide under the header and end there, hidden behind its middle,
    // so nothing shows in the gap above it.
    if (narrow.matches) {
      var view = $(".feed-view");
      var cut = function (self) { view.style.setProperty("--cut", Math.round(self.progress * view.offsetHeight) + "px"); };
      ScrollTrigger.create({ trigger: view, start: "top 39px", end: "bottom 39px", onUpdate: cut, onRefresh: cut });
    }
    var place = function (i) {
      var ad = ads[i], h = ad.offsetHeight;
      var centred = box.clientHeight / 2 - ad.offsetTop - h / 2;
      if (!narrow.matches) return centred;
      return Math.max(centred, 52 - ad.offsetTop + h * 0.03);   // 3% is how far the pop reaches up
    };
    var rest = function () { gsap.set(ads, { scale: 0.94 }); };

    function next(first) {
      if (at >= count * 2 - 1) {           // same picture one set earlier: jump unseen
        at -= count;
        gsap.set(track, { y: place(at) });
        gsap.set(ads[at + count], { scale: 0.94 });
        gsap.set(ads[at], { scale: 1.06 });
      }
      // only ever one move at a time: a second chain makes the feed stall mid-move
      if (timer) { timer.kill(); timer = null; }
      if (flick) flick.kill();
      var from = ads[at];
      at += 1;
      flick = gsap.timeline({ onComplete: function () {
        timer = gsap.delayedCall(1.5, function () { timer = null; if (live) next(); });
      } });
      if (!first) flick.to(from, { scale: 0.94, duration: 0.3, ease: "power2.out" }, 0);
      // an even glide between ads: no slow start that reads as a stall
      flick.to(track, { y: function () { return place(at); }, duration: first ? 1.6 : 1.1, ease: first ? "power3.out" : "sine.inOut" }, 0)
           .to(ads[at], { scale: 1.06, duration: 0.5, ease: "back.out(1.8)" }, first ? 0.7 : 0.7);
    }
    rest();
    gsap.set(track, { y: 0 });
    next(true);

    var onResize = function () { if (!flick || !flick.isActive()) gsap.set(track, { y: place(at) }); };
    window.addEventListener("resize", onResize);
    ScrollTrigger.create({
      trigger: ".hero", start: "top bottom", end: "bottom top",
      onToggle: function (self) {
        live = self.isActive;
        if (live && !timer && flick && !flick.isActive()) next();
      }
    });
    gsap.to(".hero h1", { yPercent: -35, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });

    return function () {
      window.removeEventListener("resize", onResize);
      if (timer) timer.kill();
      if (flick) flick.kill();
      clones.forEach(function (c) { c.remove(); });
      gsap.set([track].concat(ads), { clearProps: "all" });
      split.revert();
    };
  }

  /* ---- Story: ad, tap, website, tap, enquiry ---- */
  function story(wide) {
    var section = $("#story");
    if (!section) return;
    section.classList.add("live");

    var stage = $(".stage", section);
    var W, H, card, d, cx, cy;
    var measure = function () {
      W = stage.clientWidth; H = stage.clientHeight;
      var top = 92 + W * 0.17;                    // phones: header, then the big word
      card = Math.round(wide ? Math.min(W * 0.36, H * 0.46, 400) : Math.min(W * 0.74, H - top - 190, 400));
      cy = Math.round(wide ? H / 2 + 24 : top + 95 + card / 2 + Math.max(0, H - top - 190 - card) / 2);
      d = Math.round(wide ? Math.min(W * 0.5, H * 0.8) : Math.min(W * 0.8, H * 0.36));
      section.style.setProperty("--cy", cy + "px");
      cx = Math.round(wide ? W * 0.75 : W / 2);   // the ad picture stays put and grows
      section.style.setProperty("--cx", cx + "px");
      section.style.setProperty("--card", card + "px");
      section.style.setProperty("--d", d + "px");
    };
    measure();
    ScrollTrigger.addEventListener("refreshInit", measure);

    var words = $$(".words span", section);
    var splits = words.map(function (w) { return SplitText.create(w, { type: "chars", mask: "chars", charsClass: "ch" }); });
    var copy = SplitText.create(".site-copy strong", { type: "words", mask: "words", wordsClass: "ln" });

    // Phones: the header covers much of the screen's width, so the website opens
    // below it. Keep in step with .live .stage in styles.css.
    var lid = wide ? 0 : 80;
    var cut = function (top, right, bottom, left, upper, lower) {
      return "inset(" + [top, right, bottom, left].join("px ") + "px round " +
        [upper, upper, lower, lower].join("px ") + "px)";
    };
    var closed = function () {
      return cut(cy - card / 2, W - cx - card / 2, H - cy - card / 2, cx - card / 2, 0, 0);
    };
    var opened = cut(lid, 0, 0, 0, wide ? 0 : 28, 0);
    var buttonSpot = function () {         // the website's own button, before any scaling
      var b = $(".site-button", section), el = b, x = b.offsetWidth * 0.62, y = b.offsetHeight * 0.6;
      while (el && el !== stage) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
      if (wide) y -= $(".site-copy", section).offsetHeight / 2;   // centred with translateY(-50%)
      return { x: x, y: y };
    };

    gsap.from($(".world", section), {
      y: function () { return H * 0.5; }, rotation: -9, ease: "none",
      scrollTrigger: { trigger: section, start: "top bottom", end: "top top", scrub: true, invalidateOnRefresh: true }
    });
    // moves the whole word; its letters belong to the timeline below
    gsap.from(words[0], {
      y: 70, autoAlpha: 0, duration: 0.8, ease: "expo.out",
      scrollTrigger: { trigger: section, start: "top 45%", toggleActions: "play none none reverse" }
    });

    // Starting states are set here, up front, so every letter waits its turn.
    var siteNav = $$(".site-nav-mock > *", section);
    var siteRest = $$(".site-copy p, .site-button", section);
    gsap.set(splits[1].chars.concat(splits[2].chars, copy.words), { yPercent: 130 });
    gsap.set(siteNav, { y: -90 });
    gsap.set(siteRest, { y: 40, autoAlpha: 0 });
    gsap.set(".live .toast", { y: -60, scale: 0.85, autoAlpha: 0 });

    var tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: { trigger: section, start: "top top", end: "bottom bottom", scrub: 0.5, invalidateOnRefresh: true }
    });

    // tap the ad
    tl.fromTo(".tap",
        { x: function () { return W * 0.92; }, y: function () { return H * 1.1; }, scale: 1 },
        { x: function () { return cx + card * 0.3; }, y: function () { return cy + card / 2 + 34; }, duration: 0.9, ease: "power3.out" }, 0.15)
      .to(".tap", { scale: 0.72, duration: 0.12 })
      .to(".chrome-bottom .ad-foot span", { scale: 0.92, backgroundColor: "#FF5B1F", duration: 0.12 }, "<")
      .to(".tap", { scale: 1.5, autoAlpha: 0, duration: 0.2 })
      .to(splits[0].chars, { yPercent: -130, duration: 0.45, stagger: 0.025, ease: "power3.in" }, "<-0.1")
      .to(splits[1].chars, { yPercent: 0, duration: 0.55, stagger: 0.025, ease: "power3.out" }, "<0.25")
      .addLabel("open", "+=0.35");

    // the picture opens into the whole website
    tl.fromTo(".live .site", { clipPath: closed }, { clipPath: opened, duration: 1.4, ease: "power3.inOut" }, "open")
      .fromTo(".chrome-top", { y: 0, autoAlpha: 1 }, { y: function () { return -H * 0.62; }, autoAlpha: 0, duration: 1.15, ease: "power3.inOut" }, "open")
      .fromTo(".chrome-bottom", { y: 0, autoAlpha: 1 }, { y: function () { return H * 0.62; }, autoAlpha: 0, duration: 1.15, ease: "power3.inOut" }, "open")
      .fromTo(".site-donut",
        { x: 0, y: 0, rotation: 0, scale: function () { return card * 0.8 / d; } },
        { x: 0, y: function () { return (wide ? H * 0.54 : H * 0.78) - cy; }, rotation: 250, scale: 1, duration: 1.6, ease: "power3.inOut" }, "open")
      .to(siteNav, { y: 0, duration: 0.5, stagger: 0.05, ease: "power3.out" }, "open+=1.05")
      .to(copy.words, { yPercent: 0, duration: 0.6, stagger: 0.09, ease: "power3.out" }, "open+=1.05")
      .to(siteRest, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.1, ease: "power3.out" }, "open+=1.35")
      .set(splits[1].chars, { autoAlpha: 0 }, "open+=1.6");

    // tap the website, get the enquiry
    tl.set(".tap", { x: function () { return W * 0.9; }, y: function () { return H * 1.1; }, scale: 1 }, "open+=2.1")
      .to(".tap", { autoAlpha: 1, duration: 0.05 }, "<")
      .to(".tap", { x: function () { return buttonSpot().x; }, y: function () { return buttonSpot().y; }, duration: 0.8, ease: "power3.out" }, "<")
      .to(".tap", { scale: 0.72, duration: 0.12 })
      .to(".site-button", { scale: 0.94, duration: 0.12 }, "<")
      .to(".tap", { scale: 1.5, autoAlpha: 0, duration: 0.2 })
      .to(".site-button", { scale: 1, duration: 0.2 }, "<")
      .addLabel("sent")
      .to(".live .world", { scale: wide ? 0.58 : 0.72, y: wide ? 94 : 94 - lid * 0.72, duration: 1.1, ease: "power3.inOut" }, "sent")
      .to(".live .site", { borderRadius: 48, duration: 0.4 }, "sent")
      .fromTo(".live .site", { clipPath: opened }, { clipPath: cut(lid, 0, 0, 0, 48, 48), duration: 0.4, immediateRender: false }, "sent")
      .to(".site-donut", { rotation: 330, duration: 1.4 }, "sent")
      .to(splits[2].chars, { yPercent: 0, duration: 0.6, stagger: 0.03, ease: "power3.out" }, "sent+=0.6")
      .to(".live .toast", { y: 0, scale: 1, autoAlpha: 1, duration: 0.45, ease: "back.out(1.8)" }, "sent+=0.85")
      .to({}, { duration: 0.6 });

    return function () {
      ScrollTrigger.removeEventListener("refreshInit", measure);
      gsap.set(siteNav.concat(siteRest, $(".toast", section)), { clearProps: "all" });
      splits.concat(copy).forEach(function (s) { s.revert(); });
      section.classList.remove("live");
    };
  }

  /* ---- Service panels ---- */
  function panels() {
    if (!$(".panels")) return;

    if (window.matchMedia("(min-width:1100px) and (min-height:760px)").matches) {
      gsap.to(".panel-ads > *", {
        scale: 0.92, yPercent: -6, ease: "none",
        scrollTrigger: { trigger: ".panel-sites", start: "top bottom", end: "top top", scrub: true }
      });
    }

    // three ads start equal, two are switched off, the best one takes the budget
    var v = $$(".variant");
    gsap.timeline({ repeat: -1, repeatDelay: 2.2, defaults: { duration: 0.7, ease: "power3.inOut" },
        scrollTrigger: { trigger: ".test", start: "top 80%", end: "bottom top", toggleActions: "play pause resume pause" } })
      .set(v, { scale: 1, opacity: 1 })
      .fromTo($$(".variant span"), { scaleX: 0.06 }, { scaleX: function (i) { return [0.42, 0.8, 0.3][i]; }, duration: 1.5, ease: "power2.out", stagger: 0.1 })
      .to([v[0], v[2]], { scale: 0.86, opacity: 0.35, stagger: 0.12 }, "+=0.2")
      .to(v[1], { scale: 1.16, ease: "back.out(1.6)" }, "<0.2")
      .to($(".art svg", v[1]), { rotation: 180, duration: 1.2 }, "<")
      .to($("span", v[1]), { scaleX: 1 }, "<")
      .to(v, { scale: 1, opacity: 1 }, "+=2");

    // both devices browse the same website
    $$(".mini").forEach(function (m) {
      gsap.to(m, {
        y: function () { return Math.min(0, m.parentNode.clientHeight - m.offsetHeight); },
        duration: 3.4, ease: "power2.inOut", repeat: -1, yoyo: true, repeatDelay: 1.1,
        scrollTrigger: { trigger: ".devices", start: "top 85%", end: "bottom top", toggleActions: "play pause resume pause", invalidateOnRefresh: true }
      });
    });
    gsap.from(".phone", { yPercent: 45, ease: "none", scrollTrigger: { trigger: ".devices", start: "top bottom", end: "center center", scrub: 0.6 } });
  }

  /* ---- Section headings rise line by line ---- */
  function headings() {
    $$(".panel h2, .work h2, .process h2, .faq h2, .contact h2, .quiz-intro h2").forEach(function (h) {
      SplitText.create(h, {
        type: "lines", mask: "lines", linesClass: "ln", autoSplit: true,
        onSplit: function (s) {
          return gsap.from(s.lines, {
            yPercent: 125, duration: 1.1, ease: "expo.out", stagger: 0.09,
            scrollTrigger: { trigger: h, start: "top 86%", once: true }
          });
        }
      });
    });
  }

  function rest() {
    // each step takes on full ink as it reaches the reader
    $$(".process li").forEach(function (li) {
      gsap.fromTo($("h3", li), { color: "#CBB7FF", x: 0 }, { color: "#24102B", x: 0, ease: "none",
        scrollTrigger: { trigger: li, start: "top 88%", end: "top 58%", scrub: true } });
    });
    if ($(".wordmark")) {
      var mark = SplitText.create(".wordmark", { type: "chars" });
      gsap.from(mark.chars, { yPercent: 105, ease: "power2.out", stagger: 0.08,
        scrollTrigger: { trigger: ".site-footer", start: "top bottom", end: "bottom bottom", scrub: 0.4 } });
    }
  }
})();
