/* 진도 저장소 — 이 기기의 localStorage에 저장하고, 저장할 때마다 onSave 콜백(sync.js)이 서버로 올린다. */
(function () {
  "use strict";
  var KEY = "llmstudy.v1";
  var REVIEW_GAPS = [1, 2, 4, 7, 15]; // 복습 상자별 다음 복습까지 일수

  function blank() {
    return { v: 1, xp: 0, done: {}, days: {}, review: {}, cards: [], open: {}, dev: {} };
  }
  // 기기 ID: XP·학습 시간은 기기별로 따로 세고 합계를 낸다(두 기기에서 동시에 공부해도 덜 세지 않게).
  var DEV = (function () {
    try {
      var d = localStorage.getItem("llmstudy.dev");
      if (!/^d[a-z0-9]{10}$/.test(d || "")) { d = "d" + Math.random().toString(36).slice(2, 12).padEnd(10, "0"); localStorage.setItem("llmstudy.dev", d); }
      return d;
    } catch (e) { return "dlocal00000"; }
  })();
  var DAY_F = ["xp", "lessons", "rev", "min"];
  function num(x) { x = Number(x); return isFinite(x) && x > 0 ? Math.floor(x) : 0; }
  function recompute(s) { // dev 칸들의 합으로 xp·days를 다시 만든다
    var ids = Object.keys(s.dev); if (!ids.length) return s;
    s.xp = 0; s.days = {};
    ids.forEach(function (id) {
      s.xp += s.dev[id].xp;
      Object.keys(s.dev[id].days).forEach(function (d) {
        var cur = s.days[d] || { xp: 0, lessons: 0, rev: 0, min: 0 }, v = s.dev[id].days[d];
        DAY_F.forEach(function (f) { cur[f] += v[f]; }); s.days[d] = cur;
      });
    });
    return s;
  }
  function myDev(s) { return s.dev[DEV] || (s.dev[DEV] = { xp: 0, days: {} }); }
  function addStat(s, date, add) { // 오늘 기록을 합계와 이 기기 칸 둘 다에 더한다
    var d = s.days[date] || { xp: 0, lessons: 0, rev: 0, min: 0 };
    var me = myDev(s), md = me.days[date] || { xp: 0, lessons: 0, rev: 0, min: 0 };
    DAY_F.forEach(function (f) { d[f] = (d[f] || 0) + (add[f] || 0); md[f] += (add[f] || 0); });
    s.days[date] = d; me.days[date] = md; me.xp += add.xp || 0; s.xp += add.xp || 0;
  }

  function today(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }
  function addDays(iso, n) {
    var p = iso.split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return today(d);
  }

  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }

  // 저장된 값(또는 가져온 백업)을 검사해 안전한 형태로만 받아들인다.
  function sanitize(raw) {
    var s = blank();
    if (!isObj(raw)) return s;
    if (typeof raw.xp === "number" && isFinite(raw.xp) && raw.xp >= 0) s.xp = Math.floor(raw.xp);
    var idRe = /^[a-z0-9_-]{1,40}$/i, dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (isObj(raw.done)) Object.keys(raw.done).forEach(function (k) {
      var v = raw.done[k];
      if (idRe.test(k) && isObj(v)) s.done[k] = { at: String(v.at || "").slice(0, 10), acc: Number(v.acc) || 0, best: Number(v.best) || Number(v.acc) || 0 };
    });
    if (isObj(raw.days)) Object.keys(raw.days).forEach(function (k) {
      var v = raw.days[k];
      if (dateRe.test(k) && isObj(v)) s.days[k] = { xp: Math.max(0, Number(v.xp) || 0), lessons: Math.max(0, Number(v.lessons) || 0), rev: Math.max(0, Number(v.rev) || 0), min: Math.max(0, Number(v.min) || 0) };
    });
    if (isObj(raw.review)) Object.keys(raw.review).forEach(function (k) {
      var v = raw.review[k];
      if (/^[a-z0-9_-]{1,40}#\d{1,3}$/i.test(k) && isObj(v) && dateRe.test(v.due)) s.review[k] = { box: Math.min(REVIEW_GAPS.length, Math.max(0, v.box | 0)), due: v.due };
    });
    if (Array.isArray(raw.cards)) s.cards = raw.cards.filter(function (c) { return typeof c === "string" && idRe.test(c); }).slice(0, 2000);
    if (isObj(raw.open)) Object.keys(raw.open).forEach(function (k) { if (idRe.test(k)) s.open[k] = !!raw.open[k]; });
    if (isObj(raw.dev)) Object.keys(raw.dev).slice(0, 50).forEach(function (id) {
      var v = raw.dev[id];
      if (!/^d[a-z0-9]{10}$|^legacy$/.test(id) || !isObj(v)) return;
      var e = { xp: num(v.xp), days: {} };
      if (isObj(v.days)) Object.keys(v.days).forEach(function (k) {
        var dv = v.days[k]; if (!dateRe.test(k) || !isObj(dv)) return;
        e.days[k] = { xp: num(dv.xp), lessons: num(dv.lessons), rev: num(dv.rev), min: num(dv.min) };
      });
      s.dev[id] = e;
    });
    // 기기별 기록이 생기기 전 데이터는 'legacy' 칸으로 옮겨 합계가 유지되게 한다
    if (!Object.keys(s.dev).length && (s.xp || Object.keys(s.days).length)) {
      s.dev.legacy = { xp: s.xp, days: JSON.parse(JSON.stringify(s.days)) };
      Object.keys(s.dev.legacy.days).forEach(function (k) { var x = s.dev.legacy.days[k]; DAY_F.forEach(function (f) { x[f] = x[f] || 0; }); });
    }
    return recompute(s);
  }

  var state;
  function load() {
    try { state = sanitize(JSON.parse(localStorage.getItem(KEY) || "null")); }
    catch (e) { state = blank(); }
    return state;
  }
  var saveFailed = false;
  var onSave = null;
  function save(silent) {
    var ok;
    try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false; ok = true; }
    catch (e) { saveFailed = true; ok = false; }
    if (!silent && onSave) onSave();
    return ok;
  }

  // 두 진도를 합친다(여러 기기). 같은 값이 여러 번 합쳐져도 결과가 같다.
  function merge(a, b) {
    a = sanitize(a); b = sanitize(b);
    var s = blank();
    [a, b].forEach(function (x) {
      Object.keys(x.done).forEach(function (k) {
        var v = x.done[k], cur = s.done[k];
        if (!cur) s.done[k] = { at: v.at, acc: v.acc, best: v.best };
        else { if (v.at > cur.at) { cur.at = v.at; cur.acc = v.acc; } cur.best = Math.max(cur.best, v.best); }
      });
      Object.keys(x.dev).forEach(function (id) { // 기기 칸은 늘기만 하므로 항목별 최댓값이 최신값
        var v = x.dev[id], cur = s.dev[id] || (s.dev[id] = { xp: 0, days: {} });
        cur.xp = Math.max(cur.xp, v.xp);
        Object.keys(v.days).forEach(function (k) {
          var c = cur.days[k] || (cur.days[k] = { xp: 0, lessons: 0, rev: 0, min: 0 });
          DAY_F.forEach(function (f) { c[f] = Math.max(c[f], v.days[k][f]); });
        });
      });
      Object.keys(x.review).forEach(function (k) {
        var v = x.review[k], cur = s.review[k];
        if (!cur || v.due > cur.due || (v.due === cur.due && v.box > cur.box)) s.review[k] = { box: v.box, due: v.due };
      });
      x.cards.forEach(function (c) { if (s.cards.indexOf(c) < 0) s.cards.push(c); });
    });
    s.open = a.open; // 펼침 상태는 이 기기 것
    // 합친 순서와 상관없이 같은 결과가 되도록 키를 정렬한다(비교용)
    recompute(s);
    var dv = {}; Object.keys(s.dev).sort().forEach(function (id) {
      var dd = {}; Object.keys(s.dev[id].days).sort().forEach(function (k) { dd[k] = s.dev[id].days[k]; });
      dv[id] = { xp: s.dev[id].xp, days: dd };
    }); s.dev = dv;
    ["done", "days", "review"].forEach(function (f) {
      var o = {}; Object.keys(s[f]).sort().forEach(function (k) { o[k] = s[f][k]; }); s[f] = o;
    });
    s.cards.sort();
    return s;
  }
  function replace(raw) { state = sanitize(raw); save(true); }
  function isEmpty(x) { x = x || state; return !x.xp && !Object.keys(x.done).length && !Object.keys(x.review).length; }

  function streak() {
    var t = today(), n = 0, d = t;
    function active(x) { return state.days[x] && (state.days[x].lessons > 0 || state.days[x].rev > 0); } // 레슨이나 복습을 한 날
    if (!active(d)) d = addDays(t, -1); // 오늘 아직 안 했어도 어제까지 이어졌으면 유지
    while (active(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function todayStat() { return state.days[today()] || { xp: 0, lessons: 0, min: 0 }; }

  function dueReviews() {
    var t = today();
    return Object.keys(state.review).filter(function (k) { return state.review[k].due <= t; });
  }

  // 레슨 완료 기록. wrongKeys: 이번에 한 번이라도 틀린 문제들
  function finishLesson(lessonId, acc, xp, minutes, wrongKeys, cardIds) {
    var t = today();
    var prev = state.done[lessonId];
    state.done[lessonId] = { at: t, acc: acc, best: Math.max(acc, prev ? prev.best : 0) };
    addStat(state, t, { xp: xp, lessons: 1, min: minutes });
    wrongKeys.forEach(function (k) { state.review[k] = { box: 0, due: addDays(t, 1) }; });
    (cardIds || []).forEach(function (c) { if (state.cards.indexOf(c) < 0) state.cards.push(c); });
    save();
  }

  function finishReview(results, xp, minutes) { // results: {key: true/false}
    var t = today();
    Object.keys(results).forEach(function (k) {
      var r = state.review[k] || { box: 0, due: t };
      if (results[k]) {
        r.box += 1;
        if (r.box >= REVIEW_GAPS.length) { delete state.review[k]; return; } // 완전히 익힘
        r.due = addDays(t, REVIEW_GAPS[r.box]);
      } else { r.box = 0; r.due = addDays(t, 1); }
      state.review[k] = r;
    });
    addStat(state, t, { xp: xp, rev: 1, min: minutes });
    save();
  }

  function exportCode() {
    var json = JSON.stringify(state);
    return btoa(unescape(encodeURIComponent(json)));
  }
  function decodeCode(code) {
    var json = decodeURIComponent(escape(atob(String(code).trim())));
    var parsed = JSON.parse(json);
    if (!isObj(parsed) || parsed.v !== 1) throw new Error("형식이 맞지 않습니다");
    return parsed;
  }
  function importCode(code) { state = sanitize(decodeCode(code)); save(); }      // 덮어쓰기
  function mergeCode(code) { state = merge(state, decodeCode(code)); save(); }   // 합치기(옛 주소에서 이사)
  function reset() { state = blank(); save(); }

  window.Store = {
    load: load, save: save, get: function () { return state; }, today: today, addDays: addDays,
    streak: streak, todayStat: todayStat, dueReviews: dueReviews, finishLesson: finishLesson, finishReview: finishReview,
    exportCode: exportCode, importCode: importCode, mergeCode: mergeCode, reset: reset,
    merge: merge, replace: replace, isEmpty: isEmpty, setOnSave: function (fn) { onSave = fn; },
    saveFailed: function () { return saveFailed; }
  };
})();
