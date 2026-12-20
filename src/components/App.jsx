import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
const ReactDOM = { createRoot, flushSync };
window.React = React;
window.ReactDOM = ReactDOM;

/* NOIR ATELIER — React front-end (MERN stack, front-end only for now).
   Same design, same CSS, same content and same animations as the original
   build — the look does not change, only the inside is now React components.
   No backend / database yet; booking confirms on screen only, as before.

   Picture loading sequence (same rule as the other sites):
   pictures never load all at once. The hero car loads first; after that,
   whichever picture is nearest the screen loads next, so as you scroll the
   pictures ahead of you are already loading; a finish you tap in the finish
   room jumps the queue; everything else keeps loading strictly one-by-one
   in idle time, and background loading pauses while you scroll, so the
   page never stalls. */
(function () {
  "use strict";
  var h = React.createElement;
  var useState = React.useState, useEffect = React.useEffect, useRef = React.useRef;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var seg = function (p, a, b) { return clamp((p - a) / (b - a), 0, 1); };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var money = function (n) { return "$" + Math.round(n).toLocaleString(); };

  /* ---------------- picture loading sequence ----------------
     Priorities: 0 hero · 1 finish tapped by the user · 5 near the viewport
     while scrolling (nearest first) · 50 background, idle only.
     Strictly ONE picture downloads at a time. */
  var ImgLoader = (function () {
    var cache = {}, queue = [], active = 0, seq = 0;
    var bgOrder = [], lastScroll = 0, idleTimer = null;
    window.addEventListener("scroll", function () { lastScroll = Date.now(); }, { passive: true });

    function entry(url) {
      if (!cache[url]) cache[url] = { url: url, state: "idle", prio: 99, order: seq++, waiters: [], imgs: [] };
      return cache[url];
    }
    function apply(img) {
      var u = img.getAttribute("data-src");
      if (u && img.getAttribute("src") !== u) img.src = u;
      img.classList.add("ld");
    }
    function distance(e) {
      var best = 1e9;
      e.imgs.forEach(function (img) {
        if (!img.isConnected) return;
        var r = img.getBoundingClientRect();
        var d = r.bottom < 0 ? -r.bottom : (r.top > window.innerHeight ? r.top - window.innerHeight : 0);
        if (d < best) best = d;
      });
      return best;
    }
    function pump() {
      if (active >= 1 || !queue.length) return; /* strictly one-by-one */
      /* nearest picture first — re-sorted before every load, so scrolling
         reorders what comes next */
      queue.sort(function (a, b) {
        return a.prio - b.prio || distance(a) - distance(b) || a.order - b.order;
      });
      var e = queue[0];
      if (e.prio >= 50 && Date.now() - lastScroll < 300) { scheduleIdle(); return; }
      queue.shift();
      start(e);
    }
    function start(e) {
      e.state = "loading"; active++;
      var im = new Image(); im.decoding = "async";
      var settled = false;
      var timer = setTimeout(finish, 10000); /* a stuck picture never blocks the queue */
      function finish() {
        if (settled) return; settled = true; clearTimeout(timer);
        e.state = "done"; active--;
        e.imgs.forEach(apply);
        e.waiters.forEach(function (f) { f(); });
        e.waiters = [];
        pump(); scheduleIdle();
      }
      im.onload = finish;
      im.onerror = finish;
      im.src = e.url;
    }
    function request(url, prio, cb) {
      var e = entry(url);
      if (e.state === "done") { e.imgs.forEach(apply); if (cb) cb(); return; }
      if (prio < e.prio) e.prio = prio;
      if (cb) e.waiters.push(cb);
      if (e.state === "idle") { e.state = "queued"; queue.push(e); }
      pump();
    }
    var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { request(en.target.getAttribute("data-src"), 5); io.unobserve(en.target); }
      });
    }, { rootMargin: "150% 0px 150% 0px" }) : null;

    function scheduleIdle() {
      if (idleTimer) return;
      var run = function () {
        idleTimer = null;
        if (Date.now() - lastScroll < 300) { scheduleIdle(); return; } /* don't compete with scrolling */
        pump();
        if (active > 0) return;
        for (var i = 0; i < bgOrder.length; i++) {
          var e = entry(bgOrder[i]);
          if (e.state === "idle") { request(e.url, 50); return; }
        }
      };
      idleTimer = setTimeout(function () {
        if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 1500 });
        else run();
      }, 400);
    }
    return {
      watch: function (img, url, opts) {
        opts = opts || {};
        var e = entry(url);
        if (e.imgs.indexOf(img) < 0) e.imgs.push(img);
        if (bgOrder.indexOf(url) < 0) bgOrder.push(url);
        if (img._watched === url) { if (e.state === "done") apply(img); return; }
        img._watched = url;
        img.setAttribute("data-src", url);
        if (e.state === "done") { apply(img); return; }
        if (opts.now) { img.setAttribute("fetchpriority", "high"); request(url, 0); }
        else if (io) io.observe(img);
        scheduleIdle();
      },
      request: request
    };
  })();
  function imgRef(url, opts) {
    return function (el) { if (el) ImgLoader.watch(el, url, opts); };
  }

  /* ---------------- data (identical to the original) ---------------- */
  var CHAPTERS = [
    { img: "/assets/img-02.jpg", alt: "Thick foam sliding down a dark car fender and headlight", num: "01",
      title: "Foam & decontamination",
      body: "pH-neutral foam, iron fallout removal and clay — the paint is stripped back to bare truth before correction begins.",
      tags: ["Two-bucket wash", "Iron removal", "Clay bar"], from: null, included: "Included in every commission" },
    { img: "/assets/img-03.jpg", alt: "Dual-action polisher working across glossy black paint", num: "02",
      title: "Paint correction",
      body: "Swirls, holograms and light scratches machined away in measured stages. We chase the last five percent other shops leave behind.",
      tags: ["Paint-depth mapped", "Up to 3 stages", "Panel wipe verified"], from: "$899" },
    { img: "/assets/img-04.jpg", alt: "Water beading tightly on ceramic-coated black paint", num: "03",
      title: "Ceramic armour",
      body: "A 9H ceramic layer cured under infrared lamps. Water doesn't sit on this paint — it runs from it.",
      tags: ["5 or 9-year warranty", "IR cured", "Annual inspection"], from: "$1,899" },
    { img: "/assets/img-05.jpg", alt: "Forged wheel and orange brake caliper in close-up", num: "04",
      title: "Wheels & calipers",
      body: "Wheels removed, barrels corrected and ceramic-coated. Calipers detailed by hand — the detail people photograph.",
      tags: ["Wheels-off service", "Barrel coating", "Tyre dressing, matte"], from: "$449" },
    { img: "/assets/img-06.webp", alt: "Leather steering wheel and cockpit after interior detailing", num: "05",
      title: "The cabin",
      body: "Leather fed, not shined. Alcantara revived, piano black corrected, every switch and seam cleaned with brushes, not blasts.",
      tags: ["Leather conditioning", "Steam sanitation", "Glass, streak-free"], from: "$549" }
  ];
  var FINISHES = [
    { name: "Obsidian Black", note: "Factory paint, corrected to a mirror", img: "/assets/img-07.webp",
      sw: "linear-gradient(135deg,#3a3d40,#050606)", add: 0 },
    { name: "British Racing", note: "Deep green wrap, gloss finish", img: "/assets/img-08.webp",
      sw: "linear-gradient(135deg,#1e5c3f,#06231a)", add: 3400 },
    { name: "Bordeaux Night", note: "Wine-red wrap with a black cherry flip", img: "/assets/img-09.webp",
      sw: "linear-gradient(135deg,#7a1226,#2a040d)", add: 3400 },
    { name: "Midnight Circuit", note: "Electric blue wrap, satin sheen", img: "/assets/img-10.webp",
      sw: "linear-gradient(135deg,#1c4fd8,#071a4d)", add: 3400 },
    { name: "Champagne Steel", note: "Liquid-metal silver wrap", img: "/assets/img-11.webp",
      sw: "linear-gradient(135deg,#e8e2d4,#8f8a7c)", add: 3800 }
  ];
  var PROTS = [
    { name: "Ceramic — 5 year", desc: "Two layers, IR cured, annual inspection included", price: 1899, days: 2 },
    { name: "Ceramic — 9 year", desc: "Flagship coating, four layers, written warranty", price: 2899, days: 3 },
    { name: "Full-body PPF", desc: "Self-healing film over every painted panel", price: 6499, days: 5 }
  ];
  var SIZES = [
    { name: "Coupe / Sedan", mult: 1 }, { name: "SUV / Truck", mult: 1.25 }, { name: "Exotic / Widebody", mult: 1.45 }
  ];
  var SLOTS = ["8:00 AM", "9:00 AM", "11:00 AM", "1:00 PM", "3:00 PM"];

  /* ---------------- components (markup identical to the original) ---------------- */
  function Loader(props) {
    if (props.gone) return null;
    return h("div", { id: "loader", className: props.done ? "done" : "", "aria-hidden": "true" },
      h("div", { className: "row mono" },
        h("span", null, "Noir Atelier"), h("span", null, "Miami — Est. 2016")),
      h("div", { className: "big" }, "NOIR", h("span", null, ".")),
      h("div", { id: "loadbar" }, h("i", { ref: props.barRef })),
      h("div", { className: "row mono" },
        h("span", null, "Turning on the lights"),
        h("span", { id: "loadPct", ref: props.pctRef }, "0%")));
  }

  function Nav() {
    return h("nav", null,
      h("div", { className: "logo" }, "NOIR", h("em", null, "."), "ATELIER"),
      h("div", { className: "navlinks mono" },
        h("a", { href: "#film" }, "The Film"),
        h("a", { href: "#atelier" }, "Atelier"),
        h("a", { href: "#finish" }, "Finish Room"),
        h("a", { className: "reserve-link", href: "#reserve" }, "Reserve")));
  }

  function Film() {
    return h("header", { id: "film" },
      h("div", { className: "stage" },
        h("div", { className: "carwrap", id: "carwrap" },
          h("img", { className: "car", id: "heroCar", ref: imgRef("/assets/img-07.webp", { now: true }),
            alt: "Black Porsche 911 in profile under studio light on a reflective dark floor" })),
        h("div", { className: "shade" }),
        h("div", { id: "sweep" }),
        h("canvas", { id: "dust" }),
        h("div", { className: "hero-copy", id: "heroCopy" },
          h("p", { className: "mono", style: { color: "var(--accent)", marginBottom: "18px" } },
            "Paint correction · Ceramic · PPF · Wrap"),
          h("h1", null,
            h("span", { className: "line" }, h("span", null, "Light reveals")),
            h("span", { className: "line" }, h("span", null,
              h("span", { className: "serif" }, "everything.")))),
          h("div", { className: "hero-meta mono" },
            h("span", null, "Scroll — the film is yours"),
            h("span", null, "One car. One bay. No shortcuts."))),
        h("div", { className: "caption", id: "cap1" },
          h("p", { className: "mono" }, "01 — Inspection"),
          h("h3", null, "Every swirl confesses under light"),
          h("p", null, "We read your paint panel by panel under calibrated studio lighting before a single pad touches it.")),
        h("div", { className: "caption", id: "cap2" },
          h("p", { className: "mono" }, "02 — Correction"),
          h("h3", null, "Depth you can fall into"),
          h("p", null, "Multi-stage machine polishing removes years of wash damage — measured in microns, finished by eye.")),
        h("div", { className: "caption", id: "cap3" },
          h("p", { className: "mono" }, "03 — Protection"),
          h("h3", null, "Protected for years, not weekends"),
          h("p", null, "Ceramic and film locked over a perfected surface. Then the lights go down, and the car leaves like this."),
          h("a", { href: "#finish" }, "Build your finish ↓")),
        h("div", { className: "film-hud mono" },
          h("span", { id: "filmPct" }, "00"), " / 100", h("br"),
          h("span", { id: "filmScene" }, "Scene — Arrival")),
        h("div", { className: "scrollhint mono", id: "scrollhint" },
          h("span", null, "Scroll"), h("i", null))));
  }

  function Marquee() {
    function run(key) {
      return h("span", { key: key },
        "Paint Correction ", h("b", null, "·"), " Ceramic ", h("b", null, "·"), " ",
        h("span", { className: "o" }, "PPF Film"), " ", h("b", null, "·"), " Colour Wrap ", h("b", null, "·"), " ",
        h("span", { className: "o" }, "Wheels-Off"), " ", h("b", null, "·"), " Interior Atelier ", h("b", null, "·"), " ");
    }
    return h("div", { className: "marquee", "aria-hidden": "true" },
      h("div", { className: "track", id: "mqTrack" }, run("a"), run("b")));
  }

  function Chapters() {
    return h("section", { id: "atelier" },
      h("div", { className: "sec-head reveal" },
        h("h2", null, "The atelier", h("br"), h("span", { className: "serif" }, "process")),
        h("p", { className: "mono" }, "Five stages · 2–5 days", h("br"), "One technician, start to finish")),
      CHAPTERS.map(function (c) {
        return h("article", { className: "chapter reveal", key: c.num },
          h("div", { className: "ph" },
            h("img", { ref: imgRef(c.img), alt: c.alt })),
          h("div", null,
            h("div", { className: "num" }, c.num),
            h("h3", null, c.title),
            h("p", null, c.body),
            h("div", { className: "tags" },
              c.tags.map(function (t) { return h("span", { key: t }, t); })),
            c.from
              ? h("p", { className: "from" }, h("span", null, "From"), " ", h("b", null, c.from))
              : h("p", { className: "from" }, h("span", null, c.included))));
      }));
  }

  function Proof(props) {
    return h("section", { id: "proof" },
      h("div", { className: "sec-head reveal" },
        h("h2", null, "Drag the", h("br"), h("span", { className: "serif" }, "difference")),
        h("p", { className: "mono" }, "Same car · Same light", h("br"), "Before / after correction")),
      h("div", { className: "ba reveal", id: "ba", role: "slider",
          "aria-label": "Before and after comparison slider",
          "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "50", tabIndex: 0,
          ref: props.baRef,
          onPointerDown: props.onPointerDown, onPointerMove: props.onPointerMove,
          onPointerUp: props.onPointerUp, onKeyDown: props.onKeyDown },
        h("img", { className: "before", ref: imgRef("/assets/img-07.webp"),
          alt: "The car before paint correction, dull and grey" }),
        h("div", { className: "afterwrap", id: "afterWrap", ref: props.afterRef },
          h("img", { ref: imgRef("/assets/img-07.webp"),
            alt: "The car after paint correction, deep black gloss" })),
        h("span", { className: "tag l mono" }, "Before"),
        h("span", { className: "tag r mono" }, "After — Noir"),
        h("div", { className: "handle", id: "baHandle", ref: props.handleRef },
          h("div", { className: "knob" }, "⇔"))),
      h("div", { className: "stats" },
        h("div", { className: "stat reveal" },
          h("b", null, h("span", { "data-count": "1400" }, "0"), h("i", null, "+")),
          h("span", null, "cars through the bay")),
        h("div", { className: "stat reveal" },
          h("b", null, h("span", { "data-count": "9" }, "0"), h("i", null, "yr")),
          h("span", null, "ceramic warranty, in writing")),
        h("div", { className: "stat reveal" },
          h("b", null, h("span", { "data-count": "38" }, "0"), h("i", null, "h")),
          h("span", null, "average flagship commission")),
        h("div", { className: "stat reveal" },
          h("b", null, "4.9", h("i", null, "★")),
          h("span", null, "from 612 verified owners"))));
  }

  function FinishRoom(props) {
    var f = FINISHES[props.selF], t = props.totals;
    return h("section", { id: "finish" },
      h("div", { className: "sec-head reveal" },
        h("h2", null, "The finish", h("br"), h("span", { className: "serif" }, "room")),
        h("p", { className: "mono" }, "Choose a finish · Choose protection", h("br"), "Price updates live")),
      h("div", { className: "finish-grid" },
        h("div", { className: "stagebox reveal" },
          FINISHES.map(function (fin, i) {
            return h("img", { key: fin.name,
              className: "finish-layer" + (i === props.displayedF ? " on" : ""),
              ref: imgRef(fin.img),
              alt: i === 0 ? "Studio preview of your chosen finish on the coupe" : "" });
          }),
          h("div", { id: "glow" }),
          h("div", { className: "fname" },
            h("span", { className: "mono", style: { color: "var(--accent)" } }, "Now viewing"),
            h("b", { id: "finishName" }, f.name),
            h("span", { id: "finishNote" }, f.note + (f.add ? " · +" + money(f.add) : "")))),
        h("div", { className: "panel reveal" },
          h("h4", { className: "mono" }, "01 — Finish"),
          h("div", { className: "swatches", id: "swatches" },
            FINISHES.map(function (fin, i) {
              return h("button", { key: fin.name, type: "button",
                  className: "sw" + (i === props.selF ? " on" : ""),
                  "aria-label": fin.name,
                  onClick: function () { props.onFinish(i); } },
                h("i", { style: { background: fin.sw } }));
            })),
          h("h4", { className: "mono" }, "02 — Protection"),
          h("div", { className: "opts", id: "protOpts" },
            PROTS.map(function (p, i) {
              return h("button", { key: p.name, type: "button",
                  className: "opt" + (i === props.selP ? " on" : ""),
                  onClick: function () { props.onProt(i); } },
                h("span", null, h("b", null, p.name), h("small", null, p.desc)),
                h("span", { className: "price" }, money(p.price)));
            })),
          h("h4", { className: "mono" }, "03 — Vehicle size"),
          h("div", { className: "sizes", id: "sizeOpts" },
            SIZES.map(function (s, i) {
              return h("button", { key: s.name, type: "button",
                  className: "size" + (i === props.selS ? " on" : ""),
                  onClick: function () { props.onSize(i); } }, s.name);
            })),
          h("div", { className: "totalbox" },
            h("div", { className: "row" },
              h("span", null, "Time in the bay"),
              h("b", { id: "daysOut", style: { color: "var(--ink)" } }, t.days + " days")),
            h("div", { className: "row" },
              h("span", null, "Deposit to reserve (20%)"),
              h("b", { id: "depositOut", style: { color: "var(--ink)" } }, money(t.deposit))),
            h("div", { className: "grand" },
              h("span", { className: "mono", style: { color: "var(--dim)" } }, "Total"),
              h("b", { id: "totalOut" }, money(t.total))),
            h("button", { className: "cta", id: "toReserve", type: "button",
              onClick: props.onReserve }, "Reserve this finish →")))));
  }

  function Reserve(props) {
    var t = props.totals;
    function row(label, value, id, style) {
      return h("div", { className: "row", style: style || null },
        h("span", null, label), h("b", { id: id }, value));
    }
    return h("section", { id: "reserve" },
      h("div", { className: "sec-head reveal" },
        h("h2", null, "Reserve", h("br"), h("span", { className: "serif" }, "the bay")),
        h("p", { className: "mono" }, "Two commissions per week", h("br"), "Next opening shown live")),
      h("div", { className: "reserve-grid" },
        h("form", { id: "bookForm", noValidate: true, onSubmit: props.onSubmit },
          h("div", { className: "field" },
            h("label", { className: "mono", htmlFor: "fName" }, "Your name"),
            h("input", { id: "fName", type: "text", autoComplete: "name", placeholder: "Alex Rivera",
              value: props.name, onChange: function (e) { props.setName(e.target.value); } })),
          h("div", { className: "field" },
            h("label", { className: "mono", htmlFor: "fCar" }, "Your car"),
            h("input", { id: "fCar", type: "text", placeholder: "Porsche 911 Carrera S",
              value: props.car, onChange: function (e) { props.setCar(e.target.value); } })),
          h("div", { className: "field" },
            h("label", { className: "mono", htmlFor: "fDate" }, "Drop-off date"),
            h("input", { id: "fDate", type: "date", min: props.dateMin, value: props.date,
              onChange: function (e) { props.setDate(e.target.value); } })),
          h("div", { className: "field" },
            h("label", { className: "mono" }, "Drop-off time"),
            h("div", { className: "slots", id: "slots" },
              SLOTS.map(function (s) {
                return h("button", { key: s, type: "button",
                  className: "slot" + (s === props.slot ? " on" : ""),
                  onClick: function () { props.setSlot(s); } }, s);
              }))),
          h("button", { className: "cta", type: "submit", id: "bookBtn" }, props.bookLabel),
          h("p", { id: "bookMsg", role: "status",
            style: { display: props.msg ? "block" : "none" } }, props.msg),
          h("button", { className: "ghostbtn", type: "button", id: "copyBtn",
            style: { display: props.showCopy ? "inline-block" : "none" },
            onClick: props.onCopy }, props.copyLabel)),
        h("aside", { className: "summary reveal" },
          h("h3", null, "Your commission"),
          row("Finish", FINISHES[props.selF].name, "sFinish"),
          row("Protection", PROTS[props.selP].name, "sProt"),
          row("Vehicle", SIZES[props.selS].name, "sSize"),
          row("Time in bay", t.days + " days", "sDays"),
          row("Deposit due", money(t.deposit), "sDeposit"),
          h("div", { className: "row", style: { border: "0" } },
            h("span", null, "Total"),
            h("b", { id: "sTotal", style: { fontSize: "24px" } }, money(t.total))),
          h("p", { style: { color: "var(--dim)", lineHeight: "1.65", marginTop: "18px" } },
            "Every commission includes foam decontamination, paint-depth mapping, a photo report at each stage, and a final walk-around under the lights with you."))));
  }

  function Footer() {
    return h("footer", null,
      h("div", { className: "huge" }, "Drive out", h("br"),
        h("span", { className: "serif" }, "unrecognisable.")),
      h("div", { className: "cols" },
        h("div", null, "NOIR ATELIER", h("br"), "2140 NW 7th Ave, Miami, FL", h("br"), "By appointment only"),
        h("div", null,
          h("a", { href: "#film" }, "The Film"), h("br"),
          h("a", { href: "#atelier" }, "Atelier"), h("br"),
          h("a", { href: "#finish" }, "Finish Room"), h("br"),
          h("a", { href: "#reserve" }, "Reserve")),
        h("div", null,
          h("a", { href: "tel:+13055550194" }, "(305) 555-0194"), h("br"),
          h("a", { href: "mailto:bay@noiratelier.example" }, "bay@noiratelier.example"), h("br"),
          "Mon–Sat · 8:00–18:00")));
  }

  function MobileBar(props) {
    return h("div", { id: "mobileBar" },
      h("div", null,
        h("span", null, "Your finish"),
        h("b", { id: "barTotal" }, money(props.total))),
      h("a", { href: "#reserve" }, "Reserve"));
  }

  /* ---------------- app ---------------- */
  function App() {
    var selFState = useState(0), selF = selFState[0], setSelF = selFState[1];
    var dispState = useState(0), displayedF = dispState[0], setDisplayedF = dispState[1];
    var selPState = useState(1), selP = selPState[0], setSelP = selPState[1];
    var selSState = useState(0), selS = selSState[0], setSelS = selSState[1];
    var slotState = useState("9:00 AM"), slot = slotState[0], setSlot = slotState[1];
    var nameState = useState(""), name = nameState[0], setName = nameState[1];
    var carState = useState(""), car = carState[0], setCar = carState[1];
    var minDate = new Date(); minDate.setDate(minDate.getDate() + 2);
    var dateMin = minDate.toISOString().slice(0, 10);
    var dateState = useState(dateMin), date = dateState[0], setDate = dateState[1];
    var msgState = useState(null), msg = msgState[0], setMsg = msgState[1];
    var copyState = useState("Copy booking summary"), copyLabel = copyState[0], setCopyLabel = copyState[1];
    var showCopyState = useState(false), showCopy = showCopyState[0], setShowCopy = showCopyState[1];
    var bookState = useState("Request this slot"), bookLabel = bookState[0], setBookLabel = bookState[1];
    var loaderDoneState = useState(false), loaderDone = loaderDoneState[0], setLoaderDone = loaderDoneState[1];
    var loaderGoneState = useState(false), loaderGone = loaderGoneState[0], setLoaderGone = loaderGoneState[1];

    var loadBarRef = useRef(null), loadPctRef = useRef(null);
    var baRef = useRef(null), afterRef = useRef(null), handleRef = useRef(null);
    var draggingRef = useRef(false), summaryRef = useRef(""), selFRef = useRef(0);

    function totals() {
      var base = PROTS[selP].price + FINISHES[selF].add;
      var total = Math.round(base * SIZES[selS].mult / 10) * 10 - 1;
      return { total: total, deposit: Math.round(total * .2),
               days: PROTS[selP].days + (FINISHES[selF].add ? 2 : 0) };
    }
    var t = totals();

    function onFinish(i) {
      selFRef.current = i;
      setSelF(i);
      /* the tapped finish jumps the picture queue; the stage crossfades
         only once its picture has actually arrived */
      ImgLoader.request(FINISHES[i].img, 1, function () {
        if (selFRef.current === i) setDisplayedF(i);
      });
    }
    function onReserve() {
      document.getElementById("reserve").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
    }
    function onSubmit(e) {
      e.preventDefault();
      var nm = name.trim(), cr = car.trim();
      if (!nm || !cr || !date) {
        setMsg(h(React.Fragment, null, "Almost — add your ", h("b", null, "name"), ", your ",
          h("b", null, "car"), " and a ", h("b", null, "drop-off date"),
          ", then request the slot again."));
        return;
      }
      var tt = totals();
      var ref = "NOIR-" + Math.random().toString(36).slice(2, 7).toUpperCase();
      var dateStr = new Date(date + "T12:00:00").toLocaleDateString("en-US",
        { weekday: "long", month: "long", day: "numeric" });
      summaryRef.current = "NOIR ATELIER booking " + ref + "\n" + nm + " — " + cr +
        "\nFinish: " + FINISHES[selF].name +
        "\nProtection: " + PROTS[selP].name + " (" + SIZES[selS].name + ")" +
        "\nDrop-off: " + dateStr + " at " + slot +
        "\nTime in bay: " + tt.days + " days\nTotal: " + money(tt.total) +
        " · Deposit: " + money(tt.deposit);
      setMsg(h(React.Fragment, null, "Request received, ", h("b", null, nm.split(" ")[0]),
        ". Reference ", h("b", null, ref), " — " + cr + " is pencilled in for ",
        h("b", null, dateStr + " at " + slot),
        ". We confirm within one business day; the " + money(tt.deposit) +
        " deposit is only due once your slot is confirmed."));
      setShowCopy(true);
      setBookLabel("Slot requested ✓");
    }
    function onCopy() {
      function done() {
        setCopyLabel("Copied ✓");
        setTimeout(function () { setCopyLabel("Copy booking summary"); }, 2000);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summaryRef.current).then(done).catch(done);
      } else done();
    }

    /* before / after slider */
    function setBA(clientX) {
      var ba = baRef.current; if (!ba) return;
      var r = ba.getBoundingClientRect();
      var p = clamp((clientX - r.left) / r.width, 0, 1);
      if (afterRef.current) afterRef.current.style.clipPath = "inset(0 0 0 " + (p * 100) + "%)";
      if (handleRef.current) handleRef.current.style.left = (p * 100) + "%";
      ba.setAttribute("aria-valuenow", Math.round(p * 100));
    }
    var baHandlers = {
      baRef: baRef, afterRef: afterRef, handleRef: handleRef,
      onPointerDown: function (e) {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        setBA(e.clientX);
      },
      onPointerMove: function (e) { if (draggingRef.current) setBA(e.clientX); },
      onPointerUp: function () { draggingRef.current = false; },
      onKeyDown: function (e) {
        var ba = baRef.current; if (!ba) return;
        var v = +ba.getAttribute("aria-valuenow");
        if (e.key === "ArrowLeft") v -= 4;
        else if (e.key === "ArrowRight") v += 4;
        else return;
        var r = ba.getBoundingClientRect();
        setBA(r.left + r.width * clamp(v, 0, 100) / 100);
      }
    };

    /* preloader — identical timing to the original */
    useEffect(function () {
      var pct = 0;
      var tick = setInterval(function () {
        pct = Math.min(100, pct + Math.random() * 16 + 6);
        if (loadBarRef.current) loadBarRef.current.style.width = pct + "%";
        if (loadPctRef.current) loadPctRef.current.textContent = Math.floor(pct) + "%";
        if (pct >= 100) {
          clearInterval(tick);
          setTimeout(function () {
            setLoaderDone(true);
            document.body.classList.add("ready");
            setTimeout(function () { setLoaderGone(true); }, 1100);
          }, 260);
        }
      }, 110);
      return function () { clearInterval(tick); };
    }, []);

    /* hero film, dust, reveals, counters — the original motion, unchanged */
    useEffect(function () {
      var $ = function (s) { return document.querySelector(s); };
      var film = $("#film"), carEl = $("#heroCar"), wrap = $("#carwrap"), sweep = $("#sweep"),
          heroCopy = $("#heroCopy"), caps = [$("#cap1"), $("#cap2"), $("#cap3")],
          filmPct = $("#filmPct"), filmScene = $("#filmScene"), hint = $("#scrollhint"),
          navEl = document.querySelector("nav"), mobileBar = $("#mobileBar"),
          reserveEl = $("#reserve"), progress = $("#progress"), stage = document.querySelector(".stage");
      var target = 0, current = 0, raf = 0, dustRaf = 0;

      function readScroll() {
        var r = film.getBoundingClientRect();
        target = clamp(-r.top / (r.height - window.innerHeight), 0, 1);
        navEl.classList.toggle("scrolled", window.scrollY > 30);
        var pastFilm = window.scrollY > film.offsetTop + film.offsetHeight - window.innerHeight * 0.65;
        var atReserve = reserveEl.getBoundingClientRect().top < window.innerHeight * 0.8;
        mobileBar.classList.toggle("show", pastFilm && !atReserve);
        var doc = document.documentElement;
        var p = window.scrollY / (doc.scrollHeight - window.innerHeight);
        progress.style.width = (clamp(p, 0, 1) * 100) + "%";
      }
      window.addEventListener("scroll", readScroll, { passive: true });
      window.addEventListener("resize", readScroll);
      readScroll();

      function renderFilm(p) {
        var push = ease(seg(p, .30, .58)), pull = ease(seg(p, .66, .92));
        var scale = lerp(1.06, 2.35, push); scale = lerp(scale, 1.02, pull);
        var x = lerp(0, 16, push); x = lerp(x, 0, pull);
        var y = lerp(0, 10, push); y = lerp(y, 0, pull);
        carEl.style.transform = "scale(" + scale + ") translate(" + x + "%," + y + "%)";
        var bright = lerp(.42, 1.02, ease(seg(p, .06, .34)));
        bright = lerp(bright, 1.06, pull);
        var sat = lerp(.55, 1.05, ease(seg(p, .1, .4)));
        carEl.style.filter = "brightness(" + bright + ") saturate(" + sat + ") contrast(1.04)";
        var sw = seg(p, .16, .46);
        sweep.style.opacity = (sw > 0 && sw < 1) ? Math.sin(sw * Math.PI) * .9 : 0;
        sweep.style.transform = "translateX(" + lerp(-55, 55, sw) + "%)";
        var out = ease(seg(p, .10, .26));
        heroCopy.style.opacity = 1 - out;
        heroCopy.style.transform = "translateY(" + (-70 * out) + "px)";
        hint.style.opacity = 1 - seg(p, 0, .06);
        caps[0].classList.toggle("on", p > .24 && p < .48);
        caps[1].classList.toggle("on", p >= .48 && p < .70);
        caps[2].classList.toggle("on", p >= .78);
        filmPct.textContent = String(Math.round(p * 100)).padStart(2, "0");
        filmScene.textContent = "Scene — " + (p < .24 ? "Arrival" : p < .48 ? "Inspection" :
          p < .70 ? "Correction" : p < .9 ? "Protection" : "The Reveal");
      }
      function loop() {
        current = reduced ? target : lerp(current, target, .085);
        if (Math.abs(target - current) < .0004) current = target;
        renderFilm(current);
        raf = requestAnimationFrame(loop);
      }
      raf = requestAnimationFrame(loop);

      function onPointerMove(e) {
        if (reduced) return;
        var r = stage.getBoundingClientRect();
        var dx = (e.clientX - r.left) / r.width - .5, dy = (e.clientY - r.top) / r.height - .5;
        wrap.style.transform = "translate(" + (-dx * 14) + "px," + (-dy * 10) + "px)";
      }
      stage.addEventListener("pointermove", onPointerMove);

      var cv = $("#dust"), ctx = cv.getContext("2d"), parts = [];
      function sizeCanvas() { cv.width = stage.clientWidth; cv.height = stage.clientHeight; }
      sizeCanvas();
      window.addEventListener("resize", sizeCanvas);
      for (var i = 0; i < 70; i++) parts.push({ x: Math.random(), y: Math.random(),
        r: Math.random() * 1.8 + .4, s: Math.random() * .00045 + .00012, o: Math.random() * .5 + .15 });
      (function dust() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        parts.forEach(function (pt) {
          pt.y -= pt.s; if (pt.y < -.02) { pt.y = 1.02; pt.x = Math.random(); }
          ctx.beginPath(); ctx.arc(pt.x * cv.width, pt.y * cv.height, pt.r, 0, 7);
          ctx.fillStyle = "rgba(237,232,223," + (pt.o * (0.4 + current)) + ")"; ctx.fill();
        });
        if (!reduced) dustRaf = requestAnimationFrame(dust);
      })();

      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add("in"); io.unobserve(e.target);
          e.target.querySelectorAll("[data-count]").forEach(function (el) {
            var end = +el.getAttribute("data-count"), t0 = null;
            function step(ts) {
              if (!t0) t0 = ts;
              var k = clamp((ts - t0) / 1600, 0, 1);
              el.textContent = Math.round(end * ease(k)).toLocaleString();
              if (k < 1) requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
          });
        });
      }, { threshold: .18 });
      document.querySelectorAll(".reveal").forEach(function (el) { io.observe(el); });

      return function () {
        window.removeEventListener("scroll", readScroll);
        window.removeEventListener("resize", readScroll);
        window.removeEventListener("resize", sizeCanvas);
        stage.removeEventListener("pointermove", onPointerMove);
        cancelAnimationFrame(raf); cancelAnimationFrame(dustRaf);
        io.disconnect();
      };
    }, []);

    return h(React.Fragment, null,
      h(Loader, { done: loaderDone, gone: loaderGone, barRef: loadBarRef, pctRef: loadPctRef }),
      h("div", { className: "grain", "aria-hidden": "true" }),
      h("div", { id: "progress" }),
      h(Nav),
      h(Film),
      h(Marquee),
      h(Chapters),
      h(Proof, baHandlers),
      h(FinishRoom, { selF: selF, displayedF: displayedF, selP: selP, selS: selS, totals: t,
        onFinish: onFinish, onProt: setSelP, onSize: setSelS, onReserve: onReserve }),
      h(Reserve, { selF: selF, selP: selP, selS: selS, totals: t, slot: slot, setSlot: setSlot,
        name: name, setName: setName, car: car, setCar: setCar,
        date: date, setDate: setDate, dateMin: dateMin,
        msg: msg, bookLabel: bookLabel, showCopy: showCopy, copyLabel: copyLabel,
        onSubmit: onSubmit, onCopy: onCopy }),
      h(Footer),
      h(MobileBar, { total: t.total }));
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(App));
})();
