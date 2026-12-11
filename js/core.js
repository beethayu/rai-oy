    // ===== เชื่อมกับ Apps Script (แทน google.script.run) =====
    const API_URL = 'https://script.google.com/macros/s/AKfycbzWvJ2M0C7ZHQTVTWVCFCh7ugALw9dWws9A52iYEYvpxivqWzRCN22qWa4R6mE5XcZBuA/exec';
    const KEY_STORE = 'raioy_key';          // รหัสผ่าน API (ใช้ร่วมกับ index.html เดิม)
    const DATA_STORE = 'raioy_v8_data';     // ข้อมูลล่าสุด เปิดแอปแล้วเห็นทันที
    const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    // คืน true/false (รีวิวก้อน 2: ที่เก็บเต็ม → เดิมพังเงียบ) · เก็บอย่างอื่นไม่ได้ = ลบข้อมูลไร่ที่จำไว้ (ใหญ่สุด โหลดใหม่ได้) แล้วลองอีกครั้ง
    const lsSet = (k, v) => {
      try { localStorage.setItem(k, v); return true; } catch (e) {}
      if (k === DATA_STORE) { try { localStorage.removeItem(DATA_STORE); } catch (e) {} return false; }
      try { localStorage.removeItem(DATA_STORE); localStorage.setItem(k, v); return true; } catch (e) { return false; }
    };
    // IndexedDB แคชกลาง (รูปอัลบั้ม + ภาพดาวเทียม) — พัง/Private Mode คืน null ข้ามแคชไปทำงานปกติ
    const IDB_NAME = 'raioy_cache', IDB_STORE = 'kv', IDB_MAX = 300;
    let _idbP = null;
    function idbOpen() {
      if (_idbP) return _idbP;
      _idbP = new Promise(res => {
        try {
          if (typeof indexedDB === 'undefined') return res(null);
          const req = indexedDB.open(IDB_NAME, 1);
          req.onupgradeneeded = () => {
            try {
              const db = req.result;
              const st = db.objectStoreNames.contains(IDB_STORE) ? req.transaction.objectStore(IDB_STORE) : db.createObjectStore(IDB_STORE, { keyPath: 'k' });
              if (!st.indexNames.contains('ts')) st.createIndex('ts', 'ts', { unique: false });
            } catch (e) {}
          };
          req.onsuccess = () => {
            const db = req.result;
            db.onversionchange = () => { try { db.close(); } catch (e) {} _idbP = null; };
            res(db);
          };
          req.onerror = () => { _idbP = null; res(null); };
          req.onblocked = () => res(null);
        } catch (e) { _idbP = null; res(null); }
      });
      return _idbP;
    }
    function idbGet(key) {
      return idbOpen().then(db => {
        if (!db) return null;
        return new Promise(res => {
          try {
            const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(String(key));
            req.onsuccess = () => res(req.result && 'v' in req.result ? req.result.v : null);
            req.onerror = () => res(null);
          } catch (e) { res(null); }
        });
      }).catch(() => null);
    }
    function idbSet(key, val) {
      return idbOpen().then(db => {
        if (!db) return false;
        return new Promise(res => {
          try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const st = tx.objectStore(IDB_STORE);
            st.put({ k: String(key), v: val, ts: Date.now() });
            const cntReq = st.count();
            cntReq.onsuccess = () => {
              let drop = (cntReq.result || 0) - IDB_MAX;
              if (drop <= 0) return;
              try {
                const cur = st.index('ts').openCursor();
                cur.onsuccess = () => {
                  const c = cur.result;
                  if (c && drop > 0) { c.delete(); drop--; c.continue(); }
                };
              } catch (e) {}
            };
            tx.oncomplete = () => res(true);
            tx.onerror = () => res(false);
            tx.onabort = () => res(false);
          } catch (e) { res(false); }
        });
      }).catch(() => false);
    }

    // ลิงก์แบบ .../rai-oy/?k=รหัส : จำรหัสแล้วลบออกจากแถบที่อยู่
    (function () {
      const m = location.search.match(/[?&]k=([^&]+)/);
      if (m) {
        let k = m[1]; try { k = decodeURIComponent(k); } catch (e) {} // % ผิดรูป = ใช้ตามที่พิมพ์ ไม่ให้สคริปต์ทั้งก้อนหยุด
        lsSet(KEY_STORE, k);
        history.replaceState(null, '', location.pathname + location.hash);
      }
    })();

    // ===== เวอร์ชันแอป (15 พ.ย. 69): GitHub Action แทน __BUILD__ ด้วย ปีเดือนวันชั่วโมงนาที(ไทย)-commit ก่อนขึ้น Pages =====
    let apiBusy = 0;
    const API_BG = /^(get[A-Z]\w*|weatherForecast|soilWeather|rainDaily|rainClimate|rockThumbs|chatPhotos|chatThumbs)$/; // อ่านเบื้องหลัง ไม่กันการอัปเดต (บันทึก/AI กัน)
    // สลับแอประหว่างรอ AI (19 พ.ย. 69): iOS พักหน้าเว็บ คำขอหลุด แต่ Apps Script ทำต่อจนเสร็จและเก็บผลตาม rid → กลับมาแล้วไปเอาผล (getResult) ไม่ขึ้น "เชื่อมต่อไม่ได้"
    let pageHidAt = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) pageHidAt = Date.now(); });
    const API_KEEP = /^(chatParse|chatBillRead|readBill|chatApply|vehSave|partOp)$/;
    const waitVisible = () => new Promise(ok => { if (!document.hidden) return ok(); const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); ok(); } }; document.addEventListener('visibilitychange', f); });
    // รีวิวก้อน 2: คำสั่งที่คืนข้อมูลทั้งหมด (บันทึก) · ผลใหญ่ = โหลดข้อมูลใหม่แทนได้ ส่วนอ่านบิล/แชต ต้องส่งใหม่
    const API_FULL = /^(chatApply|vehSave|partOp)$/;
    const API_NORESEND = /^(partOp)$/; // ไม่มีตัวกันซ้ำในหลังบ้าน (chatApply/vehSave กันด้วย rid ใน args) → ห้ามส่งซ้ำเอง
    function callApi(fn, args, _again) {
      const keep = API_KEEP.test(fn), rid = keep ? Date.now().toString(36) + Math.random().toString(36).slice(2, 8) : '', t0 = Date.now();
      return callApi1(fn, args, rid).catch(e => {
        if (!keep || !e.net || (pageHidAt < t0 && !document.hidden)) throw e; // หลุดเองตอนอยู่หน้าแอป = แจ้งเหมือนเดิม
        apiBusy++; // ระหว่างรอผลหลังสลับแอป ห้ามตัวเช็กเวอร์ชันโหลดหน้าใหม่ทับ
        return waitVisible().then(() => new Promise((ok, bad) => {
          let tries = 0;
          const fresh = () => callApi1('getInitialData', []);
          const resend = () => _again ? bad(e) : callApi(fn, args, true).then(ok, bad);
          const unsure = () => fresh().then(d => { try { init(d); } catch (x) {} }, () => {}).then(() => bad(new Error('ไม่แน่ใจว่าบันทึกแล้วหรือยัง · โหลดข้อมูลใหม่แล้ว ตรวจดูก่อนส่งอีกครั้ง')));
          const more = () => Date.now() - t0 < 150000 || tries < 3;
          const poll = () => { tries++; callApi1('getResult', [rid]).then(j => {
            if (j && j.ok && j.big) return API_FULL.test(fn) ? fresh().then(ok, bad) : resend(); // ผลใหญ่ไม่ได้เก็บ = บันทึกแล้ว โหลดข้อมูลใหม่แทน
            if (j && j.ok) return ok(j.result);
            if (j && !j.ok) return bad(new Error(j.error || 'เกิดข้อผิดพลาด'));
            if (more()) return setTimeout(poll, 2500);
            if (API_NORESEND.test(fn)) return unsure();
            resend(); // ไม่มีผลเลย (คำขอไม่ถึงหลังบ้าน) = ส่งใหม่ครั้งเดียว
          }, x => x && x.auth ? bad(x) : more() ? setTimeout(poll, 2500) : bad(e)); };
          poll();
        })).finally(() => { apiBusy = Math.max(0, apiBusy - 1); });
      });
    }
    function callApi1(fn, args, rid) {
      const bg = API_BG.test(fn); if (!bg) apiBusy++;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), fn === 'readBill' || fn === 'chatBillRead' ? 150000 : fn === 'chatParse' || fn === 'vehSave' || fn === 'partOp' ? 120000 : fn === 'getWaterSpots' ? 300000 : 60000);
      return fetch(API_URL, {
        method: 'POST', redirect: 'follow', signal: ctrl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(rid ? { fn: fn, args: args, k: lsGet(KEY_STORE) || '', rid } : { fn: fn, args: args, k: lsGet(KEY_STORE) || '' })
      })
        .catch(e => { throw Object.assign(e.name === 'AbortError' ? new Error('หมดเวลาเชื่อมต่อ สัญญาณอาจอ่อน ลองใหม่อีกครั้ง') : new Error('เชื่อมต่อไม่ได้ ตรวจสอบสัญญาณเน็ต'), { net: true }); })
        .then(r => r.text().then(t => { // รีวิวก้อน 2: หลังบ้านพัง/โควตาเต็มคืนหน้า HTML แทน JSON → แจ้งเป็นภาษาคน
          try { return JSON.parse(t); } catch (x) { throw new Error(r.ok ? 'ระบบหลังบ้านตอบกลับไม่ถูกต้อง ลองใหม่อีกครั้ง' : `ระบบหลังบ้านขัดข้อง (${r.status}) ลองใหม่อีกสักครู่`); }
        }))
        .then(j => {
          if (!j.ok) {
            const err = new Error(j.error || 'เกิดข้อผิดพลาด');
            if (/^AUTH/.test(j.error || '')) { err.auth = true; showKeyBox(); }
            throw err;
          }
          return j.result;
        })
        .finally(() => { clearTimeout(timer); if (!bg) apiBusy = Math.max(0, apiBusy - 1); });
    }
    // "อัปเดต 15 พ.ย. 18:10" จาก APP_BUILD (2611151810-abc1234)
    function buildTxt(b) {
      const m = /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/.exec(b || ''); if (!m) return 'ทดสอบในเครื่อง';
      const M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      return `${+m[3]} ${M[+m[2] - 1]} ${m[4]}:${m[5]}`;
    }
    // เช็กเวอร์ชันใหม่: เปิดแอป / กลับเข้าแอป / ทุก 10 นาที · ดึง index.html แบบ no-store เทียบ APP_BUILD
    // ห้ามโหลดใหม่ระหว่าง รอ API / แชตกำลังส่ง / กำลังพิมพ์ / วาดแผนที่ / แผนน้ำยังไม่บันทึก / มีรูปรอส่ง → ขึ้นแถบให้กดเอง
    let updNew = '', updChecking = false, updLast = 0, updTimer = 0;
    const byId = id => document.getElementById(id); // $() ประกาศท้ายไฟล์ เน็ตช้าอาจยังไม่มีตอนนี้ทำงาน
    function updBusy() {
      const a = document.activeElement, kb = byId('keybox'), st = byId('syncToast');
      return apiBusy > 0 || (typeof chatBusy !== 'undefined' && chatBusy) || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))
        || (typeof fmEdit !== 'undefined' && fmEdit) || (typeof wp !== 'undefined' && wp && wp.dirty) || (typeof chatPics !== 'undefined' && chatPics.length)
        || !!document.querySelector('.modal.show') || (kb && kb.style.display === 'flex') // มีหน้าต่างเปิดอยู่ (หุบคีย์บอร์ดแล้วฟอร์มยังค้าง) = ห้ามโหลดทับ
        || (st && st.style.display === 'block');
    }
    function updBar() {
      let b = byId('updBar');
      if (!updNew) { if (b) b.remove(); return; }
      if (!b) { b = document.createElement('button'); b.id = 'updBar'; b.type = 'button'; b.onclick = () => updGo(true); document.body.appendChild(b); }
      b.innerHTML = `✨ มีเวอร์ชันใหม่ (${buildTxt(updNew)}) · <u>แตะเพื่อโหลด</u>`;
    }
    function updGo(force) {
      if (!updNew) return;
      clearTimeout(updTimer); updTimer = 0;
      if (!force && updBusy()) { updBar(); updTimer = setTimeout(() => updGo(false), 15000); return; }
      try { sessionStorage.setItem('raioy_upd_from', APP_BUILD); } catch (e) {}
      const t = byId('syncToast'); if (t) { t.innerText = '✨ กำลังโหลดเวอร์ชันใหม่…'; t.style.display = 'block'; }
      setTimeout(() => location.replace(location.pathname + '?v=' + encodeURIComponent(updNew) + location.hash), 400);
    }
    function checkUpdate() {
      if (/__/.test(APP_BUILD) || updChecking || document.hidden || Date.now() - updLast < 20000) return;
      updChecking = true; updLast = Date.now();
      fetch(location.pathname + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()).then(h => {
        const m = /const APP_BUILD = '([^']+)'/.exec(h);
        if (m && m[1] !== APP_BUILD && !/__/.test(m[1])) { updNew = m[1]; updGo(false); }
      }).catch(() => {}).finally(() => { updChecking = false; });
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUpdate(); setTimeout(dataResume, 800); } });
    // 3 ธ.ค. 69: กลับเข้าแอป (iOS เปิดค้างไว้เบื้องหลัง) เดิมไม่โหลดข้อมูลใหม่ → ของที่บันทึกจากที่อื่นไม่ขึ้นจนกว่าจะปัดปิดแอป
    // ไปเบื้องหลังเกิน 45 วิ แล้วกลับมา = โหลดข้อมูลล่าสุดเบื้องหลัง (ไม่ทำตอนกำลังพิมพ์/บันทึก/วาดแผนที่ ฯลฯ → updBusy)
    let dataHidAt = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) dataHidAt = Date.now(); });
    function dataResume() {
      if (document.hidden || !dataHidAt || Date.now() - dataHidAt < 45000 || typeof loadFresh !== 'function' || typeof gData === 'undefined' || !gData) return;
      if (updBusy()) return setTimeout(dataResume, 15000);
      dataHidAt = 0; loadFresh(true);
    }
    window.addEventListener('pageshow', () => setTimeout(checkUpdate, 1500));
    setInterval(checkUpdate, 600000);
    window.addEventListener('load', () => {
      setTimeout(checkUpdate, 3000);
      let from = ''; try { from = sessionStorage.getItem('raioy_upd_from') || ''; sessionStorage.removeItem('raioy_upd_from'); } catch (e) {}
      if (from && from !== APP_BUILD) setTimeout(() => { const t = byId('syncToast'); if (!t) return; t.innerText = `✅ อัปเดตแล้ว · ${buildTxt(APP_BUILD)}`; t.style.display = 'block'; setTimeout(() => { t.style.display = 'none'; }, 3500); }, 800);
      if (/[?&]v=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
    });
    function makeRunner(cfg) {
      return new Proxy({}, {
        get(_, name) {
          if (name === 'withSuccessHandler') return f => makeRunner(Object.assign({}, cfg, { ok: f }));
          if (name === 'withFailureHandler') return f => makeRunner(Object.assign({}, cfg, { fail: f }));
          if (name === 'withUserObject') return u => makeRunner(Object.assign({}, cfg, { user: u }));
          if (typeof name !== 'string' || name === 'then') return undefined;
          return (...args) => {
            callApi(name, args).then(
              r => { if (cfg.ok) cfg.ok(r, cfg.user); },
              e => {
                if (e.auth) { const t = document.getElementById('syncToast'); if (t) t.style.display = 'none'; return; }
                if (cfg.fail) cfg.fail(e, cfg.user); else alert('เกิดข้อผิดพลาด: ' + e.message);
              }
            );
          };
        }
      });
    }
    window.google = { script: { run: makeRunner({}), host: { close() {} } } };

    // ===== หน้าโหลด / ใส่รหัส =====
    function bootMsg(msg, err, showRetry) {
      const b = document.getElementById('boot'); if (!b) return;
      b.style.display = 'flex';
      document.getElementById('boot-spin').style.display = err ? 'none' : 'block';
      document.getElementById('boot-msg').textContent = msg;
      document.getElementById('boot-err').textContent = err || '';
      document.getElementById('boot-retry').style.display = showRetry ? 'inline-flex' : 'none';
    }
    // จดเหตุการณ์ไว้ดูบั๊ก (30 รายการล่าสุด) ดูได้ท้ายหน้า "แผน"
    function dbg(msg) {
      try {
        const a = JSON.parse(localStorage.getItem('raioy_dbg') || '[]');
        const t = new Date(); a.push(`${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}:${String(t.getSeconds()).padStart(2,'0')} ${msg}`);
        localStorage.setItem('raioy_dbg', JSON.stringify(a.slice(-30)));
      } catch (e) {}
    }
    dbg('เปิดแอป/โหลดหน้าใหม่ (' + (performance.getEntriesByType && (performance.getEntriesByType('navigation')[0] || {}).type || '?') + ')');
    document.addEventListener('visibilitychange', () => dbg(document.hidden ? 'แอปไปเบื้องหลัง' : 'กลับมาที่แอป'));
    window.addEventListener('pageshow', e => { if (e.persisted) dbg('กลับมาจากแคช iOS'); });
    function hideBoot() { const b = document.getElementById('boot'); if (b) b.style.display = 'none'; }
    function showKeyBox() {
      const k = document.getElementById('keybox'); if (!k) return;
      k.style.display = 'flex';
      hideBoot();
      let tried = ''; try { tried = sessionStorage.getItem('raioy_key_try') || ''; sessionStorage.removeItem('raioy_key_try'); } catch (e) {}
      const er = document.getElementById('kb-err'); if (er) er.textContent = tried ? 'รหัสไม่ถูกต้อง ลองพิมพ์ใหม่อีกครั้ง' : ''; // รีวิวก้อน 2: เดิมเด้งกลับเฉยๆ นึกว่าแอปค้าง
      setTimeout(() => { const i = document.getElementById('key-in'); if (i) i.focus(); }, 100);
    }
    function saveKey() {
      const v = (document.getElementById('key-in').value || '').trim(), er = document.getElementById('kb-err');
      if (!v) return;
      if (!lsSet(KEY_STORE, v)) { if (er) er.textContent = 'เครื่องเก็บรหัสไม่ได้ (ที่เก็บเต็ม หรือเปิดโหมดส่วนตัว) · ลองปิดโหมดส่วนตัวใน Safari'; return; } // เดิมรีโหลดวนไม่จบ
      try { sessionStorage.setItem('raioy_key_try', '1'); } catch (e) {}
      location.reload();
    }

    // ===== Helpers & Modal Stack =====
    const S = k => (gData.settings || {})[k];
    const num = v => { const n = parseFloat(String(v === undefined ? '' : v).replace(/,/g, '')); return isNaN(n) ? 0 : n; };
    const r1 = n => Math.round(n * 10) / 10;
    // ชื่อรถแบบสั้น = รุ่นอย่างเดียว ตัดยี่ห้อ/แรงม้า (ผู้ใช้ 15 พ.ย. 69: ชื่อเต็มยาว งง · เลือก TS6020 ไม่เอา "รถไถใหญ่" เผื่อเพิ่มรถ) — ใช้ตอน "แสดง" เท่านั้น ข้อมูลในชีตยังเป็นชื่อเต็ม
    const eqS = t => String(t == null ? '' : t).replace(/(New Holland|Kubota|John Deere|Yanmar|Massey Ferguson|Ford|Iseki)\s+(?=[A-Za-z]*\d)/gi, '').replace(/\s*\d+\s*แรงม้า/g, '').replace(/\s*หมายเลข\s*/g, ' '); // เหลือแค่รุ่น · "พญานาค หมายเลข 1" → "พญานาค 1" (ผู้ใช้ตกลง 16 พ.ย.) เช่น TS6020, B2420 (รถใหม่ก็ใช้กติกาเดียวกัน)
    const r3 = n => Math.round(n * 1000) / 1000;
    const qa = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pad = n => String(n).padStart(2, '0');
    const $ = id => document.getElementById(id);
    // จำว่าแอปปิดหน้าไหนเอง (ไว้ทำปุ่มย้อน) เฉพาะหน้าที่เปิดอยู่จริง · 30 พ.ย. 69 ผู้ใช้: "ย้อนจากหน้าดูบิลไปหน้าอื่น" = openBillView สั่งปิดหน้ารถทุกครั้ง แม้ไม่ได้เปิด → จำผิดว่าบิลเปิดจากหน้ารถ ย้อนแล้วเด้งไปหน้ารถ
    const hideModal = id => { const el = $(id), m = el && bootstrap.Modal.getInstance(el); if (el && el.classList.contains('show')) mProg = { id, t: Date.now() }; if (m) m.hide(); };

    
    function call(fn, args, ok, btn, toastMsg, fail) {
      const t = $('syncToast');
      t.innerText = toastMsg || '⏳ กำลังบันทึก...'; t.style.display = 'block';
      if (btn) { btn.disabled = true; btn.dataset.lbl = btn.innerHTML; btn.innerHTML = '⏳ กำลังบันทึก...'; }
      const done = () => { t.style.display = 'none'; if (btn) { btn.disabled = false; btn.innerHTML = btn.dataset.lbl; } };
      google.script.run
        .withSuccessHandler(d => { done(); if (d && d.saDup) { t.innerText = 'ℹ️ งานนี้บันทึกไปแล้วเมื่อสักครู่ ไม่ลงซ้ำ'; t.style.display = 'block'; setTimeout(() => { t.style.display = 'none'; }, 3000); } if (ok) ok(d); })
        .withFailureHandler(e => { done(); alert('❌ เกิดข้อผิดพลาด: ' + (e && e.message ? e.message : e)); if (fail) fail(e); })[fn](...args);
    }

    function beToISO(s) { if (!s || s === '-') return ''; const p = String(s).trim().split('/'); if (p.length !== 3) return ''; let y = parseInt(p[2], 10); if (y > 2400) y -= 543; return `${y}-${pad(+p[1])}-${pad(+p[0])}`; }
    function isoToBE(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${+y + 543}`; }
    function todayISO() { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; }
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const showM = id => bootstrap.Modal.getOrCreateInstance($(id)).show();
    const baht = n => (Math.round(num(n) * 100) / 100).toLocaleString('th-TH');
    // iOS แตะทะลุ: กด ✕ ปิดหน้าต่างแล้วแตะเดียวกันไปโดนปุ่มข้างใต้ (เช่นปุ่ม "กำลังทำ" มุมขวาบน → เด้งไปหน้าแปลง)
    // หลังปิดหน้าต่าง 0.6 วิ ไม่รับแตะนอกหน้าต่าง
    let ghostUntil = 0;
    document.addEventListener('hide.bs.modal', e => { ghostUntil = Date.now() + 600; dbg('ปิด ' + (e.target.id || 'หน้าต่าง')); });
    document.addEventListener('show.bs.modal', e => dbg('เปิด ' + (e.target.id || 'หน้าต่าง')));
    document.addEventListener('hidden.bs.modal', e => { if (e.target.id === 'actModal') pkSavedReset = false; });
    document.addEventListener('hidden.bs.modal', e => { if (document.querySelector('.modal.show')) document.body.classList.add('modal-open'); }); // ปิดหน้าต่างลูกแล้วหน้าแม่ยังเลื่อนได้ (iOS)
    // กลับหน้าก่อนหน้า: เปิดหน้าต่างลูกจากหน้าดูแปลง/ผัง แล้วกดปิด → กลับมาหน้าเดิมที่ตำแหน่งเดิม (เดิมเด้งออกไปหน้าหลัก)
    let backFn = null, backT = 0, bfOwn = {}; // backFn ผูกกับหน้าต่างที่เปิดต่อจริง (22 พ.ย. 69: เคยค้างไว้แล้วไปทำงานตอนหน้าต่างอื่นปิด → ย้อนจากดาวเทียมแล้วเด้งไปหน้าแปลงแทนแผนที่)
    // ย้อนกลับทั่วไป (16 พ.ย. 69 ผู้ใช้: "เวลาปิดชอบเด้งหายไปเลย"): หน้าต่าง B เปิดจากหน้าต่าง A → B มีปุ่ม ‹ บนหัว · ปิด B (‹ หรือ ✕) = กลับ A
    // จับคู่เฉพาะตอนแอปปิด A เอง (hideModal) แล้วเปิด B ภายใน 1.2 วิ หรือ A ยังเปิดค้าง · ผู้ใช้ปิด A เองแล้วไปเปิด B จากหน้าหลัก = ไม่ผูก
    let mProg = { id: '', t: 0 }, mPar = {}, mBackTo = '';
    const M_REOPEN = { dossierModal: () => { const pid = mDsPid; if (pid) openDossier(pid); else showM('dossierModal'); }, flowModal: () => { showM('flowModal'); try { flRender(); } catch (e) {} } };
    let mDsPid = '';
    // หัวหน้าต่าง v5 (ดาวเทียม/น้ำในดิน/ฝน · 24 พ.ย. 69): ‹ <หน้าที่เปิดมา> ซ้ายบนเสมอ ไม่มี ✕
    const V5_PAR = { assetHistModal: 'รถ', billView: 'บิล', farmMapModal: 'แผนที่', soilModal: 'น้ำในดิน', satModal: 'ดาวเทียม', dossierModal: 'แปลง', flowModal: 'ขั้นตอน', climModal: 'ฝน', setModal: 'ตั้งค่า' };
    function v5Back(hd, par, fn, lbl) {
      let b = hd.querySelector('.mb-back');
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'mb-back'; b.setAttribute('aria-label', 'ย้อนกลับ'); hd.prepend(b); }
      b.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>${lbl || (par && V5_PAR[par]) || (par ? 'ย้อน' : 'แปลง')}`;
      b.onclick = fn;
    }
    document.addEventListener('show.bs.modal', e => {
      const id = e.target.id; if (!id || !e.target.classList.contains('modal')) return; // 29 พ.ย. 69: หน้าบิล (id billView ไม่ลงท้าย Modal) เคยไม่มีปุ่มย้อนเลย
      if (backFn) { if (Date.now() - backT < 1500) bfOwn[id] = backFn; backFn = null; }
      const open = [...document.querySelectorAll('.modal.show')].map(m => m.id).filter(x => x && x !== id);
      const z = 1055 + (open.length * 10);
      e.target.style.zIndex = z;
      setTimeout(() => { const bds = document.querySelectorAll('.modal-backdrop'); if (bds.length) bds[bds.length - 1].style.zIndex = z - 5; }, 0);
      const par = open[open.length - 1] || (Date.now() - mProg.t < 1200 && mProg.id !== id ? mProg.id : '');
      if (mBackTo === id) mBackTo = ''; // กลับมาหน้าเดิมด้วยปุ่มย้อน = คงหน้าแม่เดิมไว้ (ไม่ให้หน้าที่เพิ่งปิดกลายเป็นแม่ → ย้อนวน)
      else if (par && mPar[par] !== id) mPar[id] = par; else if (!par) delete mPar[id];
      if (id === 'satModal') return setTimeout(satHdr, 0);
      const hd = e.target.querySelector('.modal-header'); if (!hd) return;
      // ปุ่มย้อนต้องทำแบบเดียวกับ ✕ เดิมที่ผูกงานพิเศษ (billModal → cancelBill ถามก่อน + ลบรูปใน Drive · wpModal → wpClose) · รีวิวก้อน 1 · 29 พ.ย. 69
      const cx = hd.querySelector('.btn-close[onclick]'), close = cx ? () => cx.click() : () => hideModal(id);
      if (e.target.classList.contains('v5h')) { const tt = hd.querySelector('.modal-title'); if (tt && !tt.children.length) tt.textContent = tt.textContent.replace(/^[\p{Extended_Pictographic}\uFE0F\u200d\s]+/u, ''); v5Back(hd, mPar[id], close, !mPar[id] && e.target.dataset.back); return; }
      let b = hd.querySelector('.mb-back');
      if (hd.querySelector('.fm5-back, .pl5-back')) { if (b) b.remove(); return; }
      if (mPar[id]) { if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'mb-back'; b.setAttribute('aria-label', 'ย้อนกลับ'); b.textContent = '‹'; hd.prepend(b); } b.onclick = close; }
      else if (b) b.remove();
    });
    document.addEventListener('hidden.bs.modal', e => {
      const id = e.target.id, par = mPar[id]; if (!par) return;
      const hadBack = !!bfOwn[id];
      setTimeout(() => {
        if (hadBack || document.querySelector('.modal.show')) return; // มีที่ไปแล้ว (เปิดหน้าต่างอื่นต่อ / backFn เดิมพากลับแล้ว)
        delete mPar[id]; mBackTo = par; try { (M_REOPEN[par] || (() => showM(par)))(); } catch (er) {}
      }, 450);
    });
    function dsLeave(pid) { const b = document.querySelector('#dossierModal .modal-body'), y = b ? b.scrollTop : 0; backT = Date.now(); backFn = () => { openDossier(pid); const put = () => { const n = document.querySelector('#dossierModal .modal-body'); if (n) n.scrollTop = y; }; put(); setTimeout(put, 60); setTimeout(put, 400); }; hideModal('dossierModal'); }
    function flLeave() { backT = Date.now(); backFn = () => { showM('flowModal'); flRender(); }; hideModal('flowModal'); }
    document.addEventListener('hidden.bs.modal', e => { const id = e.target.id, f = bfOwn[id]; if (!f) return; delete bfOwn[id];
      setTimeout(() => { if (document.querySelector('.modal.show')) { if (!bfOwn[id]) bfOwn[id] = f; return; } try { f(); } catch (er) {} }, 400); });
    ['click', 'touchend', 'pointerup'].forEach(ev => document.addEventListener(ev, e => {
      if (e.isTrusted && Date.now() < ghostUntil && !(e.target.closest && e.target.closest('.modal'))) { e.preventDefault(); e.stopPropagation(); }
    }, true));
