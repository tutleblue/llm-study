/* 서버 동기화 — aist.gudaling.dev 의 /api/progress 에 진도를 저장한다.
 * - 기기마다 무작위 '동기화 키'(120비트)를 만들고, 다른 기기에서 같은 키를 입력하면 진도가 이어진다.
 * - 오프라인이면 기기에만 저장해 두었다가 다시 연결되면 올린다.
 * - 두 기기가 동시에 저장하면 서버가 409를 주고, 여기서 합친 뒤 다시 올린다.
 */
(function () {
  "use strict";
  var S = window.Store;
  var NEW_ORIGIN = "https://aist.gudaling.dev";
  var OLD_HOSTS = /(\.github\.io|^llmstudy\.gudaling\.dev)$/i; // 옛 주소들
  var SKEY = "llmstudy.sync";
  var API = "/api/progress";
  var ALPH = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

  /* ---- 옛 주소: 새 주소를 보여 주고, 진도와 동기화 키를 들고 이사 ----
   * 저장 공간(localStorage)은 주소마다 따로라서, 옛 주소의 진도는 옛 주소에서만 읽을 수 있다.
   * 그래서 옛 주소 페이지가 진도와 키를 해시(#)에 담아 새 주소로 넘긴다. 해시는 서버로 전송되지 않는다. */
  if (OLD_HOSTS.test(location.hostname)) {
    S.load();
    var oldMeta = null;
    try { oldMeta = JSON.parse(localStorage.getItem(SKEY) || "null"); } catch (e) {}
    var oldKey = oldMeta && /^[A-Z2-7]{24}$/.test(oldMeta.key) ? oldMeta.key : "-";
    var code = S.isEmpty() ? "-" : encodeURIComponent(S.exportCode());
    var target = NEW_ORIGIN + "/" + (oldKey === "-" && code === "-" ? "" : "#/move/" + oldKey + "/" + code);
    window.MOVED = { url: target, host: NEW_ORIGIN.replace(/^https:\/\//, ""), lessons: Object.keys(S.get().done).length };
    window.Sync = { disabled: true, status: function () { return "moved"; }, onChange: function () {} };
    return;
  }

  /* ---- 새 주소: 옛 주소에서 넘어온 키·진도 받기 ---- */
  var mv = /^#\/move\/([A-Z2-7]{24}|-)\/(.+)$/.exec(location.hash);
  if (mv) {
    if (mv[1] !== "-") { try { localStorage.setItem(SKEY, JSON.stringify({ key: mv[1], rev: 0, dirty: true })); } catch (e) {} }
    history.replaceState(null, "", location.pathname + (mv[2] === "-" ? "#/" : "#/import/" + mv[2])); // 진도는 app.js 가 합친다
  }
  var enabled = location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

  function genKey() {
    var b = new Uint8Array(15), out = "";
    crypto.getRandomValues(b);
    for (var i = 0; i < 15; i += 5) { // 5바이트 → base32 8글자
      var v = 0n;
      for (var j = 0; j < 5; j++) v = (v << 8n) | BigInt(b[i + j]);
      for (var k = 7; k >= 0; k--) out += ALPH[Number((v >> BigInt(k * 5)) & 31n)];
    }
    return out;
  }
  function normKey(k) { return String(k || "").toUpperCase().replace(/[^A-Z2-7]/g, ""); }
  function fmtKey(k) { return k.match(/.{1,4}/g).join("-"); }

  function readMeta() {
    try { var m = JSON.parse(localStorage.getItem(SKEY) || "null"); if (m && /^[A-Z2-7]{24}$/.test(m.key)) return { key: m.key, rev: m.rev | 0, dirty: !!m.dirty }; } catch (e) {}
    return null;
  }
  function writeMeta() { try { localStorage.setItem(SKEY, JSON.stringify(meta)); } catch (e) {} }

  var meta = readMeta();
  if (!meta) { meta = { key: genKey(), rev: 0, dirty: true }; writeMeta(); }

  /* ---- 상태 표시 ---- */
  var status = enabled ? "idle" : "local", lastAt = null, listeners = [];
  function setStatus(s) { status = s; if (s === "saved") lastAt = new Date(); listeners.forEach(function (f) { try { f(s); } catch (e) {} }); }

  function req(method, body, key, keepalive) {
    return fetch(API, {
      method: method, keepalive: !!keepalive, cache: "no-store",
      headers: Object.assign({ authorization: "Bearer " + (key || meta.key) }, body ? { "content-type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
  }
  function sameData(a, b) {
    var x = Object.assign({}, a, { open: {} }), y = Object.assign({}, b, { open: {} });
    return JSON.stringify(x) === JSON.stringify(y);
  }
  function notifyChanged() { window.dispatchEvent(new CustomEvent("llmstudy:synced")); }

  /* ---- 올리기 ---- */
  var pushing = false, timer = null;
  function push(tries, keepalive) {
    if (!enabled) return Promise.resolve();
    if (pushing) { meta.dirty = true; writeMeta(); return Promise.resolve(); }
    tries = tries || 0;
    if (!navigator.onLine) { setStatus("offline"); return Promise.resolve(); }
    pushing = true; setStatus("saving");
    var sent = JSON.stringify(S.get());
    return req("PUT", { data: S.get(), baseRev: meta.rev }, null, keepalive).then(function (r) {
      if (r.status === 200) return r.json().then(function (j) {
        meta.rev = j.rev;
        meta.dirty = JSON.stringify(S.get()) !== sent; // 올리는 사이 또 바뀌었으면 한 번 더
        writeMeta(); pushing = false; setStatus("saved");
        if (meta.dirty) schedule(300);
      });
      if (r.status === 409) return r.json().then(function (j) { // 다른 기기가 먼저 저장 → 합쳐서 다시
        S.replace(S.merge(S.get(), j.data)); meta.rev = j.rev; writeMeta(); pushing = false; notifyChanged();
        if (tries < 3) return push(tries + 1); setStatus("error");
      });
      if (r.status === 404) { meta.rev = 0; writeMeta(); pushing = false; if (tries < 3) return push(tries + 1); }
      throw new Error("HTTP " + r.status);
    }).catch(function () {
      pushing = false; meta.dirty = true; writeMeta(); setStatus(navigator.onLine ? "error" : "offline");
    });
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(function () { push(); }, ms); }

  /* ---- 받아오기 ---- */
  function pull() {
    if (!enabled) return Promise.resolve();
    if (!navigator.onLine) { setStatus("offline"); return Promise.resolve(); }
    setStatus("saving");
    return req("GET").then(function (r) {
      if (r.status === 404) { // 서버에 아직 없음: 올릴 진도가 있을 때만 만든다(빈 기록은 만들지 않음)
        meta.rev = 0; meta.dirty = !S.isEmpty(); writeMeta();
        if (meta.dirty) return push();
        setStatus("saved"); return;
      }
      if (r.status !== 200) throw new Error("HTTP " + r.status);
      return r.json().then(function (j) {
        var merged = S.merge(S.get(), j.data);
        var changedLocal = JSON.stringify(merged) !== JSON.stringify(S.get());
        S.replace(merged); meta.rev = j.rev; writeMeta();
        if (changedLocal) notifyChanged();
        // 서버에 없는 내용이 이 기기에 있으면 올린다(펼침 상태 open은 비교에서 뺀다)
        var serverNeeds = !sameData(S.merge(j.data, j.data), merged);
        if (meta.dirty || serverNeeds) return push(); else setStatus("saved");
      });
    }).catch(function () { setStatus(navigator.onLine ? "error" : "offline"); });
  }

  /* ---- 다른 기기 연결 / 키 바꾸기 ---- */
  function connect(input) {
    var key = normKey(input);
    if (!/^[A-Z2-7]{24}$/.test(key)) return Promise.reject(new Error("키 형식이 맞지 않아요 (영문·숫자 24자)"));
    if (key === meta.key) return Promise.reject(new Error("이미 이 키를 쓰고 있어요"));
    return req("GET", null, key).then(function (r) {
      if (r.status === 404) throw new Error("이 키로 저장된 진도가 없어요");
      if (r.status !== 200) throw new Error("서버에 연결하지 못했어요");
      return r.json();
    }).then(function (j) {
      S.replace(S.merge(S.get(), j.data)); // 이 기기 진도도 잃지 않게 합친다
      meta = { key: key, rev: j.rev, dirty: true }; writeMeta(); notifyChanged();
      return push();
    });
  }

  if (enabled) {
    S.setOnSave(function () { meta.dirty = true; writeMeta(); schedule(1200); });
    window.addEventListener("online", function () { if (meta.dirty) push(); else pull(); });
    window.addEventListener("offline", function () { setStatus("offline"); });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden" && meta.dirty) { clearTimeout(timer); push(0, true); }
      if (document.visibilityState === "visible") pull();
    });
  }

  window.Sync = {
    start: function () { S.load(); return pull(); },
    status: function () { return status; },
    lastAt: function () { return lastAt; },
    key: function () { return fmtKey(meta.key); },
    connect: connect,
    syncNow: function () { return meta.dirty ? push() : pull(); },
    onChange: function (f) { listeners.push(f); },
    enabled: enabled
  };
})();
