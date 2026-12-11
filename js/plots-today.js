    let gData = { plots: [], activities: [], options: {}, assets: [], assetLogs: [], inventory: [], stockLogs: [], settings: {} }, curTab = 'urgent', curFil = 'ALL';
    window.onload = startApp;

    
    // ต่อท้ายหมายเหตุ (ค้างคืน / เลิกเที่ยง ใช้คู่กับคำอื่นได้)
    // ปุ่มหมายเหตุ: กด = ใส่, กดซ้ำ = เอาออก, กลุ่มเดียวกันเลือกได้อันเดียว (สลับให้เอง)
    function tglTag(btn) {
      const el = $('act_rmk'), t = btn.textContent.trim(), was = btn.classList.contains('on');
      let v = ' ' + el.value + ' ';
      document.querySelectorAll(`.rtag[data-g="${btn.dataset.g}"]`).forEach(b => { v = v.split(' ' + b.textContent.trim() + ' ').join(' '); });
      v = v.replace(/\s+/g, ' ').trim();
      el.value = was ? v : (v ? v + ' ' + t : t);
      syncTags();
    }
    function syncTags() {
      const v = ' ' + $('act_rmk').value.replace(/\s+/g, ' ') + ' ';
      document.querySelectorAll('.rtag').forEach(b => b.classList.toggle('on', v.includes(' ' + b.textContent.trim() + ' ')));
      // ทำหลายวัน + ค้างคืน: ถามว่าวันสุดท้ายกลับยังไง (คืนสุดท้ายไม่ได้ค้าง ถ้ากลับบ้าน)
      const d1 = $('act_dt').value, d2 = $('act_dt2').value;
      const show = !$('edit_log_id').value && d2 && d2 > d1 && v.includes(' ค้างคืน ');
      $('last_row').style.display = show ? '' : 'none';
      if (show) $('last_lbl').textContent = 'วันสุดท้าย ' + thDate(d2).replace(/ \d+$/, '');
      document.querySelectorAll('.ltag').forEach(b => b.classList.toggle('on', b.dataset.v === lastMode));
    }
    let lastMode = 'half';
    function setLast(btn) { lastMode = btn.dataset.v; syncTags(); }
    // หมายเหตุของแต่ละวัน: ค้างคืนทุกวัน ยกเว้นวันสุดท้ายตามที่เลือก
    function dayRmk(base, isLast) {
      if (!(' ' + base + ' ').includes(' ค้างคืน ') || !isLast || lastMode === 'stay') return base;
      const b = (' ' + base + ' ').split(' ค้างคืน ').join(' ').replace(/\s+/g, ' ').trim();
      return lastMode === 'half' ? (b ? b + ' เลิกเที่ยง' : 'เลิกเที่ยง') : b;
    }

    function checkDate(iso) {
      if (iso && iso > todayISO()) return confirm(`⚠️ วันที่ ${isoToBE(iso)} เลยวันนี้ไปแล้ว\nยืนยันจะบันทึกวันที่นี้ใช่ไหม?`);
      return true;
    }
    function setDateMax() { document.querySelectorAll('input[type=date]').forEach(i => { if (i.id !== 'ae_bat_date') i.max = todayISO(); }); }


    // จำหน้าที่เปิดล่าสุด (iOS ชอบปิดแอปเบื้องหลัง เปิดใหม่จะได้กลับหน้าเดิม ภายใน 6 ชม.)
    let uiRestored = false;
    function uiSave() { try { lsSet('raioy_ui', JSON.stringify({ t: Date.now(), tab: curTab, fil: curFil, plot: plotOpen, sp: stockPane, fp: fleetPane })); } catch (e) {} }
    function uiRestore() {
      try {
        const u = JSON.parse(lsGet('raioy_ui') || 'null');
        if (!u || Date.now() - u.t > 6 * 3600 * 1000) return;
        if (u.tab) curTab = u.tab; if (u.fil) curFil = u.fil; plotOpen = u.plot || ''; stockPane = u.sp || 'stock'; fleetPane = u.fp || 'mach';
        document.querySelectorAll('.filter-chip').forEach(e => e.classList.toggle('active', (e.getAttribute('onclick') || '').indexOf(`'${curFil}'`) !== -1));
      } catch (e) {}
    }
    function init(d, fromCache) {
      if (!d || typeof d !== 'object' || (!d.partial && !Array.isArray(d.plots))) { // รีวิวก้อน 2: กันข้อมูลเสียทับ gData · จากเครื่อง = โยนให้ startApp ลบแล้วโหลดใหม่
        if (fromCache) throw new Error('ข้อมูลไม่ครบ (ไม่มีรายการแปลง)');
        dbg('init: หลังบ้านคืนข้อมูลไม่ครบ ไม่ทับของเดิม'); return;
      }
      if (d && d.partial && gData) { d = Object.assign({}, gData, d); delete d.partial; } // หลังบ้านคืนเฉพาะส่วน (readSome_) → รวมกับของเดิม
      gData = d; if (!gData.lands) gData.lands = []; if (!gData.damages) gData.damages = []; if (!gData.pins) gData.pins = []; if (!gData.guards) gData.guards = []; if (!gData.rainLog) gData.rainLog = []; if (!gData.watches) gData.watches = []; if (!gData.yields) gData.yields = []; if (!gData.rockPoints) gData.rockPoints = []; if (!gData.rockLogs) gData.rockLogs = []; if (!gData.chatRules) gData.chatRules = [];
      if (!uiRestored) { uiRestored = true; uiRestore(); }
      if (!fromCache) saveCache(d); popOpts(); switchTab(curTab, true); renderFleet(); renderStock(); setDateMax(); uiSave();
      if (!fromCache) setTimeout(() => { try { flSeedLeaf(); } catch (e) {} }, 1500);
    }

    function calcDays(dStr) {
      if (!dStr || dStr === '-' || dStr === 'nan') return null;
      let p = dStr.trim().split('/'); if (p.length !== 3) return null;
      let y = parseInt(p[2], 10); if (y > 2400) y -= 543;
      let dt = new Date(y, parseInt(p[1], 10) - 1, parseInt(p[0], 10)), now = new Date();
      now.setHours(0, 0, 0, 0); dt.setHours(0, 0, 0, 0);
      return Math.max(0, Math.round((now - dt) / 86400000));
    }

    
    const invItem = n => (gData.inventory || []).find(i => i.name === n);
    function fmtQty(it, q) {
      const pack = num(it.pack_size) || 1, unit = it.unit || '';
      if (pack > 1) return `${r1(q / pack)} ${it.pack_name || unit} (${r1(q).toLocaleString()} ${unit})`;
      return `${r1(q)} ${unit}`;
    }
    function stockState(it) {
      const q = num(it.stock), ro = num(it.reorder_point);
      if (q < 0) return 'neg';
      if (ro > 0 && q <= ro) return 'low';
      if (q === 0) return 'zero';
      return 'ok';
    }

    function getActiveDeployments() {
      let map = {};
      gData.plots.forEach(p => {
        if ((p.status_note || '').includes('[กำลังทำ]')) {
          let lastLog = gData.activities.find(a => a.plot_id === p.plot_id && (a.remark || '').includes('[⏳กำลังทำ]'));
          if (lastLog) {
            (lastLog.equipment || '').split(',').map(s => s.trim()).forEach(e => { if (e && e !== '-') map[e] = `${p.plot_id} (${p.plot_name}) โดย ${lastLog.operator}`; });
            // 2 ธ.ค. 69 Tester-UX: พรขับรถไถ P10 กำลังทำ แต่หน้าคนงานขึ้น "ว่าง" → คนทำงานก็นับว่าไม่ว่าง
            String(lastLog.operator || '').split(/s*[,+/]s*/).map(s => s.trim()).forEach(w => { if (w && w !== '-' && !map[w]) map[w] = `${p.plot_id} (${p.plot_name})`; });
          }
        }
      });
      return map;
    }

    // พ.ย.–ธ.ค. ใกล้ตัด: ไม่เตือนคิวน้ำ/ฉีดยา ยกเว้นอ้อยใหม่อายุน้อยกว่า 6 เดือน
    const YOUNG_NEW_DAYS = 180, YOUNG_RATOON_DAYS = 210; // อ้อยตอตัดช้า (เช่น ยายเวียน ตัด พ.ค.) อายุ < 7 เดือนตอน พ.ย. = ฤดูนี้ยังไม่ตัด ไม่งดน้ำ (23 พ.ย. 69)
    const youngCane = (p, d) => d !== null && d !== undefined && d < (p.cane_type === 'อ้อยใหม่' ? YOUNG_NEW_DAYS : YOUNG_RATOON_DAYS);
    function isNearHarvest(p, pDays) {
      const m = new Date().getMonth();
      if (m !== 10 && m !== 11) return false;
      return !youngCane(p, pDays);
    }

    function analyze(p) {
      let wDays = calcDays(p.last_water_date), pDays = calcDays(p.plant_date);
      let limit = (p.cane_type === 'อ้อยใหม่') ? (num(S('WATER_DAYS_NEW')) || 12) : (num(S('WATER_DAYS_RATOON')) || 15);
      let sMin = num(S('SPRAY_DAY_MIN')) || 6, sMax = num(S('SPRAY_DAY_MAX')) || 13;
      let noteStr = p.status_note || '';
      let isOngoing = noteStr.includes('[กำลังทำ]');
      let isHarvested = noteStr.includes('✅ ตัดอ้อย');
      let badges = [], isUrg = isOngoing, cls = isOngoing ? 'ongoing' : '', next = 'ดูแลตามปกติ (ยังไม่มีคิวด่วน)', nextCls = '';

      if (pDays !== null) badges.push(`<span class="badge-smart bg-secondary text-white">🌱 อายุ ${Math.floor(pDays / 30)}ด. ${pDays % 30}ว.</span>`);
      if (p.cane_variety && p.cane_variety !== '-' && p.cane_variety !== 'nan') badges.push(`<span class="badge-smart bg-light text-dark border">🌾 พันธุ์: ${p.cane_variety}</span>`);

      if (guardOf(p.plot_id)) badges.push(`<span class="badge-smart bg-light text-dark border">🛡️ มีคนเฝ้า</span>`);
      if (isOngoing) {
        badges.push(`<span class="badge-smart bg-primary text-white">🔄 กำลังทำงานค้างอยู่</span>`);
        next = '⏳ ลุยงานที่ค้างให้จบ (เสร็จแล้วกดปุ่ม "งานเสร็จ")'; nextCls = 'ongoing';
      } else if (isHarvested) {
        badges.push(`<span class="badge-smart bg-dark text-white">🏁 ตัดอ้อยส่งโรงงานเสร็จแล้ว</span>`);
        cls = 'harvested'; next = '🌱 รอบำรุงตอ / ริปเปอร์ / ฝังปุ๋ยฤดูกาลถัดไป';
      } else if (p.cane_type === 'อ้อยใหม่' && pDays === null) {
        badges.push(`<span class="badge-smart bg-light text-secondary border">🌱 ยังไม่ปลูก</span>`);
        next = 'ยังไม่ปลูก (ใส่วันปลูกในข้อมูลแปลงเมื่อปลูกแล้ว)';
      } else if (isNearHarvest(p, pDays)) {
        badges.push(`<span class="badge-smart bg-light text-secondary border">🌾 ช่วงใกล้ตัด งดให้น้ำ</span>`);
        next = 'ช่วงใกล้ตัด (พ.ย.–ธ.ค.) ไม่ต้องให้น้ำ';
      } else if (wDays === null) {
        badges.push(`<span class="badge-smart bg-light text-secondary border">💧 ยังไม่ระบุวันน้ำล่าสุด</span>`);
        next = 'กด "+ บันทึก" เพื่อเริ่มงาน หรืออัปเดตวันให้น้ำ';
      } else if (wDays >= limit) {
        badges.push(`<span class="badge-smart bg-danger text-white">🚨 ขาดน้ำ ${wDays} วัน (ครบ ${limit}ว.)</span>`);
        isUrg = true; cls = 'urgent-water'; next = '🔥 ถึงคิวราดร่อง / ขึ้นน้ำรอบต่อไปทันที!'; nextCls = 'urgent';
      } else if (wDays >= sMin && wDays <= sMax && flSprayDue(p)) {
        badges.push(`<span class="badge-smart" style="background:#fd7e14;color:white;">⚠️ หลังน้ำ ${wDays} วัน (ดินหมาด)</span>`);
        isUrg = true; cls = 'urgent-spray'; next = '🔫 ดินกำลังหมาด! ถึงคิวฉีดยาคุมหญ้า'; nextCls = 'urgent';
      } else if (wDays < sMin) {
        badges.push(`<span class="badge-smart bg-info text-dark">💧 เพิ่งให้น้ำ (${wDays} วันก่อน)</span>`);
        next = `ดินยังแฉะ รออีก ${sMin - wDays} วันเตรียมฉีดยาคุมหญ้า`;
      } else {
        badges.push(`<span class="badge-smart bg-success text-white">💧 ให้น้ำแล้ว ${wDays} วัน</span>`);
        next = `รอขึ้นน้ำรอบถัดไปในอีก ${limit - wDays} วัน`;
      }
      // 📋 ขั้นตอนอ้อยใหม่/อ้อยตอ: ขั้นที่ถึงคิว (ฉีดยาที่ขึ้นแบบดินหมาดแล้วไม่ซ้ำ)
      let flow = [];
      if (!isOngoing) { try { flow = flDue(p).filter(s => !(cls === 'urgent-spray' && s.g.includes('ฉีดยา'))); } catch (e) {} }
      if (flow.length) {
        const t = '📋 ถึงคิว: ' + flow.map(s => s.n).join(', ');
        badges.push(`<span class="badge-smart" style="background:#B4630B;color:white;">${esc(t)}</span>`);
        if (nextCls === 'urgent') next += ' · ' + t; else { next = t; nextCls = 'urgent'; }
        isUrg = true;
      }
      return { badges: badges.join(''), isUrg, cls, next, nextCls, isOngoing, isHarvested, flow };
    }

    // ================= V8: หน้าแรก / การ์ดแปลง =================
    const ICON_NEXT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    const ICON_CHECK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
    const plain = s => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
    const TH_DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
    const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    function kindOf(st) {
      if (st.isOngoing) return { k: 'doing', lbl: 'กำลังทำ' };
      if (st.isUrg) return { k: 'urgent', lbl: 'ถึงคิว' };
      if (st.isHarvested) return { k: 'done', lbl: 'ตัดแล้ว' };
      return { k: 'normal', lbl: 'ปกติ' };
    }

    // ป้ายน้ำแบบ V7: แดง = ขาดน้ำ, ส้ม = ดินหมาดฉีดยาได้, ฟ้า = เพิ่งให้น้ำ, เขียว = ปกติ, เทา = ไม่ต้องสนใจ
    // น้ำล่าสุดของแปลงเป็นฝน (ไม่ใช่ขึ้นน้ำ) ไหม → {mm} · ใช้บอกในป้ายน้ำว่า "ฝนตก ข้ามได้"
    function lastRain(p) {
      const d = String(p.last_water_date || '').slice(0, 10); if (!d) return null;
      const A = (gData.activities || []).filter(a => a.plot_id === p.plot_id && String(a.timestamp).slice(0, 10) === d);
      if (A.some(a => a.activity_group === 'ขึ้นน้ำ')) return null;
      const r = A.find(a => a.activity_group === 'ฝนตก'); if (!r) return null;
      return { mm: (String(r.remark).match(/~?([\d.]+)\s*มม/) || [])[1] || '' };
    }
    function waterChip(p, st, pDays, wDays) {
      if (st.isHarvested) return null;
      if (p.cane_type === 'อ้อยใหม่' && pDays === null) return null;
      if (isNearHarvest(p, pDays)) return { c: 'gray', t: wDays === null ? 'งดน้ำ ใกล้ตัด' : `งดน้ำ ใกล้ตัด · น้ำล่าสุด ${wDays} วัน` };
      if (wDays === null) return { c: 'gray', t: 'ยังไม่มีวันน้ำ' };
      const limit = (p.cane_type === 'อ้อยใหม่') ? (num(S('WATER_DAYS_NEW')) || 12) : (num(S('WATER_DAYS_RATOON')) || 15);
      const sMin = num(S('SPRAY_DAY_MIN')) || 6, sMax = num(S('SPRAY_DAY_MAX')) || 13;
      const rn = lastRain(p), rt = rn ? `🌧 ฝนตก${rn.mm ? ` ~${rn.mm} มม.` : ''}` : '';
      if (wDays >= sMin && wDays <= sMax && wDays < limit && flSprayDue(p)) return { c: 'urg', t: `${rn ? 'หลังฝน' : 'หลังน้ำ'} ${wDays} วัน · ดินหมาด ฉีดยาได้` }; // ตรงกับ analyze (เดิมฝนมาก่อน = ไม่ขึ้นฉีดยา)
      if (rn && wDays < limit) return { c: wDays < sMin ? 'blue' : 'ok', t: wDays < sMin ? `${rt} ${wDays ? wDays + ' วันก่อน' : 'วันนี้'} · ข้ามขึ้นน้ำได้` : `${rt} ${wDays} วันก่อน · อีก ${limit - wDays} วันถึงคิว` };
      if (wDays >= limit) return { c: 'red', t: `ขาดน้ำ ${wDays} วัน (ครบ ${limit} ว.)${rn ? ' · ล่าสุดเป็นฝน' : ''}` };
      if (wDays < sMin) return { c: 'blue', t: wDays ? `เพิ่งให้น้ำ ${wDays} วัน` : 'เพิ่งให้น้ำวันนี้' }; // รีวิวก้อน 2: เดิม "0 วัน" · ลบบรรทัดฉีดยาซ้ำที่ไม่มีทางถึง
      return { c: 'ok', t: `ให้น้ำ ${wDays} วันก่อน · อีก ${limit - wDays} วันถึงคิว` };
    }


    // แผนงาน: อ่าน roadmap.json ใน repo เดียวกัน (Claude อัปเดตทุกครั้งที่คุยตกลงกัน)
    // ก้อน 14: แผนงาน + ตั้งค่า อยู่หน้าเดียว (setModal) สลับด้วยแถบบน
    var setTabV = 'set';
    function setTab(t) {
      setTabV = t; $('setTitle').innerText = t === 'plan' ? 'แผนงานที่คุยไว้' : 'ตั้งค่า';
      $('setSeg').innerHTML = [['plan', 'แผนงานที่คุยไว้'], ['set', 'ตั้งค่า']].map(([k, l]) => `<button type="button" class="seg-btn${t === k ? ' active' : ''}" onclick="${k === 'plan' ? 'openPlan(1)' : 'setTab(\'set\')'};document.querySelector('#setModal .modal-body').scrollTop=0">${l}</button>`).join('');
      $('plan-body').style.display = t === 'plan' ? '' : 'none'; $('setPane').style.display = t === 'set' ? '' : 'none';
    }
    function setBackLbl() { $('setModal').dataset.back = { urgent: 'วันนี้', all: 'แปลง', table: 'แปลง', log: 'บันทึก', fleet: 'รถ/คน', stock: 'สต็อก' }[curTab] || 'ย้อน'; }
    function sw6Sync() { document.querySelectorAll('#setModal .sw6').forEach(b => { const on = $(b.dataset.for).value === 'เปิด'; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
    function sw6Tap(b) { const sel = $(b.dataset.for); sel.value = sel.value === 'เปิด' ? 'ปิด' : 'เปิด'; sw6Sync(); saveSettingsUI(true); }
    function openSet() { sw6Sync(); $('set_build').innerText = buildTxt(APP_BUILD); setTab('set'); setBackLbl(); showM('setModal'); }
    function openPlan(inPage) {
      setTab('plan'); if (!inPage) { $('set_build').innerText = buildTxt(APP_BUILD); setBackLbl(); showM('setModal'); }
      const body = $('plan-body');
      fetch('roadmap.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(j => {
        const LBL = { next: ['pd-next', 'ทำต่อไป'], wait: ['pd-wait', 'รอคุณ'], later: ['pd-later', 'ไว้ทีหลัง'], done: ['pd-done', 'เสร็จแล้ว'] };
        body.innerHTML = (j.sections || []).map((sec, si) =>
          `<div class="p6-sec"><b>${esc(sec.title)} <span class="p6-n">${(sec.items || []).length}</span></b>${si === 0 ? `<span class="p6-up">อัปเดต ${esc(j.updated || '')}</span>` : ''}</div>` + (sec.items || []).map(it => {
            const l = LBL[it.status] || LBL.later;
            return `<div class="p6-card ${it.status || 'later'}"><span class="plan-dot ${l[0]}">${l[1]}</span><div class="plan-t">${esc(it.t)}</div>${it.n ? `<div class="plan-n">${esc(it.n)}</div>` : ''}</div>`;
          }).join('')).join('');
      }).catch(() => { body.innerHTML = '<div class="text-muted">โหลดแผนงานไม่ได้ ลองใหม่อีกครั้ง</div>'; })
        .finally(() => {
          let a = []; try { a = JSON.parse(localStorage.getItem('raioy_dbg') || '[]'); } catch (e) {}
          body.insertAdjacentHTML('beforeend', `<details class="mt-4"><summary class="small text-muted">บันทึกการทำงานของแอป (สำหรับ Claude ดูบั๊ก)</summary><pre style="font-size:12px;white-space:pre-wrap;background:#F4F5F4;padding:8px;border-radius:8px;">${esc(a.slice().reverse().join('\n'))}</pre></details>`);
        });
    }


    // ป้ายประจำแปลง (คอลัมน์ tags ในชีต Plots คั่นด้วยจุลภาค)
    const TAG_SAND = 'ดินทราย';
    function plotTags(p) { return String((p && p.tags) || '').split(',').map(x => x.trim()).filter(Boolean); }
    function tagChips(p) {
      return plotTags(p).map(t => t === TAG_SAND
        ? '<span class="chip chip-sand">ดินทราย แห้งง่าย</span>'
        : `<span class="chip chip-gray">${esc(t)}</span>`).join('');
    }

    function plotCard(p, st, logs) {
      const kd = kindOf(st);
      const pDays = calcDays(p.plant_date), wDays = calcDays(p.last_water_date);
      const meta = [`${esc(p.area_rai)} ไร่`];
      if (p.cane_variety && p.cane_variety !== '-' && p.cane_variety !== 'nan') meta.push(`พันธุ์ ${esc(p.cane_variety)}`);
      const wc = waterChip(p, st, pDays, wDays);
      const isNew = p.cane_type === 'อ้อยใหม่';
      const ageTxt = pDays === null ? (isNew ? 'ยังไม่ปลูก' : 'ไม่รู้อายุ') : `${Math.floor(pDays / 30)} ด. ${pDays % 30} ว.`;
      let ph = null; try { ph = flPhaseOf(p); } catch (e) {}
      const chips = `<span class="chip ${isNew ? 'chip-new' : 'chip-rat'}">${isNew ? 'อ้อยใหม่' : 'อ้อยตอ'} · ${ageTxt}</span>` + (ph ? `<span class="chip chip-ph">ตอนนี้${ph.t}</span>` : '') + (wc ? `<span class="chip chip-${wc.c}">${wc.t}</span>` : '') + tagChips(p);
      const edge = st.isOngoing ? 'edge-doing' : (wc && wc.c === 'red') ? 'edge-red' : (wc && wc.c === 'urg') ? 'edge-urg' : '';

      let note = (p.status_note && p.status_note !== 'nan' && p.status_note !== '-') ? plain(p.status_note.replace('[กำลังทำ]', '')) : '';
      const nowKey = st.isOngoing ? 'ตอนนี้กำลังทำ' : 'งานล่าสุด';
      const latest = logs.length ? logs[0].log_id : '';
      const nowClick = latest ? `openLogInspect('${latest}')` : `openDossier('${p.plot_id}')`;
      const next = st.isOngoing ? 'ทำให้จบ แล้วกด "งานเสร็จ"' : plain(st.next);
      const pn = qa(p.plot_name);

      const btns = st.isOngoing
        ? `<button type="button" class="bigbtn bigbtn-main" onclick="openAct('${p.plot_id}','${pn}','finish')">${ICON_CHECK}งานเสร็จ</button>
           <button type="button" class="bigbtn bigbtn-out" onclick="openAct('${p.plot_id}','${pn}','new')">+ บันทึก</button>`
        : `<button type="button" class="bigbtn bigbtn-main" onclick="openAct('${p.plot_id}','${pn}','new')">+ บันทึกงาน</button>
           <button type="button" class="bigbtn bigbtn-out" onclick="openDossier('${p.plot_id}')">ดูแปลง</button>`;

      const tlHtml = logs.map(l => `
          <div class="d-flex justify-content-between align-items-center border-bottom py-2">
            <div onclick="openLogInspect('${l.log_id}')" style="cursor:pointer;flex:1;">
              <b>${esc(l.timestamp)}</b> · <span class="fw-bold" style="color:#1F5E3B">${esc(l.activity_group)}</span>
              ${l.activity_detail !== '-' ? '(' + esc(l.activity_detail) + ')' : ''} ${l.quantity !== '-' ? '[' + esc(l.quantity) + ']' : ''}
              <div class="text-muted small">คน: ${esc(l.operator)} ${l.equipment !== '-' ? '| รถ/ปั๊ม: ' + esc(eqS(l.equipment)) : ''} ${esc(plain(l.remark))}</div>
            </div>
            <div class="d-flex gap-1">
              <button type="button" class="btn btn-sm btn-outline-secondary" onclick="openEditLog('${l.log_id}','${pn}')">แก้</button>
              <button type="button" class="btn btn-sm btn-outline-danger" onclick="delLog('${l.log_id}','${p.plot_id}')">ลบ</button>
            </div>
          </div>`).join('') || '<div class="text-muted">ยังไม่มีประวัติที่บันทึกผ่านแอป</div>';

      return `
        <article class="pc ${edge}">
          <div class="pc-top">
            <div class="pc-name" onclick="openDossier('${p.plot_id}')">
              <span class="pc-id">${esc(p.plot_id)}</span>
              <h2>${esc(p.plot_name)}</h2>
            </div>
            <span class="pill pill-${kd.k}">${kd.lbl}</span>
          </div>
          <p class="pc-meta">${meta.join(' · ')}</p>
          <div class="chips">${chips}</div>
          ${note ? `<div class="pc-now" onclick="${nowClick}"><div class="k">${nowKey}</div><div class="v">${esc(note)}</div></div>` : ''}
          <div class="pc-next ${kd.k === 'urgent' ? 'urgent' : ''}">${ICON_NEXT}<span><b>ขั้นต่อไป:</b> ${esc(next)}</span></div>
          <div class="pc-btns">${btns}</div>
          <div class="pc-foot">
            <button type="button" class="linkbtn muted" onclick="tglTl('${p.plot_id}')">ประวัติ (${logs.length}) ▾</button>
            ${latest ? `<button type="button" class="linkbtn" onclick="openEditLog('${latest}','${pn}')">แก้งานล่าสุด</button>` : ''}
          </div>
          <div class="timeline-box" id="tl_${p.plot_id}">${tlHtml}</div>
        </article>`;
    }

    // ===== ฝากดู =====
    const WATCH_REASONS = ['ขึ้นน้ำ', 'หว่านปุ๋ย', 'ฉีดยา', 'น้ำขัง สูบออก', 'ไปดูอาการ'];
    const watchesOf = pid => (gData.watches || []).filter(w => w.plot_id === pid);
    let wtReason = 'ขึ้นน้ำ', wtSel = new Set();
    function openWatch(pid) {
      wtReason = 'ขึ้นน้ำ'; wtSel = new Set(pid ? [pid] : []);
      $('wt_note').value = '';
      renderWatchForm(); showM('watchModal');
    }
    function renderWatchForm() {
      $('wt_reasons').innerHTML = WATCH_REASONS.map(r => `<button type="button" class="wr-chip ${r === wtReason ? 'on' : ''}" onclick="wtReason='${r}';renderWatchForm()">${r}</button>`).join('');
      const groups = [], idx = {};
      gData.plots.forEach(p => { const l = plotLoc(p.plot_name); if (!(l in idx)) { idx[l] = groups.length; groups.push({ l, ps: [] }); } groups[idx[l]].ps.push(p); });
      $('wt_plots').innerHTML = groups.map(g => `<div class="v5-grp">${esc(g.l)}</div><div class="grouped-card">${g.ps.map(p => `
        <label class="status-row v5-ck"><span class="status-title">${esc(p.plot_name)}</span><input type="checkbox" ${wtSel.has(p.plot_id) ? 'checked' : ''} onchange="this.checked?wtSel.add('${p.plot_id}'):wtSel.delete('${p.plot_id}');wtCnt()"></label>`).join('')}</div>`).join('');
      wtCnt();
    }
    function wtCnt() { const n = wtSel.size; $('wt_cnt').innerText = n ? `เลือก ${n} แปลง` : 'ยังไม่เลือก'; $('btnWatch').innerText = n ? `ฝากดู (${n} แปลง)` : 'ฝากดู'; }
    function submitWatch() {
      if (!wtSel.size) return alert('เลือกแปลงก่อนครับ');
      call('addWatch', [[...wtSel], wtReason, $('wt_note').value.trim()], d => { hideModal('watchModal'); init(d); }, $('btnWatch'));
    }
    function doneWatch(id, btn) {
      if (!confirm('ดูแล้ว / ทำแล้ว เอาออกจากฝากดู?')) return;
      call('closeWatch', [id], d => init(d), btn); // ปุ่มล็อกระหว่างส่ง (เดิมกดซ้ำได้)
    }
    function cancelWatchUi(id) {
      if (!confirm('ยกเลิกฝากดูนี้? (ลงผิด/ไม่ต้องดูแล้ว · ลบทิ้ง ไม่เก็บเป็นประวัติ)')) return;
      call('cancelWatch', [id], d => init(d));
    }
    // บันทึกงานจากฝากดู: เปิดฟอร์มพร้อมเลือกหมวดให้
    function actFromWatch(pid, reason) {
      const p = gData.plots.find(x => x.plot_id === pid); if (!p) return;
      openAct(pid, p.plot_name, 'new');
      if (reason === 'ขึ้นน้ำ') selGrp('ขึ้นน้ำ');
      else if (reason === 'หว่านปุ๋ย') selGrp('ใส่ปุ๋ย');
      else if (reason === 'ฉีดยา') selGrp('ฉีดยา');
      else if (reason === 'น้ำขัง สูบออก') { selGrp('ขึ้นน้ำ'); $('water_det').value = 'สูบน้ำขังออก'; }
    }

    // ===== แท็บวันนี้: ฝากดู → กำลังทำ → ถึงคิว เป็นบรรทัดเดียวแบบหน้าแปลง แตะแล้วมีปุ่ม =====
    let todayOpen = '';
    function tglToday(k) { todayOpen = todayOpen === k ? '' : k; render(); }
    // ===== ผลผลิตต่อแปลง: เทียบอ้อยใหม่ / ตอ 1 / ตอ 2 (ชีต Yields) =====
    let ylPid = '', ylId = '';
    const YL_STAGES = ['อ้อยใหม่', 'ตอ 1', 'ตอ 2', 'ตอ 3+'];
    const ylRai = y => num(y.area_rai) || num(((gData.plots || []).find(p => p.plot_id === y.plot_id) || {}).area_rai);
    function ylSeasonGuess() { const n = new Date(), y = n.getFullYear() + 543, m = n.getMonth(); const a = m >= 9 ? y : y - 1; return `${a}/${String(a + 1).slice(2)}`; }
    function openYield(pid, id) {
      const p = (gData.plots || []).find(x => x.plot_id === pid); if (!p) return;
      const y = id ? (gData.yields || []).find(x => x.yield_id === id) : null;
      ylPid = pid; ylId = id || '';
      $('yl_title').innerText = `${p.plot_id} ${p.plot_name}`; ylArea = num(p.area_rai); $('yl_area').innerText = ylArea ? `เนื้อที่ ${ylArea} ไร่` : '';
      $('yl_stage').value = y ? y.stage : (p.cane_type === 'อ้อยใหม่' ? 'อ้อยใหม่' : 'ตอ 1');
      $('yl_season').value = y ? y.season : ylSeasonGuess();
      $('yl_date').value = y ? beToISO(y.cut_date) : '';
      $('yl_tons').value = y ? num(y.tons) : '';
      $('yl_ccs').value = y && num(y.ccs) ? num(y.ccs) : '';
      $('yl_note').value = y ? (y.note || '') : '';
      $('yl_hint').innerText = ylArea ? `เนื้อที่ ${ylArea} ไร่ · ตัน/ไร่ คำนวณให้เองจากน้ำหนักอ้อยรวม` : 'แปลงนี้ยังไม่มีเนื้อที่ในระบบ คำนวณตัน/ไร่ไม่ได้';
      ylSegR(); ylCalc(); showM('yieldModal');
    }
    let ylArea = 0;
    function ylSegR() { $('yl_seg').innerHTML = ['อ้อยใหม่', 'ตอ 1', 'ตอ 2', 'ตอ 3+'].map(k => `<button type="button" class="seg-btn${$('yl_stage').value === k ? ' active' : ''}" onclick="$('yl_stage').value='${k}';ylSegR()">${k}</button>`).join(''); }
    function ylCalc() { const t = num($('yl_tons').value); $('yl_pr').innerText = t > 0 && ylArea ? (t / ylArea).toFixed(1) : '—'; }
    function submitYield() {
      const tons = num($('yl_tons').value); if (!(tons > 0)) return alert('ใส่น้ำหนักอ้อย (ตัน) ก่อนครับ');
      const iso = $('yl_date').value, pid = ylPid;
      call('saveYield', [{ yield_id: ylId, plot_id: pid, stage: $('yl_stage').value, season: $('yl_season').value.trim(), cut_date: iso ? isoToBE(iso) : '', tons, ccs: num($('yl_ccs').value) || '', note: $('yl_note').value.trim() }],
        d => { hideModal('yieldModal'); init(d); openDossier(pid); }, $('btnYield'));
    }
    function delYield(id, pid) {
      if (!confirm('ลบรายการผลผลิตนี้?')) return;
      call('deleteYield', [id], d => { init(d); openDossier(pid); });
    }
    // เฉลี่ยตัน/ไร่ ถ่วงด้วยเนื้อที่ (รวมตัน ÷ รวมไร่) แยกตามรอบที่ตัด
    function yieldCompareHtml() {
      const ys = (gData.yields || []).filter(y => num(y.tons) > 0 && ylRai(y) > 0);
      if (!ys.length) return '';
      const rows = YL_STAGES.map(st => {
        const a = ys.filter(y => y.stage === st); if (!a.length) return '';
        const t = a.reduce((s, y) => s + num(y.tons), 0), r = a.reduce((s, y) => s + ylRai(y), 0);
        const cs = a.filter(y => num(y.ccs) > 0), ccs = cs.length ? (cs.reduce((s, y) => s + num(y.ccs), 0) / cs.length).toFixed(1) : '-';
        return `<tr><td><b>${st}</b></td><td class="text-end">${a.length}</td><td class="text-end">${r.toFixed(1)}</td><td class="text-end"><b>${(t / r).toFixed(2)}</b></td><td class="text-end">${ccs}</td></tr>`;
      }).join('');
      return `<div class="table-responsive"><table class="table table-sm small mb-1"><thead class="table-light"><tr><th>รอบที่ตัด</th><th class="text-end">แปลง-ครั้ง</th><th class="text-end">ไร่</th><th class="text-end">ตัน/ไร่</th><th class="text-end">CCS</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    function dossierYieldHtml(p) {
      const mine = (gData.yields || []).filter(y => y.plot_id === p.plot_id).sort((a, b) => (beToISO(b.cut_date) || '').localeCompare(beToISO(a.cut_date) || ''));
      const list = mine.map(y => {
        const r = ylRai(y), tpr = r > 0 ? (num(y.tons) / r).toFixed(2) : '-';
        return `<div class="d-flex justify-content-between align-items-center border-bottom py-1"><span><b>${esc(y.stage)}</b> · ${esc(y.season || '')}${y.cut_date ? ' · ตัด ' + esc(y.cut_date) : ''}<br><span class="text-muted">${num(y.tons)} ตัน · <b>${tpr} ตัน/ไร่</b>${num(y.ccs) ? ' · CCS ' + num(y.ccs) : ''}${y.note ? ' · ' + esc(y.note) : ''}</span></span>
          <span class="text-nowrap"><button type="button" class="btn btn-sm btn-outline-success py-0" onclick="openYield('${p.plot_id}','${qa(y.yield_id)}')">แก้</button> <button type="button" class="btn btn-sm btn-outline-danger py-0" onclick="delYield('${qa(y.yield_id)}','${p.plot_id}')">ลบ</button></span></div>`;
      }).join('');
      return `<div class="p-2 bg-light rounded border mb-3"><div class="d-flex justify-content-between align-items-center mb-1"><div class="fw-bold text-success">⚖️ ผลผลิตส่งโรงงาน (${mine.length})</div>
        <button type="button" class="btn btn-sm btn-success fw-bold py-0" onclick="openYield('${p.plot_id}')">+ บันทึกผลผลิต</button></div>
        ${list || '<div class="small text-muted">ยังไม่มี · พอตัดเสร็จและรู้น้ำหนักจากโรงงาน กด + บันทึก</div>'}
        ${(gData.yields || []).length ? `<div class="fw-bold text-secondary small mt-2 mb-1">เทียบทั้งไร่ (ทุกแปลงที่บันทึก)</div>${yieldCompareHtml()}` : ''}</div>`;
    }

    // ช่วงฉีดยาที่ยังทันวันนี้ ถ้าหมดแล้ว (เช่น เปิดแอปตอนค่ำ) ดูพรุ่งนี้แทน — เดิมขึ้น "ไม่เหมาะ" ทั้งที่แค่เลยเวลา
    function sprayWhen(r) {
      const now = new Date().getHours(), t0 = todayISO(), d1 = new Date(); d1.setDate(d1.getDate() + 1);
      const t1 = `${d1.getFullYear()}-${pad(d1.getMonth() + 1)}-${pad(d1.getDate())}`;
      const all0 = wxSpray(r, t0), left = all0.filter(x => x.b > now);
      if (left.length) return { ok: true, t: `ฉีดยาได้ ${sprayTxt(left)}` };
      if (!all0.length && now < 15) return { ok: false, t: 'วันนี้ลม/ฝนไม่เหมาะฉีดยา' };
      const tm = r.daily.time.includes(t1) ? wxSpray(r, t1) : [];
      return tm.length ? { ok: true, t: `พรุ่งนี้ฉีดยาได้ ${sprayTxt(tm)}` } : { ok: false, t: 'พรุ่งนี้ลม/ฝนไม่เหมาะฉีดยา' };
    }

    // ===== พยากรณ์ฝนช่วยตัดสินใจในหน้าวันนี้ (แปลงถึงคิวน้ำ/ฉีดยา) =====
    function wxHint(p, st) {
      try {
        if (st.cls !== 'urgent-water' && st.cls !== 'urgent-spray') return '';
        const locs = wxLocs(); if (!wxData || wxData.key !== wxKey(locs)) return '';
        const i = locs.findIndex(l => (l.plots || []).includes(p.plot_id)); if (i < 0 || !wxData.res[i]) return '';
        const r = wxData.res[i], t0 = todayISO(), d1 = new Date(); d1.setDate(d1.getDate() + 1);
        const t1 = `${d1.getFullYear()}-${pad(d1.getMonth() + 1)}-${pad(d1.getDate())}`;
        const mm = iso => { const k = r.daily.time.indexOf(iso); return k < 0 ? null : num(r.daily.precipitation_sum[k]); };
        if (st.cls === 'urgent-water') {
          const hit = [[mm(t0), 'วันนี้'], [mm(t1), 'พรุ่งนี้']].find(x => x[0] !== null && x[0] >= WX_ASK_MM);
          return hit ? ` · 🌧️ พยากรณ์ฝน${hit[1]} ~${Math.round(hit[0])} มม. อาจรอดูฝนก่อนได้` : '';
        }
        return ' · ' + sprayWhen(r).t;
      } catch (e) { return ''; }
    }

    // ===== รอตัดฤดูนี้ (ต.ค.–มี.ค.): แปลงที่ยังไม่ตัดตั้งแต่ 1 ต.ค. เรียงอายุมากก่อน · ครบตัด = อ้อยใหม่ ≥ 300 วัน / อ้อยตอ ≥ 330 วัน (อายุจาก flInfo) =====
    const CUT_MONTHS = [9, 10, 11, 0, 1, 2];
    let cutAll = false;
    function nearCutList() {
      if (!CUT_MONTHS.includes(new Date().getMonth())) return [];
      const t0 = todayISO(), n = new Date(), s0 = `${n.getMonth() >= 9 ? n.getFullYear() : n.getFullYear() - 1}-10-01`, out = [];
      gData.plots.forEach(p => {
        let i = null; try { i = flInfo(p); } catch (e) {}
        if (!i || !i.start || i.pre) return;
        if (String(p.status_note || '').includes('ตัดอ้อย') && String(p.status_note || '').includes('[กำลังทำ]')) return;
        if (i.start >= s0) return;
        const age = flDd(i.start, t0);
        out.push({ p, age, type: i.type, ripe: age >= (i.type === 'อ้อยใหม่' ? 300 : 330) });
      });
      return out.sort((a, b) => b.age - a.age);
    }
    const ageTxt = d => `${Math.floor(d / 30)} เดือน${d % 30 ? ' ' + (d % 30) + ' วัน' : ''}`;
    function nearCutHtml(head) {
      const L = nearCutList(); if (!L.length) return '';
      const show = cutAll ? L : L.slice(0, 5), nr = L.filter(r => r.ripe).length;
      return head('รอตัดฤดูนี้', L.length + ' แปลง') + `<div class="srow-s" style="padding:0 4px 6px">${nr ? `<b style="color:#8A5A0B">อายุครบตัดแล้ว ${nr} แปลง</b>` : 'ยังไม่มีแปลงอายุครบตัด'} · ครบตัด = อ้อยใหม่ 10 เดือน / อ้อยตอ 11 เดือน</div>
        <div class="srow-box">${show.map(({ p, age, type, ripe }) => `<div class="srow ${ripe ? 'srow-cut' : ''}"><button type="button" class="srow-main" onclick="openDossier('${p.plot_id}')">
          <span class="srow-l"><span class="srow-n">${esc(p.plot_name)}</span><span class="srow-s">${esc(type)} · ${r1(num(p.area_rai))} ไร่</span></span>
          <span class="cut-age"${ripe ? '' : ' style="color:#1F2A23"'}>${ageTxt(age)}<small>${ripe ? 'ครบตัด' : 'อายุ'}</small></span></button></div>`).join('')}
        ${L.length > 5 ? `<div class="srow"><button type="button" class="srow-main" style="justify-content:center;color:#1F5E3B;font-weight:600" onclick="cutAll=!cutAll;render()">${cutAll ? 'ย่อ' : `ทั้งหมด ${L.length} แปลง`}</button></div>` : ''}</div>`;
    }
    // ===== งาน 7 วันล่าสุด (15 พ.ย. 69 แทน "เมื่อวาน–วันนี้"): ใครทำอะไร ที่ไหน กี่ถัง — ไม่นับฝนตก · วันที่ไม่มีงานไม่โชว์ (ยกเว้นวันนี้) =====
    // ถัง: ลงหลายแปลงในข้อความเดียว quantity ซ้ำทุกแถว → นับครั้งเดียวต่อชุด (log_id ก่อน "_") ใช้ตัวนี้ทุกหน้า
    const logBatch = l => String(l.log_id || '').split('_')[0] + '|' + String(l.timestamp || '').split(' ')[0];
    function tankOf(logs) {
      const seen = {}; let t = 0;
      (logs || []).forEach(l => { const m = /([\d.]+)\s*ถัง/.exec(l.quantity || ''); if (!m) return; const k = logBatch(l); if (seen[k]) return; seen[k] = 1; t += num(m[1]); });
      return t;
    }
    const logWho = l => String(l.operator || '').split(/\s*[+,]\s*/).map(x => x.trim()).filter(x => x && x !== '-' && x !== 'ไม่ระบุ' && x !== 'ธรรมชาติ');
    // ยาของงานฉีดชุดนั้น: 1) ที่ตัดสต็อกจริง 2) ไม่มี และเป็น "ฉีดรอบไร่" → ตามสูตรหญ้ารอบไร่ของไร่ (chems.json formulas.edge) × ถัง เขียนกำกับ "ตามสูตร" 3) อื่น ๆ ไม่โชว์ ไม่เดา
    const EDGE_MIX = ['กลูโฟสิเนต 15 เอสแอล', 'ฟอร์ซาซิน'];
    const isEdgeSpray = l => l.activity_group === 'ฉีดยา' && /รอบไร่|ขอบแปลง/.test(String(l.activity_detail || '') + String(l.remark || ''));
    const qtyTxt = (q, u) => u === 'ml' && q >= 1000 ? `${r1(q / 1000)} ลิตร` : u === 'g' && q >= 1000 ? `${r1(q / 1000)} กก.` : `${r1(q)} ${u === 'ml' ? 'มล.' : u === 'g' ? 'กรัม' : u}`;
    // ยาโชว์ทั้งภาชนะที่เห็นจริง + ปริมาณ (ผู้ใช้ 15 พ.ย. 69: กลูโฟนับเป็นแกลลอนจริง) เช่น "8 ลิตร (2 แกลลอน)" · ชื่อภาชนะตาม pack_name ในสต็อก
    const qtyPk = (q, n) => { const it = invItem(n) || {}, pk = num(it.pack_size); return qtyTxt(q, it.unit) + (pk > 1 && it.pack_name ? ` (${r1(q / pk)} ${it.pack_name})` : ''); };
    // ===== ฉีดรอบไร่: รอบนี้เหลือแปลงไหน ยาพอไหม (25 พ.ย. 69 ผู้ใช้: "ยาเหลือ 2 ถัง แต่คำนวณต้อง 2.5 ก็บอกว่าไม่พอ" · ซื้อยาทีละนิด) =====
    // รอบ = พื้นที่ที่เพิ่งฉีดรอบไร่ (ภายใน 14 วัน) ไล่ย้อนงานในพื้นที่เดียวกันที่ห่างกันไม่เกิน 7 วัน · ถังต่อแปลง: ครั้งก่อนของแปลงนั้นเอง (ฉีดแค่ด้านที่มีหญ้าเหมือนเดิม)
    // ไม่เคยฉีด = ระยะรอบแปลง ÷ เฉลี่ย ม./ถัง ของไร่ (ด้านติดถนนไม่ได้ฉีด ค่าเลยต่างกัน 160–380 ม./ถัง) · ตัดแปลงที่นัด "สับ/ยังไม่ปลูก/ไม่ต้องฉีด" ไว้
    const bndM = b => { const p = String(b || '').split(';').map(x => x.split(',').map(Number)).filter(x => x.length === 2 && !isNaN(x[0]) && !isNaN(x[1])); if (p.length < 3) return 0; let L = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; L += Math.hypot((c[1] - a[1]) * 111320 * Math.cos(a[0] * Math.PI / 180), (c[0] - a[0]) * 110540); } return L; };
    function edgeBatches() {
      const B = {}; (gData.activities || []).filter(isEdgeSpray).forEach(l => { const k = logBatch(l), m = /([\d.]+)\s*ถัง/.exec(l.quantity || ''); const o = B[k] = B[k] || { iso: beToISO(l.timestamp), t: 0, pids: [] }; if (m) o.t = Math.max(o.t, num(m[1])); if (!o.pids.includes(l.plot_id)) o.pids.push(l.plot_id); });
      const P = id => (gData.plots || []).find(p => p.plot_id === id) || {};
      return Object.values(B).map(o => { const per = o.pids.map(id => bndM(P(id).boundary)), sum = per.reduce((a, b) => a + b, 0); return { ...o, per, sum, share: o.pids.map((id, i) => sum ? o.t * per[i] / sum : o.t / o.pids.length) }; }).sort((a, b) => a.iso < b.iso ? 1 : -1);
    }
    function edgeTanksFor(pid, B, avg) { // ถังที่คาดว่าจะใช้ของแปลงนี้
      const mine = B.filter(b => b.t && b.pids.includes(pid)), m = bndM(((gData.plots || []).find(p => p.plot_id === pid) || {}).boundary);
      const own = mine.length ? mine.filter(b => dayDiff(b.iso, mine[0].iso) <= 3).reduce((a, b) => a + b.share[b.pids.indexOf(pid)], 0) : 0; // แปลงเดียวฉีดหลายวัน (90 วา 16–17 พ.ย.) รวมกัน
      const v = own || (m && avg ? m / avg : 0);
      return { t: v ? Math.ceil(v * 2 - 0.2) / 2 : 0, own: !!own, m: Math.round(m) };
    }
    function edgeStockTanks(minus, add) { // ยาตามสูตรรอบไร่ ผสมได้กี่ถัง (ตัวที่น้อยสุด) · minus = ถังที่กำลังจะตัด · add = {ชื่อยา: ปริมาณที่จะเข้า}
      const mix = EDGE_MIX.map(n => (gData.inventory || []).find(i => i.name === n)).filter(i => i && num(i.per_tank)).map(i => ({ ...i, stock: Math.max(0, num(i.stock) + (num((add || {})[i.name]) || 0) - (minus || 0) * num(i.per_tank)) }));
      if (!mix.length) return null;
      return { t: Math.min(...mix.map(i => i.stock / num(i.per_tank))), mix };
    }
    // extra: { done: [pid ที่กำลังจะบันทึกว่าฉีดแล้ว], used: ถังที่จะตัดสต็อก, add: {ชื่อยา: ปริมาณที่จะซื้อเข้า} } — ใช้ตอนการ์ดแชตยังไม่บันทึก
    function edgeRound(extra) {
      extra = extra || {}; const t0 = todayISO(), B = edgeBatches(), P = gData.plots || [], pn = id => (P.find(p => p.plot_id === id) || {}).plot_name || '';
      const ex = B.filter(b => b.t && b.sum), seen = new Set(), avgM = ex.reduce((a, b) => a + b.pids.reduce((s2, id, i) => seen.has(id) ? s2 : (seen.add(id), s2 + b.per[i]), 0), 0), avg = ex.length ? avgM / ex.reduce((a, b) => a + b.t, 0) : 224; // ระยะแต่ละแปลงนับครั้งเดียว (ฉีดสองวัน = ถังรวม)
      const last = (extra.done || []).length ? { iso: t0, pids: extra.done } : B[0];
      if (!last || dayDiff(last.iso, t0) > 14) return null;
      const loc = plotLoc(pn(last.pids[0])); if (!loc) return null;
      const inLoc = id => plotLoc(pn(id)) === loc, mine = B.filter(b => b.pids.some(inLoc));
      let start = last.iso; for (const b of mine) { if (dayDiff(b.iso, start) > 7) break; if (b.iso < start) start = b.iso; }
      const done = {}; mine.filter(b => b.iso >= start).forEach(b => b.pids.filter(inLoc).forEach(id => { if (!done[id] || b.iso > done[id]) done[id] = b.iso; }));
      (extra.done || []).filter(inLoc).forEach(id => { done[id] = t0; });
      const open = (gData.reminders || []).filter(r => r.status !== 'done').concat((extra.rems || []).map(text => ({ text, date: '' }))); // นัด/รอทำในการ์ดที่ยังไม่บันทึก
      const unplanted = id => { const p = P.find(q => q.plot_id === id) || {}; return !beToISO(p.plant_date || ''); }; // ยังไม่มีวันปลูก = ไม่ฉีดรอบไร่ ใช้รถไถสับ (29 พ.ย. 69 ผู้ใช้)
      const skip = id => unplanted(id) || open.some(r => String(r.text || '').includes(pn(id)) && /สับ|ยังไม่ปลูก|ไม่ต้องฉีด|ไม่ฉีด/.test(r.text));
      const plan = id => (open.find(r => String(r.text || '').includes(pn(id)) && /ฉีด/.test(r.text) && beToISO(r.date)) || {}).date;
      const all = P.filter(p => plotLoc(p.plot_name) === loc);
      const left = all.filter(p => !done[p.plot_id] && !skip(p.plot_id)).map(p => ({ p, ...edgeTanksFor(p.plot_id, B.filter(b => b.iso < start), avg), when: beToISO(plan(p.plot_id) || '') }));
      const skipped = all.filter(p => !done[p.plot_id] && skip(p.plot_id)).map(p => p);
      const need = left.reduce((a, x) => a + x.t, 0), st = edgeStockTanks(extra.used, extra.add);
      return { loc, start, avg: Math.round(avg), done: Object.keys(done).map(id => ({ p: P.find(p => p.plot_id === id), iso: done[id] })).filter(x => x.p), left, skipped, need, st,
        short: st ? Math.max(0, need - st.t) : 0, buy: st ? st.mix.map(i => { const def = need * num(i.per_tank) - i.stock, pk = num(i.pack_size) || 1; return def > 0 ? `${i.name} ${Math.ceil(def / pk)} ${i.pack_name || ''}`.trim() : ''; }).filter(Boolean) : [] };
    }
    const edgeSub = (n, loc) => String(n).replace(loc, '').replace(/^\s*\(|\)\s*$/g, '').trim() || n;
    function edgeLine(R) { // บรรทัดสรุปเดียว ใช้ทั้งหน้าวันนี้และการ์ดแชต
      if (!R || !R.left.length) return '';
      const st = R.st ? `ยาผสมได้ ${r1(Math.floor(R.st.t * 2) / 2)} ถัง` : '';
      return `เหลือ ${R.left.map(x => edgeSub(x.p.plot_name, R.loc) + (x.t ? ` ~${r1(x.t)}` : '')).join(' · ')} ถัง${R.left.length > 1 ? ` · รวม ~${r1(R.need)} ถัง` : ''}${st ? ' · ' + st : ''}${R.short > 0 ? ` → ไม่พอราว ${r1(Math.ceil(R.short * 2) / 2)} ถัง` : R.st && R.st.t - R.need < 0.5 ? ' → พอดี ๆ ไม่มีเผื่อ' : ''}`;
    }
    function td5EdgeHtml() {
      const R = edgeRound(); if (!R || !R.left.length) return '';
      const short = R.short > 0, tight = !short && R.st && R.st.t - R.need < 0.5;
      return `<section>${td5Head('ฉีดรอบไร่ · ' + esc(R.loc))}<div class="grouped-card">${td5Row({ click: 'td5Edge()', icCls: short || tight ? 'is-due' : 'is-ok', ic: short || tight ? FM5I.wn : FM5I.ok,
        t: `เหลือ ${R.left.length} แปลง${R.done.length ? ` · ฉีดแล้ว ${R.done.length}` : ''}`, pill: short ? '<span class="u-pill-crit">🔴 ยาไม่พอ</span>' : tight ? '<span class="u-pill-warn">⚠️ ยาพอดี ๆ</span>' : '', warn: short,
        s: esc(edgeLine(R).replace(/^เหลือ /, '')) })}</div></section>`;
    }
    function td5Edge() {
      const R = edgeRound(); if (!R) return;
      const row = (n, s, c) => `<div class="edge-r"><span>${esc(n)}</span><span class="tabular" style="${c ? 'color:' + c + ';font-weight:700' : ''}">${s}</span></div>`;
      td5Open('ฉีดรอบไร่ · ' + R.loc, `เริ่มรอบ ${thDate(R.start)}`,
        td5Box('ยังเหลือ', R.left.map(x => row(edgeSub(x.p.plot_name, R.loc), `~${r1(x.t)} ถัง${x.when ? ' · ' + calLbl(x.when) : ''}<br><small style="color:#4B5563">${x.own ? 'จากครั้งก่อนของแปลงนี้' : `รอบแปลง ${x.m} ม. ÷ ${R.avg} ม./ถัง`}</small>`)).join(''))
        + td5Box('ยา', (R.st ? row('ผสมได้อีก', `${r1(Math.floor(R.st.t * 2) / 2)} ถัง`) + R.st.mix.map(i => row(i.name, qtyPk(num(i.stock), i.name))).join('') : '') + row('ต้องใช้', `~${r1(R.need)} ถัง`, R.short > 0 ? '#991B1B' : '') + (R.buy.length ? row('ควรซื้อเพิ่ม', esc(R.buy.join(' · ')), '#9A3412') : ''))
        + td5Box('ฉีดแล้วรอบนี้', R.done.map(x => row(edgeSub(x.p.plot_name, R.loc), calLbl(x.iso))).join('') + R.skipped.map(p => row(edgeSub(p.plot_name, R.loc), beToISO(p.plant_date || '') ? 'ข้าม (มีนัดสับ)' : 'ข้าม · ยังไม่ปลูก ใช้รถไถสับ')).join(''))
        + `<div class="an-l4" style="margin:8px 4px">ค่าประมาณ · แปลงที่เคยฉีดใช้ถังของครั้งก่อน (ฉีดเฉพาะด้านที่มีหญ้า) · เฉลี่ยทั้งไร่ ${R.avg} ม./ถัง</div>`);
    }
    // รอทำ ยังไม่มีวัน (25 พ.ย. 69 · 2 ธ.ค. 69: รวมค้างซ่อมรถ + แสดงไมล์ปัจจุบัน/คงเหลือ + เตือนอัปเดตไมล์ · 9 ธ.ค. 69: แยกหมวด + ปุ่มตั้งวันด่วน)
    let td5TodoCat = 'all';
    function td5TodoClassify(r, vehNames, plotNames) {
      const dueKm = remDueKm(r), veh = dueKm > 0 ? remVeh(r) : null;
      const txt = String(r.text || ''), low = txt.toLowerCase();
      if (dueKm > 0 || veh || /^(?:รับรถ|อยู่ร้าน):/.test(r.on_event || '')
        || /อู่|ซ่อม|น้ำมันเครื่อง|ถ่ายน้ำมัน|กรอง|แบต|ยาง|เบรก|อะไหล่|ไมล์|ทะเบียน|ภาษี|พ\.ร\.บ/.test(txt)) return 'car';
      if (plotNames.some(pn => pn.length >= 2 && txt.includes(pn))
        || /แปลง|สับ|ไถ|ให้น้ำ|ขึ้นน้ำ|ฉีดยา|พ่นยา|ใส่ปุ๋ย|ฝังปุ๋ย|อ้อย|ปลูก|ตัดอ้อย|พรวน|ยกร่อง|ชักร่อง|หญ้า|ไร่/.test(txt)) return 'farm';
      if (/ถาม|สอบถาม|เช็กราคา|โทรเช็ค|โทรหา/.test(txt)) return 'other';
      if (vehNames.some(vn => vn.length >= 2 && low.includes(vn))
        || /สิบล้อ|หกล้อ|กระบะ|พ่วง|เครื่องสูบ/.test(txt)) return 'car';
      return 'other';
    }
    function td5TodoHtml() {
      const R = (gData.reminders || []).filter(r => r.status !== 'done' && !beToISO(r.date) && !r.on_event && !td5IsHidden('rem', r.rem_id));
      const V = (gData.assets || []).filter(a => a.category && a.category !== 'Worker').flatMap(a => vehTodos(a.name).map(l => ({ a, l })));
      const total = R.length + V.length;
      if (!total) return '';
      const vehNames = (gData.assets || []).filter(a => a.category && a.category !== 'Worker').flatMap(a => [a.name, eqS(a.name)].filter(Boolean)).map(s => String(s).toLowerCase());
      const plotNames = (gData.plots || []).flatMap(p => [p.plot_name, td5Sub(p.plot_name, plotLoc(p.plot_name))].filter(Boolean));
      const CAT_META = {
        farm: '<span class="td5-cat-pill is-farm">🌱 งานไร่</span>',
        car: '<span class="td5-cat-pill is-car">🚛 รถ &amp; ซ่อมบำรุง</span>',
        other: '<span class="td5-cat-pill is-other">📝 งานค้าง/สอบถาม</span>'
      };
      const items = [];
      R.forEach(r => {
        const cat = td5TodoClassify(r, vehNames, plotNames);
        const dueKm = remDueKm(r), veh = dueKm > 0 ? remVeh(r) : null;
        const doneBtn = `<span class="td5-row-r"><button type="button" class="td5-chk" aria-label="ทำแล้ว" onclick="event.stopPropagation();td5QuickDone('rem','${esc(qa(r.rem_id))}','${esc(qa(r.text))}')">✓</button>${TD5_CHEV}</span>`;
        if (dueKm > 0 && veh) {
          const st = vehKmStale(veh), kmLeft = st.curKm > 0 ? dueKm - st.curKm : null;
          const sub = st.curKm > 0
            ? `ไมล์ตอนนี้ <span class="u-num">${st.curKm.toLocaleString('en-US')}</span> กม. · ${urgKmHtml(kmLeft)}`
            : '<span class="u-warn">⚠️ ยังไม่เคยจดไมล์</span>';
          const pill = CAT_META[cat] + (st.stale ? ' <span class="u-pill-warn">⚠️ อัปเดตไมล์</span>' : '');
          const icCls = (kmLeft !== null && kmLeft <= 500) ? 'is-car' : (st.stale || (kmLeft !== null && kmLeft <= 1500)) ? 'is-due' : 'is-muted';
          items.push({ cat, html: td5Row({ click: `td5Todo('${qa(r.rem_id)}')`, icCls, ic: FM5I.cl, t: esc(r.text), pill, s: sub, btn: doneBtn }) });
          return;
        }
        items.push({ cat, html: td5Row({ click: `td5Todo('${qa(r.rem_id)}')`, icCls: 'is-muted', ic: FM5I.cl, t: esc(r.text), pill: CAT_META[cat], s: r.created ? '<span class="u-sub">จดไว้ ' + esc(thDate(beToISO(r.created))) + '</span>' : '', btn: doneBtn }) });
      });
      V.forEach(({ a, l }) => {
        items.push({ cat: 'car', html: td5Row({
          click: `vehOpen('${qa(a.name)}')`, icCls: 'is-car', ic: '<span style="font-size:17px;line-height:1">🔧</span>',
          t: `${esc(eqS(a.name))} · ${esc(l.detail)}`, pill: CAT_META.car,
          s: `<span class="u-sub">ค้างซ่อม${l.timestamp ? ' · จดไว้ ' + esc(thDate(beToISO(l.timestamp)) || l.timestamp) : ''}</span>`
        }) });
      });
      const cnt = k => items.filter(x => x.cat === k).length;
      const tabs = [
        { k: 'all', lb: 'ทั้งหมด', n: total },
        { k: 'farm', lb: 'งานไร่', n: cnt('farm') },
        { k: 'car', lb: 'รถ/ซ่อม', n: cnt('car') },
        { k: 'other', lb: 'สอบถาม', n: cnt('other') }
      ];
      const activeCat = tabs.some(t => t.k === td5TodoCat && t.n > 0) ? td5TodoCat : 'all';
      const tabBar = `<div class="seg-bar" role="tablist">${tabs.map(t => `<button type="button" role="tab" aria-selected="${activeCat === t.k}" class="seg-btn${activeCat === t.k ? ' active' : ''}"${t.n === 0 ? ' disabled' : ''} onclick="td5TodoCat='${t.k}';render()">${t.lb} <span class="seg-cnt tabular">${t.n}</span></button>`).join('')}</div>`;
      const shown = items.filter(x => activeCat === 'all' || x.cat === activeCat).map(x => x.html).join('');
      return `<section>${td5Head('รอทำ', `<span class="sec-badge is-muted tabular">${total} · ยังไม่มีวัน</span>`)}${tabBar}<div class="grouped-card">${shown}</div></section>`;
    }
    function td5Todo(id) {
      const r = (gData.reminders || []).find(x => x.rem_id === id); if (!r) return;
      const t1 = isoAdd(todayISO(), 1), dueKm = remDueKm(r), veh = dueKm > 0 ? remVeh(r) : null;
      let kmBox = '';
      if (dueKm > 0 && veh) {
        const st = vehKmStale(veh), kmLeft = st.curKm > 0 ? dueKm - st.curKm : null;
        const line1 = st.curKm > 0
          ? `ไมล์ตอนนี้ <span class="u-num">${st.curKm.toLocaleString('en-US')}</span> กม. · ครบที่ <span class="u-num">${dueKm.toLocaleString('en-US')}</span> กม. · ${urgKmHtml(kmLeft)}`
          : `<span class="u-warn">⚠️ ยังไม่เคยจดไมล์</span> · ครบที่ <span class="u-num">${dueKm.toLocaleString('en-US')}</span> กม.`;
        const line2 = (st.date ? `อัปเดตล่าสุด ${esc(thDate(st.date))}${st.age > 0 ? ` (${st.age} วันก่อน)` : ' (วันนี้)'}` : 'ยังไม่มีประวัติอัปเดตไมล์')
          + (st.stale ? ' <span class="u-pill-warn">⚠️ อัปเดตไมล์</span>' : '');
        kmBox = `<div class="grouped-card" style="padding:12px;margin-bottom:10px">
          <div class="sim-label" style="margin-bottom:6px;color:#111827">อัปเดตเลขไมล์ล่าสุด · ${esc(eqS(veh.name))}</div>
          <div class="tabular" style="font-size:13.5px;margin-bottom:4px;line-height:1.5">${line1}</div>
          <div class="u-sub" style="font-size:13px;margin-bottom:8px">${line2}</div>
          <div style="display:flex;gap:8px;align-items:center">
            <input id="tdKmIn" type="text" inputmode="numeric" style="flex:1;min-width:0;min-height:44px;font-size:16px;border:1px solid var(--border);border-radius:10px;padding:0 10px" placeholder="${st.curKm ? 'ไมล์เดิม ' + st.curKm.toLocaleString('en-US') : 'พิมพ์เลขไมล์ปัจจุบัน'}" aria-label="เลขไมล์ล่าสุด">
            <button type="button" class="bigbtn bigbtn-main" id="tdKmSv" style="width:auto;min-height:44px;padding:0 16px;white-space:nowrap" onclick="vehSaveKm('${qa(veh.name)}','tdKmIn',this,'${qa(id)}')">บันทึกไมล์</button>
          </div>
        </div>`;
      }
      td5Open(r.text, 'รอทำ · ยังไม่มีวัน', kmBox + `<div class="grouped-card" style="padding:12px"><div class="sim-label" style="margin-bottom:6px">ได้วันแล้ว</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="task-inline-btn" style="min-height:44px" onclick="remDo('move','${esc(qa(id))}',this,'${t1}').then(ok=>{if(ok)td5Close()})">พรุ่งนี้</button><button type="button" class="task-inline-btn" style="min-height:44px" onclick="remDo('move','${esc(qa(id))}',this,'${isoAdd(t1, 1)}').then(ok=>{if(ok)td5Close()})">มะรืน</button>
        <input type="date" id="tdTodoDate" value="" class="km5-sel" style="flex:1 1 140px;min-height:44px;font-size:16px;border:1px solid var(--border);border-radius:10px;padding:0 8px" min="${todayISO()}" aria-label="เลือกวัน"><button type="button" class="task-inline-btn" style="min-height:44px" onclick="const el=$('tdTodoDate');if(!el||!el.value){if(el)el.focus();return;}remDo('move','${esc(qa(id))}',this,el.value).then(ok=>{if(ok)td5Close()})">ตั้งวัน</button></div></div>
        <div class="plot-action-row" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="task-inline-btn is-doing" style="min-height:44px;flex:1" onclick="remDo('done','${esc(qa(id))}',this).then(ok=>{if(ok)td5Close()})">✓ ทำแล้ว</button><button type="button" class="task-inline-btn" style="min-height:44px;flex:1" onclick="td5Close();remToLog('${esc(qa(id))}')">ทำแล้ว → จดเป็นงาน</button><button type="button" class="task-inline-btn" style="min-height:44px;color:#B42318;border-color:#FECACA;background:#FEF2F2" onclick="if(confirm('ลบรายการนี้?'))remDo('del','${esc(qa(id))}',this).then(ok=>{if(ok)td5Close()})">ลบ</button></div>`);
    }
    function logChems(logs) {
      const ids = new Set((logs || []).map(l => l.log_id)), sum = {};
      (gData.stockLogs || []).forEach(x => { if (!ids.has(x.ref_log_id)) return; const q = -num(String(x.change_qty).replace(/,/g, '')); if (q <= 0) return; const o = sum[x.item_name] = sum[x.item_name] || { q: 0, u: x.unit }; o.q += q; });
      if (Object.keys(sum).length) return 'ยา: ' + Object.keys(sum).map(n => `${n} ${qtyPk(sum[n].q, n)}`).join(' · ');
      const t = tankOf((logs || []).filter(isEdgeSpray)); if (!t) return '';
      const mix = EDGE_MIX.map(n => (gData.inventory || []).find(i => i.name === n)).filter(i => i && num(i.per_tank));
      return mix.length ? `ยาตามสูตรรอบไร่ ${r1(t)} ถัง: ` + mix.map(i => `${i.name} ${qtyPk(num(i.per_tank) * t, i.name)}`).join(' · ') : '';
    }
    function recentHtml(head) {
      const pname = id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id;
      const days = [];
      for (let k = 0; k < 7; k++) { const t = new Date(); t.setDate(t.getDate() - k); days.push({ iso: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`, lb: k === 0 ? 'วันนี้' : k === 1 ? 'เมื่อวาน' : `${TH_DAY[t.getDay()]} ${t.getDate()} ${TH_MON[t.getMonth()]}` }); }
      const all = (gData.activities || []).filter(a => a.activity_group !== 'ฝนตก' && a.activity_group !== 'ฝนตกเหมาแปลง');
      let wk = 0;
      const body = days.map((d, di) => {
        const acts = all.filter(a => beToISO(String(a.timestamp || '').split(' ')[0]) === d.iso);
        if (!acts.length) return di ? '' : `<div class="rc-day"><div class="rc-none"><span>ยังไม่มีบันทึกงานวันนี้</span><button type="button" class="rc-go" onclick="switchTab('log')">+ บันทึกงาน</button></div></div>`;
        const G = {};
        acts.forEach(a => {
          const det = a.activity_detail && a.activity_detail !== '-' ? a.activity_detail : '', who = logWho(a).join(' + ');
          const g = G[grpLabel(a) + '|' + det + '|' + who] = G[grpLabel(a) + '|' + det + '|' + who] || { lb: det || grpLabel(a), who, ps: [], logs: [], doing: 0, spray: a.activity_group === 'ฉีดยา' };
          if (!g.ps.includes(a.plot_id)) g.ps.push(a.plot_id);
          g.logs.push(a); if (String(a.remark || '').includes('กำลังทำ')) g.doing++;
        });
        const dayT = tankOf(acts.filter(a => a.activity_group === 'ฉีดยา')); wk += dayT;
        return `<div class="rc-day"><div class="rc-dl">${d.lb}${dayT ? ` · ฉีดรวม ${r1(dayT)} ถัง` : ''}</div>${Object.keys(G).map(k => { const g = G[k], t = tankOf(g.logs), ch = g.spray ? logChems(g.logs) : '';
          return `<div class="rc-j"><b>${esc(g.lb)}</b>${t ? ` · <b style="color:#B42318">${r1(t)} ถัง</b>` : ''}${g.doing ? ' (กำลังทำ)' : ''}<br><span><b style="font-weight:600;color:#1F5E3B">${esc(g.who || 'ไม่ระบุคน')}</b> · ${g.ps.map(id => esc(pname(id))).join(', ')}</span>${ch ? `<br><span>${esc(ch)}</span>` : ''}</div>`; }).join('')}</div>`;
      }).join('');
      return head('งาน 7 วันล่าสุด', wk ? `ฉีดยารวม ${r1(wk)} ถัง` : '') + `<div class="srow-box">${body}</div>`;
    }

    // ===== 📅 ปฏิทินงาน (K1 16 พ.ย. 69 แทนการ์ด "งาน 7 วันล่าสุด" ในหน้าวันนี้): แถบ 7 วัน / เต็มเดือน · แตะวัน = รายการวันนั้น + จดงานวันนั้น =====
    // ทึบ = เกิดแล้ว (งานตามหมวด DS_COL · 🛡️ เฝ้าไร่ม่วง · ⛽ น้ำตาล) · กลวง = วันข้างหน้า (ครบตัด / ทะเบียนหมด / ฝนพยากรณ์) · ถึงคิวตามผังยังไม่ใส่ (ผังไม่มีวันคาดตรง ๆ ไม่เดา)
    let calSel = '', calYM = '', calMv = null;
    const isoAdd = (iso, k) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
    const CAL_GUARD = '#6D28D9', CAL_FUEL = '#9A3412';
    const calRemHide = (r, iso, t0) => r.status !== 'done' && iso <= t0 && dayDiff(iso, t0) <= 30;
    function calIndex() {
      const X = {}, at = iso => X[iso] = X[iso] || { logs: [], rain: [], fuel: [], guards: [], ripe: [], reg: [], rem: [], fin: [], wx: null };
      const t0 = todayISO();
      (gData.notes || []).forEach(n => { const iso = beToISO(n.date); if (iso) (at(iso).notes = at(iso).notes || []).push(n); });
      // 🚚 เรื่องรถ (22 พ.ย. 69 ผู้ใช้: ชาร์จแบตหน้ายาว ขึ้นปฏิทินด้วยไหม) — ประวัติรถรวมเป็นแถวเดียวต่อคันต่อวัน แตะ = เปิดหน้ารถ · ไม่เอาบันทึกวันหมดภาษี
      (gData.assetLogs || []).forEach(l => { if (/ทะเบียน|ภาษี/.test(l.event_type || '')) return; const iso = beToISO(String(l.timestamp || '').split(' ')[0]); if (!iso) return;
        const o = at(iso); o.veh = o.veh || {}; (o.veh[l.asset_name] = o.veh[l.asset_name] || []).push(l); });
      (gData.reminders || []).forEach(r => { const iso = beToISO(r.date); if (!iso) return; if (!calRemHide(r, iso, t0)) at(iso).rem.push(r);
        if (r.repeat === 'สัปดาห์') for (let k = 1; k <= 10; k++) { const d = isoAdd(iso, 7 * k); if (!calRemHide(r, d, t0)) at(d).rem.push(r); } }); // ทุกวันไม่ใส่จุด (รก) แต่ขึ้นแถวทุกวัน
      (gData.activities || []).forEach(a => { const iso = beToISO(String(a.timestamp || '').split(' ')[0]); if (!iso) return;
        const fm = String(a.remark || '').match(/เสร็จ (\d{1,2}\/\d{1,2}\/\d{4})/); if (fm) { const fi = beToISO(fm[1]); if (fi && fi !== iso) (at(fi).fin = at(fi).fin || []).push(a); }
        (/^ฝนตก/.test(a.activity_group) ? at(iso).rain : at(iso).logs).push(a); });
      try { fuelTeams().forEach(t => t.gives.forEach(g => { if (g.iso) at(g.iso).fuel.push({ team: t.team, qty: g.qty, ref: g.ref, iso: g.iso }); })); } catch (e) {}
      // 🟫 ผลดูดินหน้างาน + 📷/📝 บันทึกแปลง (23 พ.ย. 69 ผู้ใช้: "วันนี้ไปดูที่ตลาดนัด เข้าไปสับหญ้าไม่ได้ น่าจะลงไว้ด้วย")
      (gData.soilChecks || []).forEach(c => { const iso = beToISO(c.date); if (iso) (at(iso).soil = at(iso).soil || []).push(c); });
      (gData.plotPhotos || []).forEach(x => { const iso = beToISO(String(x.timestamp || '').split(' ')[0]); if (!iso) return; const o = at(iso), k = String(x.photo_id || '').replace(/_\d+$/, '');
        o.pnote = o.pnote || {}; (o.pnote[k] = o.pnote[k] || { ...x, plots: [] }).plots.push(x.plot_id); });
      (gData.guards || []).forEach(g => { const st = guardStat(g); if (st.future) { at(st.s).guards.push(g); return; }
        for (let d = st.s, k = 0; d <= st.e && k < 400; d = isoAdd(d, 1), k++) { if (d === st.e && !st.open && d !== st.s) break; at(d).guards.push(g); } });
      try { nearCutList().forEach(r => { const left = (r.type === 'อ้อยใหม่' ? 300 : 330) - r.age; if (left > 0) at(isoAdd(t0, left)).ripe.push(r); }); } catch (e) {}
      try { regItems().forEach(i => { const iso = beToISO(i.exp); if (iso && iso >= t0) at(iso).reg.push(i); }); } catch (e) {}
      try { const locs = wxLocs();
        if (wxData && wxData.key === wxKey(locs)) locs.forEach((l, i) => { const r = wxData.res[i]; if (!r) return;
          r.daily.time.forEach((iso, k) => { if (iso < t0) return; const mm = Math.round(num(r.daily.precipitation_sum[k]) * 10) / 10; if (mm < 5) return;
            const w = at(iso); if (!w.wx || mm > w.wx.mm) w.wx = { mm, loc: l.loc }; }); }); } catch (e) {}
      return X;
    }
    function calDots(o) {
      if (!o) return '';
      const d = [];
      [...new Set(o.logs.map(grpLabel))].forEach(g => d.push(`<i style="background:${DS_COL[g] || '#4A524D'}"></i>`));
      if (o.rain.length) d.push(`<i style="background:${DS_COL['ฝนตก']}"></i>`);
      if (o.guards.length) d.push(`<i style="background:${CAL_GUARD}"></i>`);
      if (o.fuel.length) d.push(`<i style="background:${CAL_FUEL}"></i>`);
      if ((o.notes || []).length) d.push(`<i style="background:#0E7490"></i>`);
      if ((o.soil || []).length || o.pnote) d.push(`<i style="background:#8B5E34"></i>`);
      if (o.veh) d.push(`<i style="background:#475569"></i>`);
      if (o.rem.length) d.push(`<i class="o" style="border-color:#D97706;border-width:2px"></i>`);
      if (o.ripe.length) d.push(`<i class="o" style="border-color:${DS_COL['ตัดอ้อย']}"></i>`);
      if (o.reg.length) d.push(`<i class="o" style="border-color:#B54708"></i>`);
      if (o.wx) d.push(`<i class="o" style="border-color:#1D6FB8"></i>`);
      return d.slice(0, 4).join('');
    }
    const calLbl = iso => { const t = todayISO(); if (iso === t) return 'วันนี้'; if (iso === isoAdd(t, -1)) return 'เมื่อวาน'; if (iso === isoAdd(t, 1)) return 'พรุ่งนี้';
      const d = new Date(iso + 'T00:00:00'); return `${TH_DAY[d.getDay()]} ${d.getDate()} ${TH_MON[d.getMonth()]}`; };
    // แถวรายการในวัน (17 พ.ย. 69 ผู้ใช้: "จัด format ให้ดูง่าย แนวเดียวกัน ชื่อใคร ทำอะไร ที่ไหน") — ทุกแถวโครงเดียว: ไอคอน | ทำอะไร (+จำนวน) / ใคร · ที่ไหน / รายละเอียดเทา
    function djRow({ icon, dot, what, amt, tag, who, where, extra, attrs = '', cls = '', inner = '', inner0 = '' }) {
      return `<div class="rc-j dj ${cls}"${attrs}><span class="dj-i">${dot ? `<i style="background:${dot}"></i>` : icon}</span><div class="dj-b"><div class="dj-t">${what}${amt ? ` <b class="dj-a${/ถัง/.test(amt) ? ' r' : ''}">${amt}</b>` : ''}${tag ? ` <span class="dj-g">${tag}</span>` : ''}</div>`
        + (who || where ? `<div class="dj-w">${who ? `<b>${who}</b>` : ''}${who && where ? ' · ' : ''}${where || ''}</div>` : '') + (inner0 || '') + (extra ? `<div class="dj-x">${extra}</div>` : '') + inner + `</div></div>`;
    }
    const djWhere = (ids, pname) => { const L = {}; ids.forEach(id => { const nm = pname(id), l = plotLoc(nm), sub = nm.replace(l, '').replace(/^\s*\(|\)\s*$/g, '').trim() || nm; (L[l] = L[l] || []).push(sub); });
      return Object.keys(L).map(l => esc(l) + (L[l].length && L[l][0] !== l ? `: ${L[l].map(esc).join(', ')}` : '')).join(' · '); };
    function dayRowsHtml(iso, o) {
      o = o || {}; const t0 = todayISO();
      const pname = id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id;
      const out = [];
      // แยกนัดค้างออกจากปฏิทิน (แบบ A): นัดยังไม่เสร็จที่ถึงกำหนด/เลยกำหนด ≤30 วัน อยู่ใน "ต้องทำวันนี้" แล้ว · คงนัดที่ทำแล้วและนัดวันข้างหน้า
      (o.rem || []).filter(r => !calRemHide(r, iso, t0)).forEach(r => out.push(remRowHtml(r, iso)));
      if (iso > t0) (gData.reminders || []).forEach(r => { if (r.repeat === 'วัน' && beToISO(r.date) && beToISO(r.date) < iso) out.push(remRowHtml(r, iso)); });
      (gData.reminders || []).forEach(r => { const d = beToISO(r.date), n = d ? dayDiff(iso, d) : 0;
        if (iso >= t0 && n > 0 && n <= num(r.lead_days)) out.push(djRow({ icon: '🔔', what: `<span style="color:#6B736E">อีก ${n} วัน · ${esc(r.text)}</span>`, extra: esc(calLbl(d)) })); });
      const acts = o.logs || [];
      if (acts.length) {
        const G = {};
        acts.forEach(a => {
          const det = a.activity_detail && a.activity_detail !== '-' ? a.activity_detail : '', who = logWho(a).join(' + '), k = grpLabel(a) + '|' + det + '|' + who;
          const g = G[k] = G[k] || { lb: det || grpLabel(a), grp: grpLabel(a), who, ps: [], logs: [], doing: 0, spray: a.activity_group === 'ฉีดยา' };
          if (!g.ps.includes(a.plot_id)) g.ps.push(a.plot_id);
          g.logs.push(a); if (String(a.remark || '').includes('กำลังทำ')) g.doing++;
        });
        const dayT = tankOf(acts.filter(a => a.activity_group === 'ฉีดยา'));
        if (dayT) out.push(`<div class="rc-dl">ฉีดรวม ${r1(dayT)} ถัง</div>`);
        // งานเก่าที่ปิดเสร็จวันนี้ กลุ่ม/คนเดียวกัน → รวมเข้าแถวเดียวกัน (17 พ.ย. 69 ผู้ใช้: "หำผันรวมไปเลย วันนี้ที่เสร็จมี 90 วา ต้นสะเดา ข้างสระ")
        (o.fin || []).forEach(a => { const det = a.activity_detail && a.activity_detail !== '-' ? a.activity_detail : '', g = G[grpLabel(a) + '|' + det + '|' + logWho(a).join(' + ')];
          if (!g) return; a._merged = 1; if (!g.ps.includes(a.plot_id)) { g.ps.push(a.plot_id); (g.cont = g.cont || []).push(a); } });
        Object.keys(G).forEach(k => { const g = G[k], t = tankOf(g.logs), ch = g.spray ? logChems(g.logs) : '';
          const lk = g.logs.map(l => l.log_id).join(','), lop = calLogOpen === lk;
          const drg = ` onclick="calTapLog('${qa(lk)}')"` + (g.grp !== 'ตัดอ้อย' ? `${calDrag && calDrag.ids.join(',') === lk ? ' data-lift="1"' : ''} data-ids="${g.logs.map(l => esc(l.log_id)).join(',')}" data-lb="${esc(g.lb + ' · ' + g.ps.map(id => pname(id)).join(', '))}"` : '');
          // ลำดับตามผู้ใช้ (17 พ.ย. 69): งาน / ยา / คน + จำนวน / แปลง … เสร็จ / แปลง … กำลังฉีด
          const og = new Set(g.logs.filter(l => String(l.remark || '').includes('กำลังทำ')).map(l => l.plot_id));
          const later = {}; g.logs.forEach(l => { const m = String(l.remark || '').match(/เสร็จ (\d{1,2}\/\d{1,2}\/\d{4})/), fi = m ? beToISO(m[1]) : ''; if (fi && fi > iso) (later[fi] = later[fi] || []).push(l.plot_id); }); // ทำต่อแล้วไปเสร็จวันหลัง
          const lt = new Set(Object.values(later).flat()), dn = g.ps.filter(id => !og.has(id) && !lt.has(id)), dg = g.ps.filter(id => og.has(id) || lt.has(id)); // วันนั้นยังไม่เสร็จ = กำลังฉีด (ผู้ใช้ 17 พ.ย.: ไม่ต้องเติมวันเสร็จ)
          const ogW = g.spray ? 'กำลังฉีด' : 'กำลังทำ';
          const plotsH = (dn.length ? `<div class="dj-w">${djWhere(dn, pname)} <b class="dj-ok">✓ เสร็จ</b></div>` : '')
            + (dg.length ? `<div class="dj-w">${djWhere(dg, pname)} <b class="dj-og">⏳ ${ogW}</b></div>` : '');
          const contH = g.cont ? `<div class="dj-x">${g.cont.map(a => `${esc(pname(a.plot_id).replace(plotLoc(pname(a.plot_id)), '').replace(/[()]/g, '').trim())} ทำต่อจาก ${dShort(beToISO(String(a.timestamp).split(' ')[0]))}${g.spray ? ' (ถังนับวันนั้น)' : ''}`).join(' · ')}</div>` : '';
          const ic = /สับหญ้า/.test(g.lb) ? '🌿' : ({ 'ขึ้นน้ำ': '💧', 'ฉีดยา': '🔫', 'ใส่ปุ๋ย': '🧪', 'รถไถ': '🚜', 'ตัดอ้อย': '🌾', 'ฝนตก': '🌧️' }[g.grp] || '');
          out.push(djRow({ ...(ic ? { icon: ic } : { dot: DS_COL[g.grp] || '#4A524D' }), what: esc(g.lb), attrs: drg,
            inner0: (ch ? `<div class="dj-x" style="margin-top:0">${esc(ch)}</div>` : '') + `<div class="dj-w"><b>${esc(g.who || 'ไม่ระบุคน')}</b>${t ? ` <b class="dj-a r">${r1(t)} ถัง</b>` : ''}</div>` + plotsH + contH,
            inner: lop ? calEditHtml(g, pname) : '' }));
        });
      }
      // งานเก่าที่ปิด "เสร็จ" วันนี้ (ไม่ย้ายวันงานเก่า) — ไม่ซ้ำแปลงที่มีงานกลุ่มเดียวกันวันนี้แล้ว
      (o.fin || []).filter(a => !a._merged && !acts.some(x => x.plot_id === a.plot_id && x.activity_group === a.activity_group)).forEach(a => {
        const st = beToISO(String(a.timestamp || '').split(' ')[0]);
        out.push(djRow({ icon: '✅', what: `เสร็จ: ${esc(a.activity_detail && a.activity_detail !== '-' ? a.activity_detail : a.activity_group)}`, tag: `เริ่ม ${dShort(st)}`, who: esc(logWho(a).join(' + ') || ''), where: djWhere([a.plot_id], pname) })); });
      if ((o.rain || []).length) {
        const mm = o.rain.reduce((m, x) => Math.max(m, parseFloat((String(x.remark || '').match(/~?([\d.]+)\s*มม/) || [])[1]) || 0), 0);
        const ps = [...new Set(o.rain.map(x => x.plot_id))];
        out.push(djRow({ icon: '🌧', what: 'ฝนตก', amt: mm ? `~${r1(mm)} มม.` : '', where: ps.length > 6 ? `${djWhere(ps.slice(0, 6), pname)} และอีก ${ps.length - 6} แปลง` : djWhere(ps, pname), attrs: ` data-ids="${o.rain.map(x => esc(x.log_id)).join(',')}" data-lb="🌧 ฝนตก${mm ? ` ~${r1(mm)} มม.` : ''}"` }));
      }
      (o.notes || []).forEach(n => { const op = remOpen === 'n' + n.note_id;
        out.push(djRow({ icon: n.kind === 'idea' ? '💭' : '🏠', what: esc(n.text), amt: num(n.amount) ? `${baht(num(n.amount))} บ.` : '', who: esc(n.workers || ''), where: esc(n.cat || 'นอกไร่') + (n.shop ? ' · ' + esc(n.shop) : '') + (n.photo_ids ? ' · 📷' : ''), cls: 'rem-r',
          attrs: ` data-note="${esc(n.note_id)}" data-lb="🏠 ${esc(n.text)}" onclick="remOpen=remOpen==='n${qa(n.note_id)}'?'':'n${qa(n.note_id)}';render()"`,
          inner: op ? `<div class="cal-mvb" onclick="event.stopPropagation()">${n.photo_ids ? `<button type="button" onclick="noteDo('photo','${qa(n.note_id)}')">ดูรูป</button>` : ''}<button type="button" style="color:#B42318;border-color:#E9B8B8" onclick="noteDo('del','${qa(n.note_id)}',this)">ลบ</button></div>` : '' })); });
      Object.keys(o.veh || {}).forEach(nm => { const a = (gData.assets || []).find(x => x.name === nm) || {}, ls = o.veh[nm].slice().reverse();
        const ICON = { Truck: '🚛', Tractor: '🚜', Car: '🚚', Home: '🚗', Moto: '🛵', Pump: '🐍', Worker: '👷' };
        const txt = l => { const t = vehClean(l.detail), e = String(l.event_type || ''); return /🛒/.test(e) ? (/^ซื้อแล้ว/.test(l.parts_or_battery || '') ? 'ซื้อ ' : 'ต้องซื้อ ') + t : /รับรถกลับ|ซ่อมเสร็จ/.test(e) ? 'รับรถกลับ' : isDown(e) ? 'อยู่ร้าน' + (t ? ': ' + t : '') : t || e.replace(/^[^\p{L}]+/u, ''); };
        const shops = ls.map(l => vehShop(l.detail) || ''), one = shops.every(x => x === shops[0]), shop = one ? shops[0] : '', shN = x => 'ร้าน' + x.replace(/^ร้าน/, ''); // 2 ธ.ค. 69: ซ่อมเบรก + ตรอ. วันเดียวกันคนละร้าน เดิมรวมใต้ร้านเดียว
        out.push(djRow({ icon: ICON[a.category] || '🔧', what: esc(eqS(nm)), where: shop ? esc(shN(shop)) : '', extra: ls.map((l, i) => { const t = txt(l); return t ? esc(t) + (!one && shops[i] ? ' (' + esc(shN(shops[i])) + ')' : '') : ''; }).filter(Boolean).join(' · '),
          attrs: a.category && a.category !== 'Worker' ? ` onclick="openAssetHist('${qa(nm)}')" style="cursor:pointer"` : '' })); });
      (o.fuel || []).forEach(f => { const pump = f.team.length === 1 && f.team[0] === PUMP;
        let ex = '';
        if (!pump) { // ให้ไว้ทำอะไร: พอกี่ถัง + ฉีดไปแล้วหรือยังหลังให้ (ทีมเดียวกัน)
          const sp = (gData.activities || []).filter(a => a.activity_group === 'ฉีดยา' && (w => w.length && w.every(n => f.team.includes(n)))(logWho(a))).map(a => ({ a, d: beToISO(String(a.timestamp || '').split(' ')[0]) })).filter(x => x.d && x.d >= f.iso);
          const tk = tankOf(sp.map(x => x.a)), last = sp.map(x => x.d).sort().pop();
          ex = `สำหรับเครื่องพ่นยา · ผสม 2T ${r1(f.qty * fuelCap())} ฝา · พอฉีด ≈ ${r1(f.qty / fuelL())} ถัง<br>` + (tk ? `หลังให้ ฉีดไปแล้ว ${r1(tk)} ถัง (ล่าสุด ${esc(calLbl(last))})` : `ยังไม่ได้ฉีดหลังให้ — เตรียมไว้ฉีดรอบถัดไป`);
          try { const t = fuelTeams().find(t => t.team.slice().sort().join('|') === f.team.slice().sort().join('|')), b = t && fuelBal(t); if (b && iso === t0) ex += ` · ตอนนี้เหลือ ≈ ${r1(b.left)} ลิตร`; } catch (e) {}
        }
        out.push(djRow({ icon: '⛽', what: pump ? 'เติมเบนซิน เครื่องสูบน้ำ' : 'ให้น้ำมัน เบนซิน + 2T', amt: `${r1(f.qty)} ลิตร`, who: pump ? '' : esc(f.team.join(' + ')), extra: ex, cls: 'rem-r',
          attrs: f.ref ? ` data-ids="${esc(f.ref)}" data-lb="⛽ ${pump ? 'เครื่องสูบน้ำ' : esc(f.team.join(' + '))}" onclick="remOpen=remOpen==='f${qa(f.ref)}'?'':'f${qa(f.ref)}';render()"` : '',
          inner: f.ref && remOpen === 'f' + f.ref ? `<div class="cal-mvb" onclick="event.stopPropagation()"><button type="button" style="color:#B42318;border-color:#E9B8B8" onclick="fuelUndo('${qa(f.ref)}','${qa(dShort(f.iso) + ' ' + r1(f.qty) + ' ลิตร')}')">ลบ (ยังไม่ได้ให้ / ลงผิด)</button></div>` : '' })); });
      (o.soil || []).forEach(c => { const ps = String(c.plot_ids || '').split(',').filter(Boolean), bad = /ไม่ได้|ขัง|แฉะ|เปียก/.test(c.state || '');
        out.push(djRow({ icon: '🟫', what: `ดูดินหน้างาน · <span style="color:${bad ? '#B42318' : '#2E7D4F'}">${esc(c.state || '')}</span>`, where: esc(c.area || '') + (ps.length && !c.area ? djWhere(ps, pname) : ''), extra: esc(c.note || '') })); });
      Object.values(o.pnote || {}).forEach(x => { const n = String(x.note || '').replace(/^⚠️ แชตเข้าใจผิด — จดธรรมดาไว้ · /, '');
        out.push(djRow({ icon: x.file_ids ? '📷' : '📝', what: esc(x.diagnosis && !/^📝/.test(x.diagnosis) ? x.diagnosis : x.file_ids ? 'รูปหน้างาน' : 'บันทึกแปลง'), where: djWhere(x.plots, pname), extra: esc(n.slice(0, 160)),
          attrs: x.file_ids ? ` onclick="viewPhotos('${qa(pname(x.plots[0]))}','${qa(x.file_ids)}')" style="cursor:pointer"` : '' })); });
      (iso === t0 ? [] : o.guards || []).forEach(g => { const st = guardStat(g), nth = st.future ? 0 : dayDiff(st.s, iso) + 1;
        out.push(djRow({ icon: '🛡️', what: 'เฝ้าไร่', tag: nth > 0 ? `คืนที่ ${nth}` : '', who: esc(String(g.workers || '').split(/\s*[,+]\s*/).filter(Boolean).join(' + ') || 'ไม่ระบุคน'), where: esc(guardWhere(g)) })); });
      (o.ripe || []).forEach(r => out.push(djRow({ icon: '🌾', what: 'ครบตัด', where: esc(r.p.plot_name), extra: `${esc(r.type)} · อายุครบ ${r.type === 'อ้อยใหม่' ? '10' : '11'} เดือน` })));
      (o.reg || []).forEach(i => out.push(djRow({ icon: '🪪', what: '<span style="color:#B54708">ทะเบียนหมด</span>', where: esc(i.label), extra: i.plate ? esc(i.plate) : '' })));
      if (o.wx && iso >= t0) out.push(djRow({ icon: '🌦', what: '<span style="color:#1D6FB8">พยากรณ์ฝน</span>', amt: `~${r1(o.wx.mm)} มม.`, where: `หนักสุดแถว${esc(o.wx.loc)}`, extra: 'ค่าประมาณจากพยากรณ์' }));
      if (!out.length) out.push(`<div class="rc-none"><span>${iso > t0 ? 'ยังไม่มีอะไรวันนี้' : 'ยังไม่มีบันทึก'}</span></div>`);
      return out.join('');
    }
    // แถวนัด/เตือน: แตะกางปุ่ม · ถึงวัน/เลยแล้ว = "ทำแล้ว → จดเป็นงาน" (เปิดแชตพร้อมข้อความ+วันที่ บันทึกแล้วนัดปิดเอง) · ลากเปลี่ยนวันได้ทุกวัน (รวมวันข้างหน้า)
    let remOpen = '', chatRemId = '';
    function remRowHtml(r, iso, inToday) {
      const t0 = todayISO(), d = beToISO(r.date), op = remOpen === r.rem_id + (inToday ? 't' : ''), due = d <= t0;
      const sub = [inToday ? (d < t0 && r.repeat !== 'วัน' ? `เลยมา ${dayDiff(d, t0)} วัน` : 'นัดวันนี้') : '', r.time ? r.time + ' น.' : '', r.repeat ? repTxt(r.repeat) : '', inToday && !op ? 'แตะเพื่อจัดการ' : ''].filter(Boolean).join(' · ');
      return `<div class="rc-j dj rem-r"${inToday ? '' : ` data-rem="${esc(r.rem_id)}" data-lb="🔔 ${esc(r.text)}"`} onclick="remOpen=remOpen==='${qa(r.rem_id + (inToday ? 't' : ''))}'?'':'${qa(r.rem_id + (inToday ? 't' : ''))}';render()"><span class="dj-i">🔔</span><div class="dj-b"><div class="dj-t">${esc(r.text)}</div>${sub ? `<div class="dj-x">${esc(sub)}</div>` : ''}
        ${op ? `<div class="cal-mvb" onclick="event.stopPropagation()">${due ? `<button type="button" class="go" onclick="remToLog('${qa(r.rem_id)}')">ทำแล้ว → จดเป็นงาน</button><button type="button" onclick="remDo('done','${qa(r.rem_id)}',this)">ทำแล้ว</button>` : ''}<button type="button" style="color:#B42318;border-color:#E9B8B8" onclick="remDo('del','${qa(r.rem_id)}',this)">ลบ</button></div>` : ''}</div>${inToday && !op ? '<span class="td-pill td-pill-urg">นัด</span>' : ''}</div>`;
    }
    function remDo(fn, id, btn, date) {
      if (btn) { btn.disabled = true; btn.textContent = '…'; }
      return callApi('remOp', [{ fn, id, date }]).then(d => { gData.reminders = d.reminders || []; remOpen = ''; render(); return true; })
        .catch(e => { alert('❌ ' + e.message); render(); return false; });
    }
    function noteDo(fn, id, btn, date) {
      const n = (gData.notes || []).find(x => x.note_id === id);
      if (fn === 'photo') { return viewPhotos('🏠 ' + n.text, String(n.photo_ids).split(',').filter(Boolean)); }
      if (btn) { btn.disabled = true; btn.textContent = '…'; }
      return callApi('noteOp', [{ fn, id, date }]).then(d => { gData.notes = d.notes || []; remOpen = ''; render(); return true; }).catch(e => { alert('❌ ' + e.message); render(); return false; });
    }
    function remToLog(id) {
      const r = (gData.reminders || []).find(x => x.rem_id === id); if (!r) return;
      chatRemId = id; const d = beToISO(r.date); chatDate = d < todayISO() && r.repeat !== 'วัน' ? d : '';
      switchTab('log'); setLogMode('chat'); chatPvRender();
      const el = $('chatIn'); el.value = r.text + ' '; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px';
    }
    function calHtml(head) {
      const t0 = todayISO(); if (!calSel) calSel = t0; if (!calYM) calYM = calSel.slice(0, 7);
      const X = calIndex();
      const cell = (iso, dim) => { const d = +iso.slice(8), cls = (iso === t0 ? ' td' : '') + (iso === calSel ? ' sel' : '') + (dim ? ' dim' : '') + (calDrag && calDrag.to === iso ? (iso > t0 && !calDrag.rem ? ' nodrop' : ' drop') : '');
        return `<button type="button" class="cal-c${cls}" data-iso="${iso}" onclick="calPick('${iso}')"><span class="cal-n">${d}</span><span class="cal-dots">${calDots(X[iso])}</span></button>`; };
      const wdays = `<div class="cal-w">${TH_DAY.map(x => `<span>${x.replace('.', '')}</span>`).join('')}</div>`;
      const [y, m] = calYM.split('-').map(Number), first = new Date(y, m - 1, 1), nd = new Date(y, m, 0).getDate();
      let g = ''; for (let k = 0; k < first.getDay(); k++) g += '<span></span>';
      for (let d = 1; d <= nd; d++) g += cell(`${y}-${pad(m)}-${pad(d)}`);
      const grid = `<div class="cal-m"><button type="button" class="cal-nav" aria-label="เดือนก่อน" onclick="calMove(-1)">‹</button><b>${TH_MON_FULL[m - 1]} ${y + 543}</b><button type="button" class="cal-nav" aria-label="เดือนถัดไป" onclick="calMove(1)">›</button></div>${wdays}<div class="cal-g">${g}</div>`;
      const fut = calSel > t0, dm = (iso => { const d = new Date(iso + 'T00:00:00'); return `${d.getDate()} ${TH_MON[d.getMonth()]}`; })(calSel);
      const dd = iso => { const d = new Date(iso + 'T00:00:00'); return `${d.getDate()} ${TH_MON[d.getMonth()]}`; };
      const mv = !calMv ? '' : calMv.err ? `<div class="cal-mv"><b style="color:#B42318">${esc(calMv.err)}</b><div class="cal-mvb"><button type="button" onclick="calMv=null;render()">ตกลง</button></div></div>`
        : `<div class="cal-mv">ย้าย <b>${esc(calMv.lb)}</b><br>จาก ${dd(calMv.from)} → <b>${dd(calMv.to)}</b> ?<div class="cal-mvb"><button type="button" class="go" onclick="calMoveGo(this)">ย้าย</button><button type="button" onclick="calMv=null;render()">ยกเลิก</button></div></div>`;
      const o0 = X[calSel] || {}, hint = (o0.logs || []).some(l => grpLabel(l) !== 'ตัดอ้อย') || (o0.rem || []).length || (o0.rain || []).length || (o0.fuel || []).length || (o0.notes || []).length
        ? `<div class="cal-hint">แตะ = แก้ไข · กดค้างแล้วลากไปวันอื่น = เปลี่ยนวัน</div>` : '';
      calDragInit();
      const btn = mv + hint + (fut ? `<button type="button" class="cal-add" onclick="calLog('${calSel}')">+ นัด/เตือน${calSel === isoAdd(t0, 1) ? 'พรุ่งนี้' : 'วันที่ ' + dm}</button>` : `<button type="button" class="cal-add" onclick="calLog('${calSel}')">+ จดงาน${calSel === t0 ? 'วันนี้' : 'วันที่ ' + dm}</button>`);
      return head('ปฏิทินงาน', '', calSel !== t0 || calYM !== t0.slice(0, 7) ? `<button type="button" class="grp-all" onclick="calSel='';calYM='';render()">วันนี้</button>` : '')
        + `<div class="srow-box"><div class="cal-box">${grid}</div><div class="rc-day cal-day"><div class="cal-sl">${calLbl(calSel)}${calSel !== t0 && calSel.slice(0, 4) !== t0.slice(0, 4) ? ' ' + (+calSel.slice(0, 4) + 543) : ''}</div>${dayRowsHtml(calSel, X[calSel])}${btn}</div></div>`;
    }
    const TH_MON_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
    function calPick(iso) { if (Date.now() - calDragAt < 400) return; calSel = iso; calLogOpen = ''; render(); }
    function calMove(k) { let [y, m] = calYM.split('-').map(Number); m += k; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } calYM = `${y}-${pad(m)}`; render(); }
    // ลากงานไปวันอื่น: กดค้าง 0.4 วิที่แถวงาน → ลากไปวางบนวันในปฏิทิน → ยืนยันในการ์ดเดิม → moveActivities (GAS) · ห้ามวันข้างหน้า / ตัดอ้อย
    let calDrag = null, calDragAt = 0, calLogOpen = '';
    // แตะแถวงาน = แก้ไข (งานเดียวเปิดเลย · หลายแปลงกางปุ่ม "แก้ <แปลง>") · เพิ่งลากเสร็จไม่นับเป็นแตะ
    // แตะแถวงาน = การ์ดแก้ไขกางในที่ (ผู้ใช้ 16 พ.ย.: "ไม่เอาแบบเด้ง") · แก้ทั้งชุดทีเดียว (editActivities) · ลบทีละแปลง/ทั้งชุด (deleteActivities)
    let calDel = '', ceRe = () => render();
    function dsEdit(pid, id) { ceRe = () => dsHist(pid); calLogOpen = calLogOpen === id ? '' : id; calDel = ''; dsHist(pid); }
    function calTapLog(lk) {
      if (Date.now() - calDragAt < 500) return;
      ceRe = () => render(); calLogOpen = calLogOpen === lk ? '' : lk; calDel = ''; render();
    }
    const dash = v => (v = String(v || '').trim()) === '-' ? '' : v;
    function calEditHtml(g, pname) {
      const l = g.logs[0], spray = l.activity_group === 'ฉีดยา', on = String(l.remark || '').includes('[⏳กำลังทำ]');
      const qMix = new Set(g.logs.map(x => dash(x.quantity))).size > 1; // รีวิวก้อน 5: ปฏิทินรวมงานคนละชุด (2 ถัง + 4 ถัง) เป็นแถวเดียว ช่องเดียวแก้ไม่ได้ความหมาย → ปิดช่อง
      const rmk = dash(String(l.remark || '').replace(/\[(⏳กำลังทำ|✅เสร็จสิ้น)\]\s*/g, ''));
      const who = logWho(l), W = [...new Set(['ตัวเอง/แฟน', ...((gData.options || {}).Worker || []), ...who])];
      const inp = (id, v, ph, dis) => `<input id="${id}" class="ce-in" value="${esc(v)}" placeholder="${ph}"${dis ? ' disabled' : ''}>`;
      const row = (lb, body) => `<div class="ce-row"><span>${lb}</span><div>${body}</div></div>`;
      if (calDel) {
        const one = calDel !== 'all', nm = one ? pname((g.logs.find(x => x.log_id === calDel) || {}).plot_id) : '';
        return `<div class="cal-ed" onclick="event.stopPropagation()"><b style="color:#B42318">${one ? `ลบแปลง ${esc(nm)} ออกจากงานนี้?` : `ลบงานนี้ทั้งหมด (${g.logs.length} แปลง)?`}</b><div class="ce-s">${spray ? 'ยาที่ตัดสต็อกจะคืนให้ · ' : ''}ลบแล้วกู้คืนไม่ได้</div>
          <div class="cal-mvb"><button type="button" class="go" style="background:#B42318;border-color:#B42318" onclick="calDelGo(this,'${qa(one ? calDel : g.logs.map(x => x.log_id).join(','))}')">ลบ</button><button type="button" onclick="calDel='';ceRe()">ไม่ลบ</button></div></div>`;
      }
      return `<div class="cal-ed" onclick="event.stopPropagation()">
        ${row('งาน', `<b>${esc(grpLabel(l))}</b>`)}
        ${row('รายละเอียด', inp('ce_det', dash(l.activity_detail), 'เช่น ฉีดหญ้ารอบไร่'))}
        ${row('คน', `<div class="ce-chips" id="ce_who">${W.map(n => `<button type="button" class="ce-chip${who.includes(n) ? ' on' : ''}" onclick="this.classList.toggle('on')">${esc(n)}</button>`).join('')}</div>`)}
        ${row('รถ/เครื่อง', inp('ce_eq', dash(l.equipment), 'ไม่มีเว้นว่าง'))}
        ${row('จำนวน', (qMix ? inp('ce_q', 'หลายชุด ถังไม่เท่ากัน', '', true) + '<div class="ce-s">งานนี้รวมหลายชุดที่จำนวนไม่เท่ากัน แก้จำนวนแยกทีละแปลงในหน้าแปลง</div>' : inp('ce_q', dash(l.quantity), 'เช่น 4 ถัง')) + (spray ? '<div class="ce-s">เปลี่ยนจำนวนถัง = ยาที่ตัดสต็อกปรับตามให้เอง</div>' : ''))}
        ${row('หมายเหตุ', inp('ce_rm', rmk, ''))}
        ${row('สถานะ', `<div class="ce-seg"><button type="button" id="ce_done" class="${on ? '' : 'on'}" onclick="this.classList.add('on');$('ce_on').classList.remove('on')">เสร็จแล้ว</button><button type="button" id="ce_on" class="${on ? 'on' : ''}" onclick="this.classList.add('on');$('ce_done').classList.remove('on')">กำลังทำ</button></div>`)}
        ${row('แปลง', `<div class="ce-chips">${g.logs.map(x => `<span class="ce-chip on">${esc(pname(x.plot_id))}${g.logs.length > 1 ? `<button type="button" aria-label="เอาแปลงนี้ออก" onclick="calDel='${qa(x.log_id)}';ceRe()">✕</button>` : ''}</span>`).join('')}</div>`)}
        ${row('วันที่', `<input id="ce_dt" type="date" class="ce-in ce-dt" value="${beToISO(String(l.timestamp || '').split(' ')[0])}" max="${todayISO()}"${l.activity_group === 'ตัดอ้อย' ? ' disabled' : ''}>${l.activity_group === 'ตัดอ้อย' ? '<div class="ce-s">ตัดอ้อย: เปลี่ยนวันในหน้าแปลง</div>' : ''}`)}
        <div class="cal-mvb"><button type="button" class="go" onclick="calEditGo(this,'${qa(g.logs.map(x => x.log_id).join(','))}',${spray})">บันทึก</button><button type="button" onclick="calLogOpen='';ceRe()">ยกเลิก</button></div>
        <button type="button" class="ce-del" onclick="calDel='all';ceRe()">ลบงานนี้</button></div>`;
    }
    function calEditGo(btn, ids, spray) {
      const box = btn.closest('.cal-ed'), f = { detail: $('ce_det').value, equipment: $('ce_eq').value, remark: $('ce_rm').value, ongoing: $('ce_on').classList.contains('on'),
        operator: [...$('ce_who').querySelectorAll('.ce-chip.on')].map(b => b.textContent.trim()).join(' + ') };
      f.quantity = $('ce_q').disabled ? undefined : $('ce_q').value; // ฉีดยา: หลังบ้านปรับยาที่ตัดตามสัดส่วนถัง (29 พ.ย. 69)
      const L = ids.split(','), l0 = (gData.activities || []).find(a => a.log_id === L[0]) || {}, d0 = beToISO(String(l0.timestamp || '').split(' ')[0]), d1 = $('ce_dt').value;
      if (d1 && d1 > todayISO()) return alert('วันที่เลยวันนี้ไม่ได้ (งานยังไม่เกิด) — ถ้าเป็นแผน ใช้นัด/เตือน');
      if (spray && f.quantity !== undefined && num(l0.quantity) > 0 && !num(f.quantity) && !confirm('ล้างจำนวนถัง = คืนยาที่ตัดสต็อกไว้ของงานนี้ทั้งหมด ใช่ไหม?')) return;
      btn.disabled = true; btn.textContent = 'กำลังบันทึก…';
      const move = d1 && d1 !== d0 && l0.activity_group !== 'ตัดอ้อย';
      // รีวิวก้อน 5: แก้แล้วย้ายวัน = 2 คำขอ · ข้อมูลที่แก้ลงชีตแล้วให้ขึ้นจอทันที ถ้าย้ายวันพังจะบอกว่าแก้แล้วแต่ยังไม่ย้าย (เดิมจอค้างข้อมูลเก่า)
      let edited = false;
      callApi('editActivities', [L, f]).then(d => { edited = true; init(d); return move ? callApi('moveActivities', [L, d1]) : d; })
        .then(d => { calLogOpen = ''; init(d); ceRe(); })
        .catch(e => { alert('❌ ' + (edited ? 'แก้ข้อมูลแล้ว แต่ย้ายวันไม่สำเร็จ: ' : '') + e.message); btn.disabled = false; btn.textContent = 'บันทึก'; if (edited) { calLogOpen = ''; ceRe(); } });
    }
    function calDelGo(btn, ids) {
      btn.disabled = true; btn.textContent = 'กำลังลบ…';
      callApi('deleteActivities', [ids.split(',')]).then(d => { calDel = ''; if (ids.split(',').length > 1 || !calLogOpen.includes(',')) calLogOpen = ''; else calLogOpen = calLogOpen.split(',').filter(x => x !== ids).join(','); init(d); ceRe(); })
        .catch(e => { alert('❌ ' + e.message); ceRe(); });
    }
    function calDragInit() {
      if (window._calDragOn) return; window._calDragOn = 1;
      let tm = null, sx = 0, sy = 0, sw = null;
      document.addEventListener('touchstart', e => { const t0 = e.touches[0]; sw = e.target.closest && e.target.closest('.cal-box') ? { x: t0.clientX, y: t0.clientY } : null; }, { passive: true });
      document.addEventListener('touchend', e => { // ปัดซ้าย/ขวาบนปฏิทิน = เปลี่ยนเดือน
        if (!sw || calDrag) return; const t = e.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y; sw = null;
        if (Math.abs(dx) > 60 && Math.abs(dy) < 50) { calDragAt = Date.now(); calMove(dx < 0 ? 1 : -1); }
      });
      document.addEventListener('touchstart', e => {
        const r = e.target.closest && !e.target.closest('.cal-ed,.cal-mvb') && e.target.closest('.rc-j[data-ids],.rc-j[data-rem],.rc-j[data-note]'); if (!r || calDrag) return;
        const t = e.touches[0]; sx = t.clientX; sy = t.clientY;
        tm = setTimeout(() => { tm = null; calDragStart(r, sx, sy); }, 400);
      }, { passive: true });
      document.addEventListener('touchmove', e => {
        const t = e.touches[0];
        if (tm && (Math.abs(t.clientX - sx) > 8 || Math.abs(t.clientY - sy) > 8)) { clearTimeout(tm); tm = null; }
        if (calDrag) { e.preventDefault(); calDragMove(t.clientX, t.clientY); }
      }, { passive: false });
      const end = e => { if (tm) { clearTimeout(tm); tm = null; } if (calDrag) { const t = e.changedTouches[0]; calDragEnd(t.clientX, t.clientY); } };
      document.addEventListener('touchend', end); document.addEventListener('touchcancel', e => { if (tm) clearTimeout(tm); tm = null; if (calDrag) calDragEnd(-1, -1); });
    }
    function calDragStart(r, x, y) {
      const gh = document.createElement('div'); gh.className = 'cal-ghost'; gh.textContent = r.dataset.lb; document.body.appendChild(gh);
      calDrag = { ids: r.dataset.ids ? r.dataset.ids.split(',') : [], rem: r.dataset.rem || '', note: r.dataset.note || '', lb: r.dataset.lb, from: calSel, gh, row: r, to: '' };
      r.classList.add('cal-lift'); try { navigator.vibrate && navigator.vibrate(15); } catch (e) {}
      calDragMove(x, y);
    }
    function calDragMove(x, y) {
      const D = calDrag; D.gh.style.transform = `translate(${Math.max(8, Math.min(innerWidth - 296, x - 140))}px, ${y - 96}px)`; // ลอยเหนือนิ้ว ไม่บังวันที่จะวาง
      if (y < 110) $('app').scrollBy(0, -12); else if (y > innerHeight - 150) $('app').scrollBy(0, 12); // หน้าเลื่อนที่ #app (window ไม่เลื่อน — เดิมลากถึงขอบแล้วไม่เลื่อนตาม)
      D.gh.style.display = 'none'; const el = document.elementFromPoint(x, y); D.gh.style.display = '';
      const c = el && el.closest('.cal-c'), iso = c ? c.dataset.iso : '';
      document.querySelectorAll('.cal-c.drop,.cal-c.nodrop').forEach(e => e.classList.remove('drop', 'nodrop'));
      if (c && iso !== D.from) c.classList.add(iso > todayISO() && !D.rem ? 'nodrop' : 'drop');
      D.to = c && iso !== D.from ? iso : '';
    }
    function calDragEnd() {
      const D = calDrag; calDrag = null; calDragAt = Date.now(); D.gh.remove(); D.row.classList.remove('cal-lift');
      if (document.querySelector('.rc-j[data-lift]')) render();
      document.querySelectorAll('.cal-c.drop,.cal-c.nodrop').forEach(e => e.classList.remove('drop', 'nodrop'));
      if (!D.to) return;
      calMv = D.to > todayISO() && !D.rem ? { err: 'ย้ายไปวันข้างหน้าไม่ได้ (งานยังไม่เกิด) · ถ้าเป็นแผน รอปุ่มนัด/เตือน' } : { ids: D.ids, rem: D.rem, note: D.note, lb: D.lb, from: D.from, to: D.to };
      render();
    }
    function calMoveGo(btn) {
      const M = calMv; if (!M || !M.ids) return;
      btn.disabled = true; btn.textContent = 'กำลังย้าย…';
      const went = ok => { if (!ok) { calMv = null; return render(); } calMv = null; calSel = M.to; calYM = M.to.slice(0, 7); render(); }; // ย้ายไม่สำเร็จ = อยู่วันเดิม
      if (M.note) return noteDo('move', M.note, null, M.to).then(went);
      if (M.rem) return remDo('move', M.rem, null, M.to).then(went);
      callApi('moveActivities', [M.ids, M.to]).then(d => { calMv = null; calSel = M.to; calYM = M.to.slice(0, 7); init(d); })
        .catch(e => { calMv = { err: 'ย้ายไม่สำเร็จ: ' + e.message }; render(); });
    }

    // ===== 🛡️ เฝ้าไร่ (15 พ.ย. 69): คนงานนอนเฝ้าต่อเนื่อง · ไม่ใช่งานของแปลง (ไม่ขึ้นกำลังทำ ไม่บังถึงคิว) =====
    // นับ: คืน = จำนวนคืนที่ค้างแล้ว (วันนี้/วันเลิก − วันเริ่ม) · วัน = ออกเช้านับวันแรกด้วย ออกเย็นไม่นับวันแรก
    const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
    function guardStat(g, upto) {
      const s = beToISO(g.start) || todayISO(), e = g.status === 'done' ? (beToISO(g.end) || s) : (upto || todayISO());
      const n = Math.max(0, dayDiff(s, e)), am = g.start_part === 'เช้า';
      return { s, e, nights: n, days: n + (am ? 1 : 0), am, open: g.status !== 'done', future: s > todayISO() };
    }
    const guardPlots = g => String(g.plot_ids || '').split(',').map(x => x.trim()).filter(Boolean);
    const guardWhere = g => g.area || guardPlots(g).map(id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id).join(', ');
    function guardLine(g) { // ประโยคสรุปเดียว ใช้ทั้งการ์ดวันนี้และการ์ดแชต
      const st = guardStat(g), from = `เริ่ม ${thDate(st.s)} ${st.am ? 'เช้า' : 'เย็น'}`;
      if (!st.open) return `${from} · เลิก ${thDate(st.e)} · รวมค้าง ${st.nights} คืน (${st.days} วัน)`;
      if (st.future) return `${from} (ยังไม่ถึงวัน)`;
      if (!st.nights) return `${from} · ${st.am ? 'วันนี้วันแรก · ' : ''}คืนนี้ค้างคืนแรก`;
      return `${from} · ค้างแล้ว ${st.nights} คืน · คืนนี้คืนที่ ${st.nights + 1}`;
    }
    const guardOpen = () => (gData.guards || []).filter(g => g.status !== 'done');
    const guardOf = pid => guardOpen().find(g => guardPlots(g).includes(pid));
    function guardHtml(head) {
      const G = guardOpen(); if (!G.length) return '';
      return head('เฝ้าไร่', G.length) + `<div class="srow-box">${G.map(g => {
        const key = 'g:' + g.guard_id, open = todayOpen === key, ids = guardPlots(g), st = guardStat(g);
        const P = ids.map(id => (gData.plots || []).find(p => p.plot_id === id)).filter(Boolean);
        const cut = P.length && P.every(p => String(p.status_note || '').includes('✅ ตัดอ้อย'));
        return `<div class="srow ${open ? 'open' : ''}"><button type="button" class="srow-main" onclick="tglToday('${qa(key)}')">
          <span class="srow-l"><span class="srow-n">🛡️ ${esc(guardWhere(g))} · ${esc(g.workers || 'ไม่ระบุคน')}</span>
          <span class="srow-s">${esc(guardLine(g))}</span>
          <span class="srow-s"${cut ? ' style="color:#8A5A0B;font-weight:600"' : ''}>${cut ? 'แปลงตัดครบแล้ว — กดเลิกเฝ้าได้' : 'เฝ้าจนกว่าจะตัด หรือกดเลิกเฝ้า'}</span></span>
          <span class="pill pill-watch">เฝ้าอยู่</span></button>
          ${open ? `<div class="srow-act"><div class="srow-s" style="padding:0 2px 8px">${ids.length} แปลง: ${P.map(p => esc(p.plot_name)).join(', ')}${g.note ? ' · ' + esc(g.note) : ''}</div><div class="pq-btns">
            ${st.future ? '' : `<button type="button" class="bigbtn bigbtn-main" onclick="guardEnd('${qa(g.guard_id)}',this)">เลิกเฝ้าวันนี้</button>`}
            <button type="button" class="bigbtn bigbtn-out" style="color:#B3261E" onclick="guardDel('${qa(g.guard_id)}',this)">ลบ (ลงผิด)</button></div></div>` : ''}</div>`;
      }).join('')}</div>`;
    }
    function guardEnd(id, btn) {
      const g = (gData.guards || []).find(x => x.guard_id === id); if (!g) return;
      const st = guardStat(g);
      if (st.future) return alert('ยังไม่ถึงวันเริ่มเฝ้า — ถ้าลงผิดให้กดลบ');
      if (!confirm(`เลิกเฝ้า ${guardWhere(g)} วันนี้?\n${g.workers || ''}\nรวมค้าง ${st.nights} คืน (${st.days} วัน)`)) return;
      call('endGuard', [id, isoToBE(todayISO())], d => { gData.guards = d.guards; saveCache(gData); todayOpen = ''; render(); }, btn);
    }
    function guardDel(id, btn) {
      if (!confirm('ลบรายการเฝ้าไร่นี้? (ลงผิด · ไม่เก็บเป็นประวัติ)')) return;
      call('deleteGuard', [id], d => { gData.guards = d.guards; saveCache(gData); todayOpen = ''; render(); }, btn);
    }
    // เลิกเฝ้าจากแชต: หารายการที่ยังเฝ้าอยู่ ตรงพื้นที่หรือมีแปลงร่วมกัน
    function chGuards(it) {
      const ids = it.plots || [];
      return guardOpen().filter(g => (it.area && g.area === it.area) || guardPlots(g).some(id => ids.includes(id)));
    }
    // ===== ⛽ น้ำมันเครื่องพ่นยา (E3 15 พ.ย. 69) — สูตรเดียวกับ GAS fuelBal_ (gas/Code.gs) แก้ต้องแก้คู่กัน =====
    // ให้น้ำมัน = StockLogs ref ขึ้นต้น F note "⛽ให้น้ำมัน|ทีม" · เหลือ = ให้รวม − ถังที่ทีมฉีดตั้งแต่ให้ครั้งแรก × ลิตร/ถัง · ใช้ต่อวัน = เฉลี่ยถัง 3 วันที่ฉีดล่าสุด × ลิตร/ถัง (ไม่มี = 2)
    const FUEL_ITEM = 'น้ำมันเบนซิน', fuelL = () => num(S('SPRAY_FUEL_L_PER_TANK')) || 0.5, fuelCap = () => num(S('SPRAY_2T_CAP_PER_L')) || 1;
    const dShort = iso => { const [, m, d] = iso.split('-'); return `${+d} ${TH_MON[+m - 1]}`; };
    function fuelTeams() {
      const T = {};
      (gData.stockLogs || []).forEach(x => {
        const note = String(x.note || '');
        if (!String(x.ref_log_id || '').startsWith('F') || !note.startsWith('⛽ให้น้ำมัน|')) return;
        const team = note.split('|')[1].split(/\s*\+\s*/).map(v => v.trim()).filter(Boolean), k = team.slice().sort().join('|');
        (T[k] = T[k] || { team, gives: [] }).gives.push({ iso: beToISO(String(x.timestamp || '').split(' ')[0]), qty: -num(String(x.change_qty).replace(/,/g, '')), ref: x.ref_log_id });
      });
      return Object.values(T);
    }
    // 🚿 เครื่องสูบน้ำผสมยา (17 พ.ย. 69): เบนซินล้วน สูบใส่ถัง 200 ลิตร ใช้กับทุกทีม · ผู้ใช้เติมให้มีติดถังตลอด (ไม่รอหมด)
    // → วิธีเติมเต็มถัง: เติมจนเต็มทุกครั้ง = ที่เติมครั้งนั้น = ที่ใช้ไปตั้งแต่เติมครั้งก่อน · อัตรา = ผลรวมที่เติม (ไม่นับครั้งแรก) ÷ ถังที่ฉีดระหว่างครั้งแรกถึงครั้งล่าสุด
    const PUMP = 'เครื่องสูบผสมยา';
    function pumpBal(t, upto) {
      const gives = t.gives.filter(g => g.iso && g.iso <= upto).sort((a, b) => a.iso < b.iso ? -1 : 1); if (!gives.length) return null;
      const first = gives[0].iso, lastG = gives[gives.length - 1], given = gives.reduce((s, g) => s + g.qty, 0);
      const sp = (gData.activities || []).filter(a => a.activity_group === 'ฉีดยา').map(a => ({ a, iso: beToISO(String(a.timestamp || '').split(' ')[0]) })).filter(x => x.iso && x.iso >= first && x.iso <= upto);
      const tanks = tankOf(sp.map(x => x.a)), between = tankOf(sp.filter(x => x.iso < lastG.iso).map(x => x.a)), since = tankOf(sp.filter(x => x.iso >= lastG.iso).map(x => x.a));
      const rate = gives.length > 1 && between > 0 ? (given - gives[0].qty) / between : null;
      const byDay = {}; sp.forEach(x => { (byDay[x.iso] = byDay[x.iso] || []).push(x.a); });
      const days = Object.keys(byDay).filter(d => tankOf(byDay[d]) > 0).sort().reverse(), last3 = days.slice(0, 3);
      const tpd = last3.length ? last3.reduce((s, d) => s + tankOf(byDay[d]), 0) / last3.length : 0;
      const perDay = rate ? tpd * rate : null;
      return { team: t.team, pump: true, gives, given, tanks, since, rate, used: rate ? since * rate : null, left: null, perDay, enough: null, st: 'ok', lastSpray: days[0] || null, active: !!days[0] && dayDiff(days[0], upto) <= 2, lastGive: lastG };
    }
    function fuelBal(t, upto) {
      upto = upto || todayISO(); if (t.team.length === 1 && t.team[0] === PUMP) return pumpBal(t, upto); const L = fuelL();
      const gives = t.gives.filter(g => g.iso && g.iso <= upto).sort((a, b) => a.iso < b.iso ? -1 : 1); if (!gives.length) return null;
      const first = gives[0].iso, given = gives.reduce((s, g) => s + g.qty, 0);
      const mine = (gData.activities || []).filter(a => a.activity_group === 'ฉีดยา').map(a => ({ a, iso: beToISO(String(a.timestamp || '').split(' ')[0]) }))
        .filter(x => x.iso && x.iso <= upto && (w => w.length && w.every(n => t.team.includes(n)))(logWho(x.a)));
      const tanks = tankOf(mine.filter(x => x.iso >= first).map(x => x.a)), left = Math.max(0, Math.round((given - tanks * L) * 10) / 10);
      const byDay = {}; mine.forEach(x => { (byDay[x.iso] = byDay[x.iso] || []).push(x.a); });
      const days = Object.keys(byDay).filter(d => tankOf(byDay[d]) > 0).sort().reverse(), last3 = days.slice(0, 3);
      const perDay = last3.length ? last3.reduce((s, d) => s + tankOf(byDay[d]), 0) / last3.length * L : 2;
      const lastSpray = days[0] || null;
      return { team: t.team, gives, given, tanks, used: tanks * L, left, perDay, enough: Math.floor(left / perDay + 1e-9),
        st: left < perDay ? 'now' : left < 2 * perDay ? 'soon' : 'ok', lastSpray, active: !!lastSpray && dayDiff(lastSpray, upto) <= 2, lastGive: gives[gives.length - 1] };
    }
    function fuelLine(b) {
      const lg = b.lastGive;
      if (b.pump) return `เติมล่าสุด ${dShort(lg.iso)} ${r1(lg.qty)} ลิตร · หลังจากนั้นฉีดไป ${r1(b.since)} ถัง (ทุกทีม)` + (b.rate ? ` · กิน ≈ ${Math.round(b.rate * 100) / 100} ลิตร/ถัง (≈ ${r1(b.perDay)} ลิตร/วัน) · ตั้งแต่เติมล่าสุดใช้ไป ≈ ${r1(b.used)} ลิตร` : ' · ยังไม่รู้ว่ากินเท่าไร: เติมให้เต็มถังทุกครั้งแล้วจดจำนวนที่เติม แอปจะคิดให้ตั้งแต่ครั้งหน้า');
      return `ให้ล่าสุด ${dShort(lg.iso)} ${r1(lg.qty)} ลิตร${b.gives.length > 1 ? ` (รวม ${r1(b.given)} ลิตร)` : ''} · ฉีดไป ${r1(b.tanks)} ถัง ≈ ใช้ ${r1(b.used)} ลิตร · เหลือ ≈ ${r1(b.left)} ลิตร ${b.left <= 0 ? '(หมดแล้ว)' : `(พออีก ${b.enough} วัน)`}`;
    }
    // โชว์ทีมที่ยังฉีดอยู่ (3 วัน) หรือเพิ่งให้น้ำมันภายใน 7 วัน
    // ยาที่ทีมใช้ฉีดครั้งล่าสุดหมดสต็อกทุกตัว = หยุดฉีด ไม่เตือนน้ำมัน (เหมือน LINE fuelBrief_)
    function fuelChemOut(team) {
      const bOf = id => String(id || '').split('_')[0], last = (gData.activities || []).filter(a => a.activity_group === 'ฉีดยา' && logWho(a).some(n => team.includes(n)))
        .sort((p, q) => beToISO(String(q.timestamp).split(' ')[0]) < beToISO(String(p.timestamp).split(' ')[0]) ? -1 : 1)[0]; if (!last) return false;
      const its = [...new Set((gData.stockLogs || []).filter(r => bOf(r.ref_log_id) === bOf(last.log_id) && r.item_name !== FUEL_ITEM && num(r.change_qty) < 0).map(r => r.item_name))];
      return its.length > 0 && its.every(n => { const i = (gData.inventory || []).find(x => x.name === n); return i ? num(String(i.stock).replace(/,/g, '')) <= 0 : false; });
    }
    const fuelShown = () => fuelTeams().map(t => fuelBal(t)).filter(b => b && (b.active || dayDiff(b.lastGive.iso, todayISO()) <= 7)).map(b => b.pump || !b.active || !fuelChemOut(b.team) ? b : Object.assign({}, b, { st: 'ok', chemOut: true }));
    // ทีมที่ฉีดอยู่ 2 วันล่าสุด แต่ยังไม่เคยจดให้น้ำมัน (คิดไม่ได้ → เตือนให้จด)
    function fuelNoRec() {
      const T = fuelTeams(), t0 = todayISO(), N = {};
      (gData.activities || []).forEach(a => { if (a.activity_group !== 'ฉีดยา') return; const iso = beToISO(String(a.timestamp || '').split(' ')[0]); if (!iso || iso > t0 || dayDiff(iso, t0) > 2) return;
        const w = logWho(a); if (!w.length || T.some(t => w.every(n => t.team.includes(n)))) return; const k = w.slice().sort().join('|'); if (!N[k] || iso > N[k].last) N[k] = { who: w.join(' + '), last: iso }; });
      return Object.values(N);
    }
    function fuelHtml(head) {
      const B = fuelShown(), NR = fuelNoRec(); if (!B.length && !NR.length) return '';
      const nr = NR.map(x => `<div class="srow" style="background:#FFF4E0"><div class="srow-main" style="cursor:default"><span class="srow-l"><span class="srow-n">⛽ เบนซิน + 2T · ${esc(x.who)}</span><span class="srow-s">ฉีดอยู่ (ล่าสุด ${esc(dShort(x.last))}) แต่ยังไม่ได้จดการให้น้ำมัน</span><span class="srow-s" style="color:#8A5A0B;font-weight:600">ให้แล้วพิมพ์ในแชต "ให้น้ำมัน ${esc(x.who)} … ลิตร" แอปจะคิดให้ว่าเหลือเท่าไร</span></span></div></div>`).join('');
      return head('น้ำมัน', 'ค่าประมาณ') + `<div class="srow-box">${nr}${B.map(b => {
        const key = 'f:' + b.team.join('|'), open = todayOpen === key, warn = b.pump && b.st === 'now' ? 'เครื่องสูบน้ำมันน่าจะใกล้หมด เติมก่อนผสมยารอบถัดไป' : b.pump && b.st === 'soon' ? 'เครื่องสูบ: พรุ่งนี้ต้องเติม' : b.st === 'now' ? 'ต้องให้น้ำมันก่อนฉีดรอบถัดไป' : b.st === 'soon' ? 'พอฉีดวันนี้ ถ้าพรุ่งนี้ฉีดต่อต้องเติม' : '';
        return `<div class="srow ${open ? 'open' : ''}"${warn ? ' style="background:#FFF4E0"' : ''}><button type="button" class="srow-main" onclick="tglToday('${qa(key)}')">
          <span class="srow-l"><span class="srow-n">⛽ ${b.pump ? 'เบนซิน · เครื่องสูบน้ำ' : 'เบนซิน + 2T · ' + esc(b.team.join(' + '))}</span><span class="srow-s">${esc(fuelShort(b))}</span>
          ${warn ? `<span class="srow-s" style="color:#8A5A0B;font-weight:600">${warn}</span>` : ''}</span></button>
          ${open ? `<div class="srow-act"><div class="srow-s" style="padding:0 2px 6px">${esc(fuelLine(b))}</div><div class="srow-s" style="padding:0 2px 8px">${b.pump ? `เบนซินล้วน สูบน้ำใส่ถัง 200 ลิตรผสมยา · คิดแบบเติมเต็มถัง: เติมจนเต็มทุกครั้ง แล้วพิมพ์ "เติมน้ำมันเครื่องสูบ … ลิตร" (จำนวนที่เติม = ที่ใช้ไป)${b.rate ? ` · ใช้ต่อวัน ≈ ${r1(b.perDay)} ลิตร` : ''}</div>` : ''}${b.pump ? '<div style="display:none">' : ''}เบนซิน ${r1(fuelL())} ลิตร/ถัง · ใช้ต่อวัน ≈ ${r1(b.perDay)} ลิตร (เฉลี่ยวันที่ฉีดล่าสุด) · ให้เพิ่ม: พิมพ์ในแชต "ให้น้ำมัน${esc(b.team[0])} 4 ลิตร"</div><div class="pq-btns">
            <button type="button" class="bigbtn bigbtn-out" style="color:#B3261E" onclick="fuelUndo('${qa(b.lastGive.ref)}','${qa(dShort(b.lastGive.iso) + ' ' + r1(b.lastGive.qty) + ' ลิตร')}')">ลบการให้ล่าสุด (ลงผิด)</button></div></div>` : ''}</div>`;
      }).join('')}</div>`;
    }
    // การ์ดน้ำมัน = สถานะอย่างเดียว (เหลือเท่าไร) · ประวัติการให้อยู่ในปฏิทินวันนั้น (17 พ.ย. 69 ผู้ใช้: "ช่องน้ำมันกับน้ำมันวันนี้ซ้ำกันไหม")
    function fuelShort(b) {
      if (b.pump) return b.rate ? `ตั้งแต่เติมล่าสุดใช้ไป ≈ ${r1(b.used)} ลิตร · กิน ≈ ${Math.round(b.rate * 100) / 100} ลิตร/ถัง` : `ยังไม่รู้ว่ากินเท่าไร · เติมเต็มถังทุกครั้งแล้วจดจำนวนที่เติม`;
      return `เหลือ ≈ ${r1(b.left)} ลิตร${b.enough !== null && b.enough !== undefined ? ` · พออีก ${b.enough} วัน` : ''} · เติมล่าสุด ${dShort(b.lastGive.iso)}`;
    }
    function fuelUndo(ref, lb) {
      if (!confirm(`ลบการให้น้ำมัน ${lb}? (คืนสต็อกเบนซิน)`)) return;
      call('chatApply', [[{ fn: 'unfuel', ref }], 'u' + ref], d => { init(d); todayOpen = ''; remOpen = ''; render(); });
    }
    // ทีมที่จะได้น้ำมัน: บอกคนเดียว และคนนี้เคยฉีดกับคนอื่น = ทีมที่ฉีดด้วยกันล่าสุด
    function fuelForTeam(team) { const k = team.slice().sort().join('|'), t = fuelTeams().find(x => x.team.slice().sort().join('|') === k); return t ? fuelBal(t) : null; }
    function fuelTeamOf(names) {
      if (names.length !== 1) return { team: names, auto: false };
      const last = (gData.activities || []).filter(a => a.activity_group === 'ฉีดยา' && logWho(a).includes(names[0]))
        .sort((a, b) => (beToISO(String(b.timestamp).split(' ')[0]) || '').localeCompare(beToISO(String(a.timestamp).split(' ')[0]) || ''))[0];
      const t = last ? logWho(last) : names; return { team: t, auto: t.length > 1 };
    }
    function todayHtml(rows, logsBy) {
      if (HOME_V === '5') return td5Html(rows, logsBy); // หน้าวันนี้ v5 (24 พ.ย. 69)
      const byId = {}; rows.forEach(r => { byId[r.p.plot_id] = r; });
      const ws = (gData.watches || []).filter(w => byId[w.plot_id]);
      const doing = rows.filter(r => r.st.isOngoing), urg = rows.filter(r => !r.st.isOngoing && r.st.isUrg);
      const pn = p => qa(p.plot_name);
      const row = (key, cls, p, sub, pill, btns) => {
        const open = todayOpen === key;
        return `<div class="srow ${cls} ${open ? 'open' : ''}">
          <button type="button" class="srow-main" onclick="tglToday('${qa(key)}')">
            <span class="srow-l"><span class="srow-n">${esc(p.plot_name)}</span><span class="srow-s">${sub}</span></span>${pill}
          </button>
          ${open ? `<div class="srow-act"><div class="pq-btns">${btns}</div></div>` : ''}</div>`;
      };
      const head = (t, n, extra) => `<div class="srow-h td-sec-hd"><span class="td-sec-title">${t}${n ? ` <span class="td-sec-cnt">${n}</span>` : ''}</span>${extra || ''}</div>`; // แบบ A: หัวหมวดดำ ตัวเลขเทา
      const none = t => `<div class="srow-s" style="padding:2px 4px 4px;">${t}</div>`;

      let h = wxStripHtml() + sugarStripHtml() + wxRainAskHtml();
      try { h += flAskHtml(); } catch (e) {}
      const rd = regDue();
      if (rd.length) h += `<button type="button" class="srow-main" style="background:#FFF4E0;border-radius:12px;margin-bottom:8px;width:100%" onclick="fleetPane='reg';switchTab('fleet');renderFleet();uiSave()"><span class="srow-l"><span class="srow-n">🪪 ใกล้หมดทะเบียน ${rd.length} คัน</span><span class="srow-s">${[...new Set(rd.map(i => regInfo(i.exp).txt))].length === 1 ? (rd.length > 3 ? rd.slice(0, 2).map(i => esc(i.label)).join(', ') + ' และอีก ' + (rd.length - 2) + ' คัน' : rd.map(i => esc(i.label)).join(', ')) + ' ' + regInfo(rd[0].exp).txt : rd.slice(0, 3).map(i => esc(i.label) + ' ' + regInfo(i.exp).txt).join(' · ')}</span></span></button>`;
      const top = h; h = '';
      h += head('ฝากดู', ws.length, `<button type="button" class="wbtn" onclick="openWatch('')">+ ฝากดู</button>`);
      const wsRows = ws.map(w => {
        const p = byId[w.plot_id].p, ago = calcDays(w.created);
        const sub = `${w.note ? esc(w.note) + ' · ' : ''}ฝากไว้${ago ? ' ' + ago + ' วันก่อน' : 'วันนี้'}`;
        const act = w.reason !== 'ไปดูอาการ'
          ? `<button type="button" class="bigbtn bigbtn-main" onclick="actFromWatch('${p.plot_id}','${qa(w.reason)}')">+ บันทึก${esc(w.reason === 'น้ำขัง สูบออก' ? 'สูบน้ำ' : w.reason)}</button>`
          : `<button type="button" class="bigbtn bigbtn-main" onclick="openAct('${p.plot_id}','${pn(p)}','new')">+ บันทึกงาน</button>`;
        return row('w:' + w.watch_id, 'prow-watchrow', p, sub, `<span class="pill pill-watch">${esc(w.reason)}</span>`,
          act + `<button type="button" class="bigbtn bigbtn-out" onclick="doneWatch('${qa(w.watch_id)}',this)">ดูแล้ว</button><button type="button" class="bigbtn bigbtn-out" onclick="openDossier('${p.plot_id}')">ดูแปลง</button><button type="button" class="bigbtn bigbtn-out" style="color:#8A1C1C;border-color:#E9B8B8" onclick="cancelWatchUi('${qa(w.watch_id)}')">ยกเลิก</button>`);
      });
      h += ws.length ? `<div class="srow-box">${wsRows.join('')}</div>` : none('ยังไม่มี · กด "+ ฝากดู" เมื่อเห็นแปลงที่ต้องกลับไปดู เช่น อ้อยไม่สวย น้ำท่วมขัง');

      h += head('กำลังทำ', doing.length);
      const doRows = doing.map(({ p }) => {
        const og = (logsBy[p.plot_id] || []).find(a => (a.remark || '').includes('[⏳กำลังทำ]'));
        const what = og ? `${og.activity_group}${og.activity_detail && og.activity_detail !== '-' ? ' · ' + og.activity_detail : ''}` : plain(String(p.status_note || '').replace('[กำลังทำ]', ''));
        const since = og ? calcDays(og.timestamp) : null;
        const when = og ? (beToISO(og.timestamp) > todayISO() ? `ลงวันที่ล่วงหน้า ${og.timestamp}` : (since ? `${since} วันแล้ว` : 'เริ่มวันนี้')) : '';
        return row('d:' + p.plot_id, 'prow-doing', p, `${esc(what)}${when ? ' · ' + esc(when) : ''}`, '',
          `<button type="button" class="bigbtn bigbtn-main" onclick="openAct('${p.plot_id}','${pn(p)}','finish')">${ICON_CHECK}งานเสร็จ</button><button type="button" class="bigbtn bigbtn-out" onclick="openAct('${p.plot_id}','${pn(p)}','new')">+ บันทึก</button><button type="button" class="bigbtn bigbtn-out" onclick="openDossier('${p.plot_id}')">ดูแปลง</button>`);
      });
      h += doing.length ? `<div class="srow-box">${doRows.join('')}</div>` : none('ไม่มีงานค้าง');

      h += head('ถึงคิว', urg.length);
      const urRows = urg.map(({ p, st }) => {
        const wc = waterChip(p, st, calcDays(p.plant_date), calcDays(p.last_water_date));
        const fl = (st.flow || []).length ? ' · 📋 ' + st.flow.map(s => s.n).join(', ') : '';
        return row('u:' + p.plot_id, 'srow-bad', p, esc(wc && wc.c === 'red' ? wc.t + fl : plain(st.next)) + wxHint(p, st), '<span class="pill pill-urgent">ถึงคิว</span>',
          `<button type="button" class="bigbtn bigbtn-main" onclick="openAct('${p.plot_id}','${pn(p)}','new')">+ บันทึกงาน</button><button type="button" class="bigbtn bigbtn-out" onclick="openDossier('${p.plot_id}')">ดูแปลง</button>`);
      });
      h += urg.length ? `<div class="srow-box">${urRows.join('')}</div>` : none('ไม่มีแปลงถึงคิว (พ.ย.–ธ.ค. ช่วงใกล้ตัด งดเตือนน้ำ)');
      const old = h; h = '';
      const rk = (gData.rockPoints || []).filter(r => r.status !== 'ลงเสร็จ');
      if (rk.length) {
        const wait = rk.filter(r => r.status !== 'กำลังลง').length, doing = rk.length - wait;
        h += head('งานหินคลุก', rk.length) + `<div class="srow-box"><div class="srow"><button type="button" class="srow-main" onclick="goRock()">
          <span class="srow-l"><span class="srow-n">${[...new Set(rk.map(r => r.member))].length} สมาชิก · ${rk.length} จุด ยังไม่เสร็จ</span>
          <span class="srow-s">${[wait ? 'รอลง ' + wait : '', doing ? 'กำลังลง ' + doing : ''].filter(Boolean).join(' · ')}</span></span>
          <span class="pill pill-urgent">ดูงาน</span></button></div></div>`;
      }
      if (!HOME_V) return top + recentHtml(head) + fuelHtml(head) + guardHtml(head) + nearCutHtml(head) + old + h;
      // F (16 พ.ย. 69 ร่าง): ต้องทำวันนี้ = ถึงคิว + กำลังทำ + ฝากดู การ์ดเดียว → งาน 7 วัน → เฝ้าไร่ → ⛽ → รอตัด (ย่อบรรทัดเดียว)
      const remRows = (gData.reminders || []).filter(r => { const d = beToISO(r.date); return d && d <= todayISO() && dayDiff(d, todayISO()) <= 30; }).map(r => `<div class="srow rem-today">${remRowHtml(r, todayISO(), true)}</div>`);
      urRows.unshift(...remRows);
      const nT = urRows.length + doRows.length + wsRows.length;
      const todo = head('ต้องทำวันนี้', nT || '', `<button type="button" class="wbtn" onclick="openWatch('')">+ ฝากดู</button>`)
        + (nT ? `<div class="srow-box">${urRows.join('') + doRows.join('') + wsRows.join('')}</div>` : none('วันนี้ไม่มีแปลงถึงคิว ไม่มีงานค้าง ไม่มีฝากดู'));
      const dq = dqItems(), dqH = dqHtml(head, dq); // ตรวจข้อมูล: มีจุดต้องเช็ก = ขึ้นต่อจากต้องทำวันนี้ · ปกติ = ท้ายหน้า
      return top + todo + (dq.length ? dqH : '') + calHtml(head) + guardHtml(head) + fuelHtml(head) + nearCutMini(head) + fertPlanSection(head) + h + (dq.length ? '' : dqH);
    }
    let HOME_V = '5'; // '5' = v5 Gemini (24 พ.ย. 69 ผู้ใช้ชอบ) · 'A' = แบบ A (16 พ.ย.) · '' = แบบเดิม
    function nearCutMini(head) {
      const L = nearCutList(); if (!L.length) return '';
      if (cutAll) return nearCutHtml(head);
      const nr = L.filter(r => r.ripe).length, o = L.slice().sort((a, b) => b.age - a.age)[0];
      return head('รอตัดฤดูนี้', '') + `<div class="srow-box"><div class="srow"><button type="button" class="srow-main" onclick="cutAll=true;render()">
        <span class="srow-l"><span class="srow-n">${L.length} แปลง${nr ? ` · <b style="color:#8A5A0B">ครบตัด ${nr}</b>` : ' · ยังไม่มีแปลงครบตัด'}</span>
        <span class="srow-s">แก่สุด ${esc(o.p.plot_name)} ${esc(ageTxt(o.age))}</span></span><span style="color:#6B736E">›</span></button></div></div>`;
    }

    // ===== 📋 แผนปุ๋ย-ยา ฤดูหน้า (raioy_plan_v1) =====
    const FP_KEY = 'raioy_plan_v1', fpR2 = n => Math.round(n * 100) / 100;
    let fertPlanOpen = false, fpMixAddOpen = false;
    function fpLoad() {
      let o = {}; try { o = JSON.parse(lsGet(FP_KEY) || '{}') || {}; } catch (e) { o = {}; }
      return { plotGroups: o.plotGroups || {}, rates: o.rates || {}, topDress: o.topDress === 'top46' ? 'top46' : 'top21',
        customMixes: Array.isArray(o.customMixes) ? o.customMixes : [], fertStock: o.fertStock || {}, chemStock: o.chemStock || {},
        includeRatoonChem: !!o.includeRatoonChem, fertPrice: o.fertPrice || {}, chemPrice: o.chemPrice || {},
        canePrice: o.canePrice || '', expYield: o.expYield || '' };
    }
    const fpSave = st => lsSet(FP_KEY, JSON.stringify(st));
    function fpReset() { try { localStorage.removeItem(FP_KEY); } catch (e) {} fpMixAddOpen = false; fpRefresh(true); }
    function fpPlotGroups(st) {
      const plots = gData.plots || [], newPlots = [], ratPlots = [];
      plots.forEach(p => {
        const def = (p.cane_type === 'อ้อยใหม่' && !!beToISO(p.plant_date)) ? 'ratoon' : 'new';
        const g = st.plotGroups[p.plot_id] === 'ratoon' || st.plotGroups[p.plot_id] === 'new' ? st.plotGroups[p.plot_id] : def;
        (g === 'new' ? newPlots : ratPlots).push({ p, g, def, rai: num(p.area_rai) });
      });
      const newRai = r1(newPlots.reduce((s, x) => s + x.rai, 0));
      const ratRai = r1(ratPlots.reduce((s, x) => s + x.rai, 0));
      const firstPlots = newPlots.slice().sort((a, b) => {
        const ua = !beToISO(a.p.plant_date) ? 0 : 1, ub = !beToISO(b.p.plant_date) ? 0 : 1;
        if (ua !== ub) return ua - ub;
        return (beToISO(a.p.plant_date) || '9999').localeCompare(beToISO(b.p.plant_date) || '9999');
      });
      return { newPlots, ratPlots, newRai, ratRai, firstPlots };
    }
    function fpActualRates() {
      const pRai = {}; (gData.plots || []).forEach(p => { pRai[p.plot_id] = num(p.area_rai); });
      const acc = { '16-8-8': { b: 0, r: 0 }, '21-0-0': { b: 0, r: 0 }, '46-0-0': { b: 0, r: 0 }, ratoon: { b: 0, r: 0 } };
      (gData.activities || []).forEach(a => {
        const det = String(a.activity_detail || ''), isF = a.activity_group === 'ใส่ปุ๋ย' || (a.activity_group === 'รถไถเตรียมดิน/บำรุง' && /ฝังปุ๋ย/.test(det));
        if (!isF) return;
        const rm = String(a.remark || '').match(/(\d+(?:\.\d+)?)\s*(?:กระสอบ|ลูก)/), qm = String(a.quantity || '').match(/(\d+(?:\.\d+)?)\s*(?:กระสอบ|ลูก)/);
        const dm = [...det.matchAll(/x(\d+(?:\.\d+)?)/g)];
        const bags = rm ? num(rm[1]) : qm ? num(qm[1]) : dm.reduce((s, m) => s + num(m[1]), 0);
        const rai = pRai[a.plot_id] || 0;
        if (!(bags > 0 && rai > 0)) return;
        const key = (/16-8-8/.test(det) && /21-0-0/.test(det)) || /อ้อยตอ/.test(det) ? 'ratoon'
          : /46-0-0/.test(det) ? '46-0-0' : /21-0-0/.test(det) ? '21-0-0' : (/16-8-8/.test(det) || /รองพื้น|ฝังปุ๋ย/.test(det)) ? '16-8-8' : '';
        if (key && acc[key]) { acc[key].b += bags; acc[key].r += rai; }
      });
      const out = {};
      Object.keys(acc).forEach(k => { out[k] = acc[k].r > 0 ? { rate: r1(acc[k].b * 50 / acc[k].r), fromData: true } : { rate: 50, fromData: false }; });
      return out;
    }
    const fpRate = (st, act, key) => (st.rates[key] !== undefined && st.rates[key] !== '' && num(st.rates[key]) > 0) ? num(st.rates[key]) : (act[key] ? act[key].rate : 50);
    function fpChemItems(st, newRai, ratRai) {
      const perRai = (chemLib && num(chemLib.perRai)) || 0.75, newT = newRai * perRai, ratT = st.includeRatoonChem ? ratRai * perRai : 0;
      const byId = {}; if (chemLib && Array.isArray(chemLib.items)) chemLib.items.forEach(c => { byId[c.id] = c; });
      const fNew = chemLib && chemLib.formulas ? chemLib.formulas.find(f => f.id === 'new1') : null;
      const fRat = chemLib && chemLib.formulas ? chemLib.formulas.find(f => f.id === 'ratoon') : null;
      const ids = [...new Set([...(fNew ? fNew.items : []), ...(st.includeRatoonChem && fRat ? fRat.items : [])])];
      const list = ids.length ? ids.map(id => { const c = byId[id] || { id, name: id, match: [id] }, it = chemInv(c);
        return { key: id, name: c.name, it, inNew: !!(fNew && fNew.items.includes(id)), inRat: !!(fRat && fRat.items.includes(id)) }; })
        : (gData.inventory || []).filter(i => i.category === 'Chemical').map(it => ({ key: it.item_id || it.name, name: it.note || it.name, it, inNew: true, inRat: false }));
      return { perRai, newT: r1(newT), ratT: r1(ratT), items: list.map(x => {
        const it = x.it, unit = it ? it.unit : 'ml', pt = it ? num(it.per_tank) : 0;
        const dispScale = (unit === 'ml' || unit === 'g') ? 1000 : 1, dispUnit = unit === 'ml' ? 'ลิตร' : unit === 'g' ? 'กก.' : unit;
        const tanks = (x.inNew ? newT : 0) + (x.inRat ? ratT : 0);
        const need = pt > 0 ? r1((tanks * pt) / dispScale) : 0;
        const defStock = it ? r1(num(it.stock) / dispScale) : 0;
        const hasOv = st.chemStock[x.key] !== undefined && st.chemStock[x.key] !== '';
        const stock = hasOv ? num(st.chemStock[x.key]) : defStock;
        const buy = pt > 0 ? r1(Math.max(0, need - stock)) : 0;
        return { ...x, pt, unit, dispScale, dispUnit, need, stock, defStock, buy };
      }) };
    }
    function fpFertInvStock(fertName) {
      const it = (gData.inventory || []).find(i => i.category === 'Fertilizer' && String(i.name || '').includes(fertName));
      return it ? num(it.stock) : 0;
    }
    function fpCompute(st) {
      const grp = fpPlotGroups(st), act = fpActualRates();
      const baseRate = fpRate(st, act, '16-8-8'), top21Rate = fpRate(st, act, '21-0-0'), top46Rate = fpRate(st, act, '46-0-0'), ratRate = fpRate(st, act, 'ratoon');
      const mixes = [
        { id: 'base', name: 'รองพื้น 16-8-8', group: 'new', parts: [{ fert: '16-8-8', ratio: 1 }], rateKg: baseRate, active: true, builtIn: true },
        { id: 'top21', name: 'แต่งหน้า 21-0-0', group: 'new', parts: [{ fert: '21-0-0', ratio: 1 }], rateKg: top21Rate, active: st.topDress === 'top21', builtIn: true },
        { id: 'top46', name: 'แต่งหน้า 46-0-0', group: 'new', parts: [{ fert: '46-0-0', ratio: 1 }], rateKg: top46Rate, active: st.topDress === 'top46', builtIn: true },
        { id: 'ratoon', name: 'อ้อยตอ 21-0-0:16-8-8 (3:1)', group: 'ratoon', parts: [{ fert: '21-0-0', ratio: 3 }, { fert: '16-8-8', ratio: 1 }], rateKg: ratRate, active: true, builtIn: true },
        ...st.customMixes.map(m => ({ ...m, rateKg: num(m.rateKg) || 50, active: m.active !== false }))
      ];
      const needKg = {};
      mixes.filter(m => m.active).forEach(m => {
        const rai = m.group === 'new' ? grp.newRai : grp.ratRai, sr = m.parts.reduce((s, p) => s + (num(p.ratio) || 1), 0) || 1;
        m.parts.forEach(p => { needKg[p.fert] = (needKg[p.fert] || 0) + rai * m.rateKg * ((num(p.ratio) || 1) / sr); });
      });
      ['16-8-8', '21-0-0', '46-0-0'].forEach(f => { if (needKg[f] === undefined) needKg[f] = 0; });
      const fertRows = Object.keys(needKg).map(f => {
        const needBags = r1(needKg[f] / 50), defStock = r1(fpFertInvStock(f));
        const hasOv = st.fertStock[f] !== undefined && st.fertStock[f] !== '';
        const stock = hasOv ? num(st.fertStock[f]) : defStock;
        const buy = r1(Math.max(0, needBags - stock));
        return { fert: f, needBags, stock, defStock, buy };
      });
      const chems = fpChemItems(st, grp.newRai, grp.ratRai);
      const revPerRai = (num(st.canePrice) > 0 && num(st.expYield) > 0) ? Math.round(num(st.canePrice) * num(st.expYield)) : null;
      const chemCostPerRai = g => {
        const relevant = chems.items.filter(c => (g === 'new' ? c.inNew : (st.includeRatoonChem && c.inRat)) && c.pt > 0);
        if (!relevant.length) return 0;
        let tot = 0;
        for (const c of relevant) { const pr = num(st.chemPrice[c.key]); if (!(pr > 0)) return null; tot += ((chems.perRai * c.pt) / c.dispScale) * pr; }
        return tot;
      };
      const mixFertCost = m => {
        const sr = m.parts.reduce((s, p) => s + (num(p.ratio) || 1), 0) || 1; let tot = 0;
        for (const p of m.parts) { const pr = num(st.fertPrice[p.fert]); if (!(pr > 0)) return null; tot += (m.rateKg * ((num(p.ratio) || 1) / sr) / 50) * pr; }
        return tot;
      };
      const compRows = [
        { label: 'ปลูกใหม่ (รองพื้น + แต่งหน้า 21-0-0)', fertMixes: [mixes[0], mixes[1]], group: 'new' },
        { label: 'ปลูกใหม่ (รองพื้น + แต่งหน้า 46-0-0)', fertMixes: [mixes[0], mixes[2]], group: 'new' },
        { label: 'อ้อยตอ (21-0-0:16-8-8 · 3:1)', fertMixes: [mixes[3]], group: 'ratoon' },
        ...st.customMixes.map(m => ({ label: m.name + (m.group === 'new' ? ' (ปลูกใหม่)' : ' (อ้อยตอ)'), fertMixes: [{ ...m, rateKg: num(m.rateKg) || 50 }], group: m.group }))
      ].map(r => {
        let fc = 0, miss = false;
        r.fertMixes.forEach(m => { const c = mixFertCost(m); if (c === null) miss = true; else fc += c; });
        const cc = chemCostPerRai(r.group);
        const cost = (!miss && cc !== null) ? Math.round(fc + cc) : null;
        const pct = (cost !== null && revPerRai !== null && revPerRai > 0) ? r1((cost / revPerRai) * 100) : null;
        return { label: r.label, cost, rev: revPerRai, pct };
      });
      const newNeedBags = r1(mixes.filter(m => m.active && m.group === 'new').reduce((s, m) => s + grp.newRai * m.rateKg / 50, 0));
      const ratNeedBags = r1(mixes.filter(m => m.active && m.group === 'ratoon').reduce((s, m) => s + grp.ratRai * m.rateKg / 50, 0));
      return { grp, act, mixes, fertRows, chems, compRows, newNeedBags, ratNeedBags, baseRate, top21Rate, top46Rate, ratRate };
    }
    function fpSum5Html(d) {
      const cTxt = d.chems.items.filter(c => c.pt > 0).map(c => `${c.name} ${c.buy} ${c.dispUnit}`).join(', ') || 'รอตั้งอัตราต่อถังในสต็อก';
      const first = d.grp.firstPlots.slice(0, 2).map(x => `${esc(x.p.plot_name)}${!beToISO(x.p.plant_date) ? ' (ยังไม่ปลูก)' : ''}`).join(', ') || '—';
      const fBuyNew = d.fertRows.filter(f => f.needBags > 0).map(f => `${f.fert} ซื้อ ${f.buy} กส.`).join(' · ') || '—';
      const chemTankTxt = d.chems.ratT > 0 ? `${r1(d.chems.newT + d.chems.ratT)} ถัง · ใหม่ ${d.chems.newT} + ตอ ${d.chems.ratT}` : `${d.chems.newT} ถัง`;
      return `<div>1) <b>กลุ่มแปลง:</b> ปลูกใหม่ <b>${d.grp.newRai} ไร่</b> (${d.grp.newPlots.length} แปลง) · อ้อยตอ <b>${d.grp.ratRai} ไร่</b> (${d.grp.ratPlots.length} แปลง)</div>`
        + `<div>2) <b>ยาคุม (${chemTankTxt}):</b> ต้องซื้อ ${esc(cTxt)}</div>`
        + `<div>3) <b>ปุ๋ยปลูกใหม่ (${d.grp.newRai} ไร่):</b> ใช้รวม ~<b>${d.newNeedBags} กระสอบ</b></div>`
        + `<div>4) <b>ปุ๋ยอ้อยตอ (${d.grp.ratRai} ไร่):</b> ใช้รวม ~<b>${d.ratNeedBags} กระสอบ</b> (${esc(fBuyNew)})</div>`
        + `<div>5) <b>แปลงที่เริ่มก่อน:</b> ${first}</div>`;
    }
    function fpCalcHtml(d) {
      const fRows = d.fertRows.filter(f => f.needBags > 0 || f.stock > 0).map(f =>
        `<tr><td>${esc(f.fert)}</td><td>${f.needBags}</td><td>${f.stock}</td><td><b>${f.buy}</b> กส.</td></tr>`).join('');
      const cRows = d.chems.items.map(c =>
        `<tr><td>${esc(c.name)}</td><td>${c.pt > 0 ? c.need : '—'}</td><td>${c.stock}</td><td><b>${c.pt > 0 ? c.buy : '—'}</b> ${esc(c.dispUnit)}</td></tr>`).join('');
      const tRows = d.compRows.map(r =>
        `<tr><td>${esc(r.label)}</td><td>${r.cost !== null ? baht(r.cost) : '—'}</td><td>${r.rev !== null ? baht(r.rev) : '—'}</td><td><b>${r.pct !== null ? r.pct + '%' : '—'}</b></td></tr>`).join('');
      return `<div class="fp-sec"><div class="fp-h"><span>🛒 ยอดต้องซื้อ (ต้องใช้ − คงเหลือจริง)</span></div>
        <table class="fp-tbl"><thead><tr><th>ปุ๋ย/ยา</th><th>ต้องใช้</th><th>คงเหลือ</th><th>ต้องซื้อ</th></tr></thead><tbody>${fRows}${cRows}</tbody></table></div>
        <div class="fp-sec"><div class="fp-h"><span>💰 เทียบทุนต่อรายได้/ไร่</span></div>
        <table class="fp-tbl"><thead><tr><th>แบบผสม</th><th>ทุน/ไร่</th><th>รายได้/ไร่</th><th>% ทุน</th></tr></thead><tbody>${tRows}</tbody></table></div>`;
    }
    function fpBodyHtml(st, d) {
      const rIn = (k, lbl, val, actObj) => {
        const src = actObj && actObj.fromData ? `เฉลี่ยจริง ${actObj.rate}` : 'ตั้งต้น 50';
        return `<div class="fp-row"><div><b>${esc(lbl)}</b><div class="fp-sub">${src} กก./ไร่ · <span id="fp_bag_${k}">${fpR2(val / 50)}</span> กระสอบ/ไร่</div></div>
          <input type="number" inputmode="decimal" class="fp-in-num" value="${st.rates[k] !== undefined ? esc(st.rates[k]) : ''}" placeholder="${actObj ? actObj.rate : 50}" oninput="fpIn('rates','${k}',this.value)"></div>`;
      };
      const chips = [...d.grp.newPlots, ...d.grp.ratPlots].map(x =>
        `<button type="button" class="fp-chip ${x.g === 'new' ? 'is-new' : 'is-rat'}" onclick="fpTglPlot('${qa(x.p.plot_id)}')">${esc(x.p.plot_name)} (${x.rai} ไร่ · ${x.g === 'new' ? 'ปลูกใหม่' : 'อ้อยตอ'})</button>`).join('');
      const fStockIn = d.fertRows.map(f => `<div class="fp-row"><span>${esc(f.fert)} (กส.) <small class="fp-sub">แอปมี ${f.defStock}</small></span>
        <input type="number" inputmode="decimal" class="fp-in-num" value="${st.fertStock[f.fert] !== undefined ? esc(st.fertStock[f.fert]) : ''}" placeholder="${f.defStock}" oninput="fpIn('fertStock','${qa(f.fert)}',this.value)"></div>`).join('');
      const cStockIn = d.chems.items.map(c => `<div class="fp-row"><span>${esc(c.name)} (${esc(c.dispUnit)}) <small class="fp-sub">แอปมี ${c.defStock}</small></span>
        <input type="number" inputmode="decimal" class="fp-in-num" value="${st.chemStock[c.key] !== undefined ? esc(st.chemStock[c.key]) : ''}" placeholder="${c.defStock}" oninput="fpIn('chemStock','${qa(c.key)}',this.value)"></div>`).join('');
      const fPriceIn = d.fertRows.map(f => `<div class="fp-row"><span>ราคา ${esc(f.fert)} (บาท/กระสอบ)</span>
        <input type="number" inputmode="decimal" class="fp-in-num" value="${esc(st.fertPrice[f.fert] || '')}" placeholder="—" oninput="fpIn('fertPrice','${qa(f.fert)}',this.value)"></div>`).join('');
      const cPriceIn = d.chems.items.filter(c => c.pt > 0).map(c => `<div class="fp-row"><span>ราคา ${esc(c.name)} (บาท/${esc(c.dispUnit)})</span>
        <input type="number" inputmode="decimal" class="fp-in-num" value="${esc(st.chemPrice[c.key] || '')}" placeholder="—" oninput="fpIn('chemPrice','${qa(c.key)}',this.value)"></div>`).join('');
      const cMixList = st.customMixes.map((m, i) => `<div class="fp-row"><span>${esc(m.name)} (${m.group === 'new' ? 'ปลูกใหม่' : 'อ้อยตอ'} · ${m.parts.map(p => `${p.fert}:${p.ratio}`).join(', ')} · ${m.rateKg} กก./ไร่)</span>
        <button type="button" class="fp-btn is-del" onclick="fpDelMix(${i})">ลบ</button></div>`).join('');
      return `<div class="fp-sum5" id="fp-sum5">${fpSum5Html(d)}</div>
        <div class="fp-sec"><div class="fp-h"><span>1. แบ่งแปลง (แตะเพื่อย้ายกลุ่ม)</span><button type="button" class="fp-btn" onclick="fpReset()">คืนค่าตั้งต้น</button></div>
          <div class="fp-chips">${chips || '<span class="fp-sub">ยังไม่มีแปลง</span>'}</div></div>
        <div class="fp-sec"><div class="fp-h"><span>2. อัตราปุ๋ย (กก./ไร่)</span></div>
          ${rIn('16-8-8', 'รองพื้น 16-8-8', d.baseRate, d.act['16-8-8'])}
          ${rIn('21-0-0', 'แต่งหน้า 21-0-0', d.top21Rate, d.act['21-0-0'])}
          ${rIn('46-0-0', 'แต่งหน้า 46-0-0', d.top46Rate, d.act['46-0-0'])}
          ${rIn('ratoon', 'อ้อยตอ 21-0-0:16-8-8 (3:1)', d.ratRate, d.act.ratoon)}</div>
        <div class="fp-sec"><div class="fp-h"><span>3. สูตรแต่งหน้า & เพิ่มแบบเอง</span><button type="button" class="fp-btn" onclick="fpMixAddOpen=!fpMixAddOpen;fpRefresh(true)">+ เพิ่มแบบเอง</button></div>
          <div class="d-flex gap-2 mb-1">
            <button type="button" class="fp-btn${st.topDress === 'top21' ? ' is-on' : ''}" onclick="fpSet('topDress','top21')">แต่งหน้า 21-0-0</button>
            <button type="button" class="fp-btn${st.topDress === 'top46' ? ' is-on' : ''}" onclick="fpSet('topDress','top46')">แต่งหน้า 46-0-0</button>
            <button type="button" class="fp-btn${st.includeRatoonChem ? ' is-on' : ''}" onclick="fpSet('includeRatoonChem',${!st.includeRatoonChem})">ยาคุมอ้อยตอ</button>
          </div>${cMixList}
          ${fpMixAddOpen ? `<div class="fp-mix-form">
            <input id="fp_mx_name" placeholder="ชื่อแบบ เช่น ผสมเอง" style="flex:1 1 140px">
            <select id="fp_mx_grp"><option value="new">ปลูกใหม่</option><option value="ratoon">อ้อยตอ</option></select>
            <input id="fp_mx_parts" placeholder="สัดส่วน เช่น 21-0-0:2,16-8-8:1" style="flex:1 1 180px">
            <input id="fp_mx_rate" type="number" inputmode="decimal" placeholder="กก./ไร่" style="width:90px">
            <button type="button" class="fp-btn is-on" onclick="fpAddMix()">บันทึกแบบ</button></div>` : ''}</div>
        <div class="fp-sec"><div class="fp-h"><span>4. คงเหลือนับจริง</span></div>${fStockIn}${cStockIn}</div>
        <div class="fp-sec"><div class="fp-h"><span>5. ราคา & ผลผลิตคาด (เว้นว่าง = —)</span></div>
          ${fPriceIn}${cPriceIn}
          <div class="fp-row"><span>ราคาอ้อย (บาท/ตัน)</span><input type="number" inputmode="decimal" class="fp-in-num" value="${esc(st.canePrice)}" placeholder="—" oninput="fpIn('canePrice','',this.value)"></div>
          <div class="fp-row"><span>ผลผลิตคาด (ตัน/ไร่)</span><input type="number" inputmode="decimal" class="fp-in-num" value="${esc(st.expYield)}" placeholder="—" oninput="fpIn('expYield','',this.value)"></div></div>
        <div id="fp-calc">${fpCalcHtml(d)}</div>`;
    }
    function fertPlanSection(head) {
      if (!chemLib) chemLoad(() => { if (fertPlanOpen) fpRefresh(true); });
      const st = fpLoad(), d = fpCompute(st);
      const card = `<div class="fp-card" id="fp-card"><button type="button" class="fp-trig" aria-expanded="${fertPlanOpen}" onclick="fertPlanOpen=!fertPlanOpen;render()">
        <div><div class="fp-trig-t">📋 แผนปุ๋ย-ยา ฤดูหน้า</div><div class="fp-trig-s">ปลูกใหม่ ${d.grp.newRai} ไร่ · อ้อยตอ ${d.grp.ratRai} ไร่ · แตะปรับตัวเลขจริง</div></div>
        <span class="chev">${TD5_CHEV.replace('<span class="chev">', '').replace(/<\/span>$/, '')}</span></button>
        ${fertPlanOpen ? `<div class="fp-body" id="fp-body">${fpBodyHtml(st, d)}</div>` : ''}</div>`;
      return head ? head('📋 แผนปุ๋ย-ยา ฤดูหน้า', '') + card : `<section>${td5Head('แผนปุ๋ย-ยา ฤดูหน้า')}${card}</section>`;
    }
    function fpRefresh(full) {
      const st = fpLoad(), d = fpCompute(st);
      if (full && $('fp-body')) { $('fp-body').innerHTML = fpBodyHtml(st, d); return; }
      if ($('fp-sum5')) $('fp-sum5').innerHTML = fpSum5Html(d);
      if ($('fp-calc')) $('fp-calc').innerHTML = fpCalcHtml(d);
    }
    function fpIn(kind, key, val) {
      const st = fpLoad();
      if (kind === 'canePrice' || kind === 'expYield') st[kind] = val;
      else { if (val === '') delete st[kind][key]; else st[kind][key] = val; }
      fpSave(st);
      if (kind === 'rates' && $('fp_bag_' + key)) { const act = fpActualRates(); $('fp_bag_' + key).innerText = fpR2(fpRate(st, act, key) / 50); }
      fpRefresh(false);
    }
    function fpSet(k, v) { const st = fpLoad(); st[k] = v; fpSave(st); fpRefresh(true); }
    function fpTglPlot(pid) {
      const st = fpLoad(), p = (gData.plots || []).find(x => x.plot_id === pid); if (!p) return;
      const def = (p.cane_type === 'อ้อยใหม่' && !!beToISO(p.plant_date)) ? 'ratoon' : 'new';
      const cur = st.plotGroups[pid] === 'ratoon' || st.plotGroups[pid] === 'new' ? st.plotGroups[pid] : def;
      st.plotGroups[pid] = cur === 'new' ? 'ratoon' : 'new';
      fpSave(st); fpRefresh(true);
    }
    function fpAddMix() {
      const name = ($('fp_mx_name').value || '').trim() || 'แบบผสมเอง';
      const group = $('fp_mx_grp').value === 'ratoon' ? 'ratoon' : 'new';
      const raw = ($('fp_mx_parts').value || '').trim() || '21-0-0:1';
      const parts = raw.split(',').map(s => s.split(':')).filter(x => x[0] && x[0].trim()).map(x => ({ fert: x[0].trim(), ratio: num(x[1]) || 1 }));
      const rateKg = num($('fp_mx_rate').value) || 50;
      const st = fpLoad();
      st.customMixes.push({ id: 'cx_' + Date.now(), name, group, parts: parts.length ? parts : [{ fert: '21-0-0', ratio: 1 }], rateKg, active: true });
      fpSave(st); fpMixAddOpen = false; fpRefresh(true);
    }
    function fpDelMix(i) { const st = fpLoad(); st.customMixes.splice(i, 1); fpSave(st); fpRefresh(true); }

    // ===== หน้าวันนี้ v5 (Gemini today-sugarcane-v5 · 24 พ.ย. 69 ผู้ใช้ชอบ "สวยดี") — หน้าตาตามแบบ ข้อมูล/ปุ่มต่อฟังก์ชันจริงเดิม =====
    // CSS: .td5 ท้าย <style> (ตัดมาจากไฟล์แบบ ใส่ .td5 นำหน้าทุกตัว) · ปฏิทิน/รายชม.อากาศ ใช้ของแบบ A เดิม (#plot-list มีทั้ง .tdA และ .td5)
    // แตะการ์ด = แผ่นล่าง (td5Open) รายละเอียด + ปุ่มจริง · ปุ่มเล็กในแถว = ทำเลย (ดูแล้ว/บันทึก) หรือเปิดแผ่นล่างยืนยัน (ลงเสร็จ)
    let td5F = 'all', td5All = false, td5Cut = false, td5Ctx = {}, td5Undo = null;
    const td5InFlight = new Set();
    const td5IsHidden = (kind, id) => (td5Undo && !td5Undo.committed && td5Undo.kind === kind && td5Undo.id === id) || td5InFlight.has(kind + ':' + id);
    const td5Fold = k => { try { return !!JSON.parse(localStorage.getItem('raioy_td5fold') || '{}')[k]; } catch (e) { return false; } };
    function td5Tgl(k) { let o = {}; try { o = JSON.parse(localStorage.getItem('raioy_td5fold') || '{}'); } catch (e) {} o[k] = !o[k]; try { localStorage.setItem('raioy_td5fold', JSON.stringify(o)); } catch (e) {} render(); }
    const TD5_CHEV = '<span class="chev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span>';
    const TD5_IC = {
      drop: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0369A1" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7l5.6 7.4a7 7 0 1 1-11.2 0L12 2.7z"/></svg>',
      water: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7l5.6 7.4a7 7 0 1 1-11.2 0L12 2.7z"/></svg>',
      bell: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
      clock: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 2h14M5 22h14M7 2v4.5a5 5 0 0 0 2.2 4.1L12 12l2.8-1.4A5 5 0 0 0 17 6.5V2M7 22v-4.5a5 5 0 0 1 2.2-4.1L12 12l2.8 1.4a5 5 0 0 1 2.2 4.1V22"/></svg>',
      due: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>',
      eye: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>',
      rain: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M16 13v8M8 13v8M12 15v8M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/></svg>',
      night: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
      fuel: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 22V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16"/><path d="M14 11h2a2 2 0 0 1 2 2v3a2 2 0 0 0 2 2 2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/><path d="M6 9h5v4H6z"/><path d="M2 22h13"/></svg>',
      gravel: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l4-8 5 4 4-6 5 10H3z"/><path d="M2 20h20"/></svg>',
      car: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M6 17v2M18 17v2M4 13l2-6h12l2 6v4H4z"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/></svg>',
      auditWarn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4M12 16h.01"/></svg>',
      auditOk: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>',
      phone: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>'
    };
    const td5Head = (t, badge, right) => `<div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">${t}</h2>${badge || ''}</div>${right ? `<div class="sec-head-right">${right}</div>` : ''}</div>`;
    const td5FoldBtn = k => { const f = td5Fold(k); return `<button type="button" class="sec-toggle-btn" aria-expanded="${!f}" onclick="td5Tgl('${k}')">${f ? '▴ ขยาย' : '▾ พับ'}</button>`; };
    const td5Row = (o) => `<div class="status-row${o.click ? ' is-clickable' : ''}${o.warn ? ' is-warn-bg' : ''}"${o.click ? ` onclick="${o.click}"` : ''}><div class="status-row-left"><div class="status-icon-box ${o.icCls}" aria-hidden="true">${o.ic}</div>
      <div class="status-info"><div class="status-title-row"><span class="status-title">${o.t}</span>${o.pill || ''}</div>${o.s ? `<div class="status-sub tabular${o.warn ? ' is-warn-txt' : ''}${o.subCls ? ' ' + o.subCls : ''}">${o.s}</div>` : ''}${o.s2 || ''}</div></div>${o.btn || (o.click ? TD5_CHEV : '')}</div>`;
    const td5Chips = names => `<div class="plot-chips">${names.map(n => `<span class="plot-chip tabular">${esc(n)}</span>`).join('')}</div>`;
    // ชื่อแปลงในชิป: ตัดชื่อพื้นที่ออกเมื่อหัวการ์ดบอกพื้นที่แล้ว (ชื่อเต็มอยู่ในแผ่นล่าง)
    const td5Sub = (nm, loc) => { const s = String(nm).replace(loc, '').replace(/^\s*\(|\)\s*$/g, '').trim(); return s || nm; };
    const td5Where = P => { const L = {}; P.forEach(p => { const l = plotLoc(p.plot_name); (L[l] = L[l] || []).push(p); }); const ks = Object.keys(L);
      return ks.length === 1 ? { zone: ks[0], chips: P.length > 1 ? P.map(p => td5Sub(p.plot_name, ks[0])) : [] } : { zone: ks.join(' · '), chips: P.map(p => p.plot_name) }; };

    function td5Html(rows, logsBy) {
      const t0 = todayISO(), byId = {}; rows.forEach(r => { byId[r.p.plot_id] = r; });
      td5Ctx = { tasks: {} };
      let h = '';
      // 1) ใกล้หมดทะเบียน
      const rd = regDue();
      const rdCrit = rd.some(i => { const r = regInfo(i.exp); return r && r.d <= 7; });
      if (rd.length) h += `<button type="button" class="reg-banner${rdCrit ? ' is-crit' : ''}" onclick="fleetPane='reg';switchTab('fleet');renderFleet();uiSave()"><span class="reg-banner-txt tabular">${rdCrit ? '🔴' : '🪪'} ใกล้หมดทะเบียน ${rd.length} คัน · ${(rd.length > 3 ? rd.slice(0, 2).map(i => esc(i.label)).join(', ') + ' และอีก ' + (rd.length - 2) + ' คัน' : rd.map(i => esc(i.label)).join(', '))} <span class="reg-sub">${[...new Set(rd.slice(0, 3).map(i => regInfo(i.exp).txt))].join(' · ')}</span></span><span class="chev" style="color:${rdCrit ? '#991B1B' : '#9A3412'}">${TD5_CHEV.replace('<span class="chev">', '').replace(/<\/span>$/, '')}</span></button>`;
      // 2) ฝนวันนี้ + ราคาน้ำตาล (+ การ์ด "ฝนตกจริงไหม" ถ้ามี)
      h += `<section>${td5Head('ฝนและราคาน้ำตาล')}<div class="telemetry-grid">${td5RainCard()}${td5SugarCard()}</div>${td5Detail()}</section>`;
      wxRainAsk().forEach(a => {
        h += `<section><div class="rain-ask-card"><div class="rain-ask-top"><div class="rain-ask-ico" aria-hidden="true">${TD5_IC.rain}</div><div style="min-width:0;flex:1;">
          <div class="rain-ask-title">${a.lb}พยากรณ์ฝน ${r1x(a.max)} มม. แถว${esc(a.areas.map(x => x.loc).join(', '))} · ตกจริงไหม?</div>
          <div class="rain-ask-hint">ค่าประมาณจากพยากรณ์ · ${a.ids.length} แปลงยังไม่ได้ลงฝน</div></div></div>
          <div class="rain-ask-btns"><button type="button" class="rain-choice-btn is-yes" onclick="openRain(${JSON.stringify(a.ids).replace(/"/g, "'")},'${a.iso}','(ฝนจากพยากรณ์ ~${r1x(a.max)} มม.)')">ตกจริง</button>
          <button type="button" class="rain-choice-btn is-no" onclick="wxRainSkip('${a.iso}')">ไม่ตก</button></div></div></section>`;
      });
      // 3) ปฏิทินงาน
      const offToday = calSel && calSel !== t0 || calYM && calYM !== t0.slice(0, 7);
      h += `<section>${td5Head('ปฏิทินงานเดือนนี้', '', (offToday ? `<button type="button" class="sec-mini-btn" onclick="calSel='';calYM='';render()">กลับวันนี้</button>` : '') + td5FoldBtn('cal'))}
        ${td5Fold('cal') ? '' : `<div class="td5-cal">${calHtml(() => '')}</div>`}</section>`;
      // 4) ต้องทำวันนี้
      h += td5TasksHtml(rows, logsBy, byId);
      // 5) รอทำ
      h += td5TodoHtml();
      // 6) กลุ่มงานในไร่: เฝ้าไร่ → ฉีดรอบไร่ → รอตัดฤดูนี้
      const G = guardOpen();
      if (G.length) h += `<section>${td5Head('เฝ้าไร่')}<div class="grouped-card">${G.map(g => {
        const st = guardStat(g), P = guardPlots(g).map(id => gData.plots.find(p => p.plot_id === id)).filter(Boolean);
        const cut = P.length && P.every(p => String(p.status_note || '').includes('✅ ตัดอ้อย'));
        return td5Row({ click: `td5Guard('${qa(g.guard_id)}')`, icCls: 'is-night', ic: TD5_IC.night, t: `เฝ้าไร่ · ${esc(guardWhere(g))}`, pill: st.nights ? `<span class="mini-pill-amber tabular">คืนที่ ${st.nights}</span>` : '',
          s: cut ? 'แปลงตัดครบแล้ว — กดเลิกเฝ้าได้' : `${esc(g.workers || 'ไม่ระบุคน')} · เฝ้าจนกว่าจะตัด`, warn: cut,
          btn: `<button type="button" class="row-action-btn is-ghost" onclick="event.stopPropagation();guardEnd('${qa(g.guard_id)}',this)">เลิกเฝ้า</button>` });
      }).join('')}</div></section>`;
      h += td5EdgeHtml();
      const L = nearCutList();
      if (L.length) {
        const nr = L.filter(r => r.ripe).length, o = L[0];
        h += `<section>${td5Head('รอตัดฤดูนี้')}<div class="harvest-card${td5Cut ? ' is-open' : ''}"><button type="button" class="harvest-trigger" aria-expanded="${td5Cut}" onclick="td5Cut=!td5Cut;render()">
          <div class="harvest-line tabular"><span class="harvest-main-count">${L.length} แปลง</span><span>·</span>${nr ? `<span class="harvest-ready-txt">ครบตัด ${nr}</span>` : '<span>ยังไม่มีแปลงครบตัด</span>'}<span>·</span><span class="harvest-oldest">แก่สุด ${esc(o.p.plot_name)} อายุ ${esc(ageTxt(o.age))}</span></div>
          <span class="chev harvest-chev">${TD5_CHEV.replace('<span class="chev">', '').replace(/<\/span>$/, '')}</span></button>
          ${td5Cut ? `<div class="harvest-list">${L.map(r => `<button type="button" class="harvest-item tabular" onclick="openDossier('${r.p.plot_id}')"><span class="harvest-item-name">${esc(r.p.plot_name)}</span><span class="harvest-item-right"><span class="harvest-age">${esc(ageTxt(r.age))}</span><span class="harvest-pill ${r.ripe ? 'ready' : 'wait'}">${r.ripe ? 'ครบตัด' : 'รอตัด'}</span></span></button>`).join('')}</div>` : ''}</div></section>`;
      }
      h += fertPlanSection();
      // 7) กลุ่มรถ & สต็อกหน้างาน: รถค้างซ่อม → น้ำมัน → หินคลุก
      const DM = downMap(), dn = Object.keys(DM).filter(n => (gData.assets || []).some(a => a.name === n && a.status !== 'ไม่ได้ใช้งาน'));
      if (dn.length) h += `<section>${td5Head('รถค้างซ่อม')}<div class="grouped-card">${dn.map(n => {
        const lg = (gData.assetLogs || []).find(l => l.asset_name === n && isDown(l.event_type || '')) || {}, d0 = beToISO(DM[n]), days = d0 ? dayDiff(d0, t0) : 0;
        const issue = [lg.issue_detail, lg.event_type].map(x => plain(String(x || ''))).find(x => x && x !== '-') || '';
        const call1 = (gData.reminders || []).some(r => r.status !== 'done' && r.on_event === 'อยู่ร้าน:' + n);
        return td5Row({ click: `vehOpen('${qa(n)}')`, icCls: 'is-car', ic: TD5_IC.car, t: `${esc(n)} ${/ร้าน|ช่าง|อู่/.test(lg.event_type || '') ? 'ค้างซ่อมที่ร้าน' : 'จอดซ่อม'}`, pill: days ? `<span class="mini-pill-amber tabular">${days} วัน</span>` : '',
          s: `${issue ? esc(issue) + ' · ' : ''}ตั้งแต่ ${d0 ? esc(dShort(d0)) : esc(DM[n])}`,
          btn: `<button type="button" class="row-action-btn ${call1 ? 'is-due' : 'is-ghost'}" onclick="event.stopPropagation();vehOpen('${qa(n)}')">${call1 ? TD5_IC.phone + '<span>โทรเช็ค</span>' : 'ดูรถ'}</button>` });
      }).join('')}</div></section>`;
      const B = fuelShown();
      if (B.length) h += `<section>${td5Head('น้ำมัน', '<span class="sec-badge is-muted">ค่าประมาณ</span>')}<div class="grouped-card">${B.map((b, i) => {
        const warn = b.pump && b.st === 'now' ? 'เครื่องสูบน้ำมันน่าจะใกล้หมด เติมก่อนผสมยารอบถัดไป' : b.pump && b.st === 'soon' ? 'เครื่องสูบ: พรุ่งนี้ต้องเติม' : b.st === 'now' ? 'ต้องให้น้ำมันก่อนฉีดรอบถัดไป' : b.st === 'soon' ? 'พอฉีดวันนี้ ถ้าพรุ่งนี้ฉีดต่อต้องเติม' : '';
        return td5Row({ click: `td5Fuel(${i})`, icCls: warn ? 'is-fuel-low' : 'is-fuel', ic: TD5_IC.fuel, t: b.pump ? 'เบนซิน · เครื่องสูบน้ำ' : 'เบนซิน + 2T · ' + esc(b.team.join(' + ')), s: esc(warn || fuelShort(b)), warn: !!warn });
      }).join('')}</div></section>`;
      const rk = (gData.rockPoints || []).filter(r => r.status !== 'ลงเสร็จ');
      if (rk.length) {
        const wait = rk.filter(r => r.status !== 'กำลังลง').length, doing = rk.length - wait;
        h += `<section>${td5Head('งานหินคลุก')}<div class="grouped-card">${td5Row({ click: 'goRock()', icCls: 'is-gravel', ic: TD5_IC.gravel, t: `${[...new Set(rk.map(r => r.member))].length} สมาชิก · ${rk.length} จุด ยังไม่เสร็จ`,
          s: [wait ? 'รอลง ' + wait : '', doing ? 'กำลังลง ' + doing : ''].filter(Boolean).join(' · '), btn: `<button type="button" class="row-action-btn is-brand" onclick="event.stopPropagation();goRock()">ดูงาน</button>` })}</div></section>`;
      }
      // 8) ตรวจข้อมูลอัตโนมัติ (ตำแหน่งเดียวตรงนี้)
      h += td5DqHtml(dqItems());
      // 9) แอปถาม (ล่างสุดของหน้า)
      h += td5AskHtml();
      return `<div class="td5-stack">${h}</div>`;
    }

    // --- ฝน/น้ำตาล การ์ดคู่ · แตะ = กางรายละเอียดเต็มแถวข้างใต้ (ของแบบ A เดิม: 7 วัน + รายชม. / ราคาอ้อยคาด)
    function td5LastRain() {
      let last = '';
      (gData.rainLog || []).forEach(r => { if (num(r.rain_mm) >= 1) { const d = beToISO(r.timestamp); if (d && d > last) last = d; } });
      (gData.activities || []).forEach(a => { if (/ฝน/.test(a.activity_group || '')) { const d = beToISO(String(a.timestamp || '').split(' ')[0]); if (d && d <= todayISO() && d > last) last = d; } });
      return last;
    }
    function td5RainCard() {
      const locs = wxLocs();
      if (!locs.length) return `<button type="button" class="tele-card" onclick="wxUseMyLoc()"><div class="tele-head"><span class="tele-label">${TD5_IC.drop} ฝน</span>${TD5_CHEV}</div><div class="tele-sub">แตะเพื่อใช้ตำแหน่งมือถือ</div></button>`;
      wxLoad();
      const lr = td5LastRain(), lrTxt = lr ? `ล่าสุด ${dShort(lr)}${dayDiff(lr, todayISO()) >= 2 ? ` · ${dayDiff(lr, todayISO())} วันไม่มีฝน` : ''}` : '';
      if (!wxData || wxData.key !== wxKey(locs)) return `<button type="button" class="tele-card" onclick="${wxErr ? 'wxLoad(true);render()' : 'openWx()'}"><div class="tele-head"><span class="tele-label">${TD5_IC.drop} ฝนวันนี้</span>${TD5_CHEV}</div><div class="tele-value-row"><span class="tele-big">–</span></div><div class="tele-sub">${wxErr ? 'โหลดพยากรณ์ไม่ได้ · แตะลองใหม่' : 'กำลังโหลด…'}</div>${lrTxt ? `<div class="tele-sub">${lrTxt}</div>` : ''}</button>`;
      const today = todayISO(); let best = null;
      wxData.res.forEach((r, i) => { const k = r.daily.time.indexOf(today); if (k < 0) return; const o = { i, k, r, pop: num(r.daily.precipitation_probability_max[k]), mm: num(r.daily.precipitation_sum[k]) }; if (!best || o.mm > best.mm || (o.mm === best.mm && o.pop > best.pop)) best = o; });
      if (!best) return '';
      const D = best.r.daily, dots = [];
      for (let j = best.k; j < D.time.length && dots.length < 7; j++) {
        const dd = new Date(D.time[j] + 'T00:00:00'), p = Math.max(...wxData.res.map(r => { const k = r.daily.time.indexOf(D.time[j]); return k < 0 ? 0 : num(r.daily.precipitation_probability_max[k]); }));
        dots.push(`<div class="rain-day-dot${j === best.k ? ' is-today' : ''}"><span>${TH_DAY[dd.getDay()]}</span><span class="pip${p >= 60 ? ' r2' : p >= 30 ? ' r1' : ''}"></span></div>`);
      }
      return `<button type="button" class="tele-card${wxInline ? ' is-on' : ''}" onclick="wxInline=!wxInline;sgInline=false;render()"><div class="tele-head"><span class="tele-label">${TD5_IC.drop} ฝนวันนี้</span><span class="chev">${wxInline ? '▴' : TD5_CHEV}</span></div>
        <div class="tele-value-row tabular"><span class="tele-big">${best.mm >= 0.1 ? r1x(best.mm) : 0}</span><span class="tele-unit">มม. · ${Math.round(best.pop)}%</span></div>
        <div class="tele-sub">${lrTxt || 'พยากรณ์' + (wxData.res.length > 1 ? ' · ' + esc(locs[best.i].loc) : '')}</div>
        <div class="rain-strip-7d tabular" aria-label="โอกาสฝน 7 วัน">${dots.join('')}</div></button>`;
    }
    function td5SugarCard() {
      sugarLoad();
      const baseLine = `<div class="tele-sub tabular" style="margin-top:2px">ขั้นต้น ${CANE_ANNOUNCED.season}: ${CANE_ANNOUNCED.base.toLocaleString()} บ. (±${CANE_ANNOUNCED.ccsStep}/CCS)</div>`;
      if (!sugar) return `<button type="button" class="tele-card" onclick="${sugarErr ? 'sugarLoad(true);render()' : 'openSugar()'}"><div class="tele-head"><span class="tele-label">น้ำตาลโลก</span>${TD5_CHEV}</div><div class="tele-value-row"><span class="tele-big">–</span></div><div class="tele-sub">${sugarErr ? 'โหลดไม่ได้ · แตะลองใหม่' : 'กำลังโหลด…'}</div>${baseLine}</button>`;
      const up = sugar.chg >= 0, S = (sugar.series || []).slice(-20).map(x => num(x[1])).filter(Boolean);
      let spark = '';
      if (S.length > 2) {
        const mn = Math.min(...S), mx = Math.max(...S), X = i => 2 + i * 106 / (S.length - 1), Y = v => mx === mn ? 12 : 21 - (v - mn) / (mx - mn) * 17;
        const pts = S.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
        spark = `<div class="sparkline-wrap" aria-hidden="true"><svg viewBox="0 0 110 24" width="100%" height="24" preserveAspectRatio="none"><defs><linearGradient id="td5sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1F5E3B" stop-opacity="0.22"/><stop offset="100%" stop-color="#1F5E3B" stop-opacity="0.01"/></linearGradient></defs>
          <path d="M${pts.replace(/ /g, ' L')} L108,24 L2,24 Z" fill="url(#td5sg)"/><polyline points="${pts}" fill="none" stroke="#1F5E3B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${X(S.length - 1).toFixed(1)}" cy="${Y(S[S.length - 1]).toFixed(1)}" r="2.7" fill="#1F5E3B"/></svg></div>`;
      }
      return `<button type="button" class="tele-card${sgInline ? ' is-on' : ''}" onclick="sgInline=!sgInline;wxInline=false;render()"><div class="tele-head"><span class="tele-label">น้ำตาลโลก</span><span class="chev">${sgInline ? '▴' : TD5_CHEV}</span></div>
        <div class="tele-value-row tabular"><span class="tele-big">${sugar.price}</span><span class="tele-unit">¢/ปอนด์</span></div>
        <div class="tele-sub tabular" style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;"><span class="tele-delta${up ? '' : ' is-dn'}">${up ? '+' : ''}${num(sugar.chg).toFixed(2)}</span><span>เมื่อวาน ${num(sugar.prev).toFixed(2)}</span></div>${baseLine}${spark}</button>`;
    }
    function td5Detail() { // รายละเอียดที่กาง (ใช้ตัววาดเดิมของแบบ A แล้วตัดเอาเฉพาะส่วนรายละเอียด)
      const s = wxInline ? wxStripHtml() : sgInline ? sugarStripHtml() : ''; const i = s.indexOf('<div class="td-wx-detail">');
      return i < 0 ? '' : `<div class="td5-more td-card">${s.slice(i, s.lastIndexOf('</div>'))}</div>`;
    }

    // --- แอปถาม
    function td5AskHtml() {
      const G = {};
      gData.plots.forEach(p => { let q = []; try { q = flAsks(p); } catch (e) {} q.forEach(x => { const k = flCtx(p).i.type + '|' + x.s.id; (G[k] = G[k] || { s: x.s, type: flCtx(p).i.type, ps: [] }).ps.push(p); }); });
      const L = Object.values(G), NR = fuelNoRec(); let n = NR.length; L.forEach(g => { n += g.ps.length; });
      if (!n) return '';
      const cards = L.map(g => {
        if (g.ps.length === 1) { const p = g.ps[0];
          return `<div class="ask-card"><div class="ask-q-row"><span class="ico-diamond" aria-hidden="true"></span><div class="ask-q-text">${esc(p.plot_name)} · ${esc(g.s.q || g.s.n)}${flPrevAns(p, g.s)}</div></div>
            <div class="ask-btn-row">${g.s.o.map((o, i) => `<button type="button" class="ask-choice-btn ${i ? 'is-secondary' : 'is-primary'}" onclick="flAnswer('${qa(p.plot_id)}','${qa(g.s.id)}','${qa(o.v)}')">${esc(o.l)}</button>`).join('')}</div>
            <div class="td5-ask-n">${esc(g.s.n)} · ${esc(g.type)} · ตอบแล้วแก้ได้ในเมนูแปลง › ขั้นตอน</div></div>`; }
        return `<div class="ask-card"><div class="ask-q-row"><span class="ico-diamond" aria-hidden="true"></span><div class="ask-q-text">${esc(g.s.q || g.s.n)}</div></div>
          ${g.ps.map(p => `<div class="td5-ask-pl"><span class="td5-ask-pn">${esc(p.plot_name)}${flPrevAns(p, g.s)}</span><span class="td5-ask-pb">${g.s.o.map(o => `<button type="button" class="ask-choice-btn is-secondary" onclick="flAnswer('${qa(p.plot_id)}','${qa(g.s.id)}','${qa(o.v)}')">${esc(o.l)}</button>`).join('')}</span></div>`).join('')}
          <div class="td5-ask-n">${esc(g.s.n)} · ${esc(g.type)}</div></div>`;
      }).concat(NR.map((x, i) => `<div class="ask-card"><div class="ask-q-row"><span class="ico-diamond" aria-hidden="true"></span><div class="ask-q-text">น้ำมันที่ให้${esc(x.who)} กี่ลิตร?</div></div>
          <div class="ask-input-row"><div class="num-field-wrap"><input type="number" inputmode="decimal" min="0" step="0.5" class="num-field tabular" id="td5fq${i}" placeholder="ใส่ตัวเลข" aria-label="จำนวนลิตรน้ำมัน"><span class="num-unit">ลิตร</span></div>
          <button type="button" class="ask-save-btn" onclick="td5FuelGive(${i},this)">บันทึก</button></div>
          <div class="td5-ask-n">ฉีดอยู่ (ล่าสุด ${esc(dShort(x.last))}) แต่ยังไม่ได้จดการให้น้ำมัน · จดแล้วแอปคิดให้ว่าเหลือเท่าไร</div></div>`));
      return `<section>${td5Head('แอปถาม', `<span class="sec-badge is-ask tabular">รอตอบ ${n}</span>`)}<div class="ask-stack">${cards.join('')}</div></section>`;
    }
    function td5FuelGive(i, btn) {
      const x = fuelNoRec()[i], q = num(($('td5fq' + i) || {}).value);
      if (!x) return render(); if (!(q > 0)) { alert('ใส่จำนวนลิตรก่อน'); return; }
      const id = 'F' + Date.now();
      call('chatApply', [[{ fn: 'fuel', id, p: { item: FUEL_ITEM, qty: q, team: x.who, date: isoToBE(todayISO()) } }], 'f' + id], d => { init(d); render(); }, btn);
    }

    // --- ต้องทำวันนี้: รวมทุกประเภทใน grouped-card แบบรอทำ (เรียง: นัดเลยกำหนด → นัดวันนี้ → ถึงคิว → กำลังทำ → ฝากดู)
    function td5TasksHtml(rows, logsBy, byId) {
      const t0 = todayISO(), T = [];
      const doing = rows.filter(r => r.st.isOngoing), urg = rows.filter(r => !r.st.isOngoing && r.st.isUrg);
      const UG = {};
      urg.forEach(({ p, st }) => {
        const wc = waterChip(p, st, calcDays(p.plant_date), calcDays(p.last_water_date)), water = wc && wc.c === 'red';
        const fl = (st.flow || []).length ? st.flow.map(s => s.n).join(', ') : '';
        const txt = water ? wc.t : plain(st.next), k = water ? 'w' + p.plot_id : txt + '|' + plotLoc(p.plot_name);
        (UG[k] = UG[k] || { st: 'due', title: water ? 'ให้น้ำ · ' + p.plot_name : txt, water, sub: water ? wc.t : '', fl, hint: wxHint(p, st), P: [] }).P.push(p);
      });
      Object.values(UG).forEach(g => T.push(g));
      const DG = {};
      doing.forEach(({ p }) => {
        const og = (logsBy[p.plot_id] || []).find(a => (a.remark || '').includes('[⏳กำลังทำ]'));
        const det = og && og.activity_detail && og.activity_detail !== '-' ? og.activity_detail : '';
        const title = og ? (det || og.activity_group) : plain(String(p.status_note || '').replace('[กำลังทำ]', '')) || 'กำลังทำ';
        const k = og ? [og.activity_group, det, logWho(og).join('+'), String(og.timestamp).split(' ')[0]].join('|') : 'p' + p.plot_id;
        (DG[k] = DG[k] || { st: 'doing', title, grp: og ? og.activity_group : '', who: og ? logWho(og).join(' + ') : '', start: og ? beToISO(og.timestamp) : '', ogs: [], P: [] }).P.push(p);
        if (og) DG[k].ogs.push(og);
      });
      Object.values(DG).forEach(g => T.push(g));
      (gData.watches || []).filter(w => byId[w.plot_id] && !td5IsHidden('watch', w.watch_id)).forEach(w => T.push({ st: 'watch', w, title: byId[w.plot_id].p.plot_name, P: [byId[w.plot_id].p] }));
      T.forEach((g, i) => { g.id = 't' + i; td5Ctx.tasks[g.id] = g; });
      const rems = (gData.reminders || []).filter(r => {
        if (r.status === 'done' || td5IsHidden('rem', r.rem_id)) return false;
        const d = beToISO(r.date);
        return d && d <= t0 && dayDiff(d, t0) <= 30;
      }).sort((a, b) => {
        const da = beToISO(a.date), db = beToISO(b.date);
        const la = da < t0 && a.repeat !== 'วัน', lb = db < t0 && b.repeat !== 'วัน';
        if (la !== lb) return la ? -1 : 1;
        if (la && da !== db) return da.localeCompare(db);
        return String(a.time || '99:99').localeCompare(String(b.time || '99:99'));
      });
      td5Ctx.rems = rems;
      const cnt = k => T.filter(g => g.st === k).length, n = T.length + rems.length;
      if (td5F !== 'all' && !T.some(g => g.st === td5F)) { td5F = 'all'; td5All = false; }
      const seg = (k, t, c) => `<button type="button" class="seg-btn${td5F === k ? ' active' : ''}" onclick="td5F='${k}';td5All=false;render()">${t} <span class="seg-cnt tabular">${c}</span></button>`;
      const remRows = td5F === 'all' ? rems.map((r, i) => {
        const d = beToISO(r.date), late = d < t0 && r.repeat !== 'วัน', days = late ? dayDiff(d, t0) : 0;
        const cr = r.created ? beToISO(r.created) : '';
        const sub = [late ? 'นัดเดิม ' + esc(thDate(d)) : '', r.time ? esc(r.time) + ' น.' : '', r.repeat ? esc(repTxt(r.repeat)) : ''].filter(Boolean).join(' · ')
          || (cr ? 'จดไว้ ' + esc(thDate(cr)) : '');
        return td5Row({
          click: `td5Rem(${i})`,
          icCls: late ? 'is-danger' : 'is-due',
          ic: TD5_IC.bell,
          t: esc(r.text),
          pill: late ? `<span class="st-pill crit">เลย ${days} วัน</span>` : `<span class="st-pill due">นัดวันนี้</span>`,
          s: sub,
          subCls: late ? 'is-crit' : '',
          btn: `<span class="td5-row-r"><button type="button" class="td5-chk" aria-label="ทำแล้ว" onclick="event.stopPropagation();td5QuickDone('rem','${esc(qa(r.rem_id))}','${esc(qa(r.text))}')">✓</button>${TD5_CHEV}</span>`
        });
      }) : [];
      const taskRows = T.filter(g => td5F === 'all' || g.st === td5F).map(td5Card);
      const allRows = remRows.concat(taskRows);
      const shown = !td5All && allRows.length > 5 ? allRows.slice(0, 5) : allRows;
      const moreBtn = allRows.length > 5
        ? `<button type="button" class="td5-more-row" onclick="td5All=!td5All;render()">${td5All ? '▴ ย่อเหลือ 5 แถว' : `▾ ดูทั้งหมด (${allRows.length} งาน)`}</button>` : '';
      let b = '';
      if (T.length) b += `<div class="seg-bar">${seg('all', 'ทั้งหมด', n)}${seg('due', 'ถึงคิว', cnt('due'))}${seg('doing', 'กำลังทำ', cnt('doing'))}${seg('watch', 'ฝากดู', cnt('watch'))}</div>`;
      if (allRows.length) b += `<div class="grouped-card">${shown.join('')}${moreBtn}</div>`;
      else b += `<div class="td5-none">วันนี้ไม่มีแปลงถึงคิว ไม่มีงานค้าง ไม่มีฝากดู</div>`;
      return `<section>${td5Head('ต้องทำวันนี้', n ? `<span class="sec-badge tabular">${n} งาน</span>` : '', `<button type="button" class="sec-mini-btn" onclick="openWatch('')">+ ฝากดู</button>` + td5FoldBtn('tasks'))}${td5Fold('tasks') ? '' : b}</section>`;
    }
    function td5Card(g) {
      const W = td5Where(g.P), id = g.id, t0 = todayISO();
      if (g.st === 'due') {
        const sub = g.water
          ? `${esc(g.sub)}${g.hint ? `<span class="td5-rain-hint">${esc(g.hint)}</span>` : ''}`
          : `<strong>${esc(W.zone)}${g.P.length > 1 ? ' ' + g.P.length + ' แปลง' : ''}</strong>${g.fl ? ` · 📋 ${esc(g.fl)}` : ''}${g.hint ? `<span class="td5-rain-hint">${esc(g.hint)}</span>` : ''}`;
        return td5Row({
          click: `td5Task('${id}')`,
          icCls: g.water ? 'is-water' : 'is-due',
          ic: g.water ? TD5_IC.water : TD5_IC.due,
          t: esc(g.title),
          pill: '<span class="st-pill due">ถึงคิว</span>',
          s: sub,
          subCls: g.water ? 'is-due' : '',
          s2: !g.water && W.chips.length ? td5Chips(W.chips) : ''
        });
      }
      if (g.st === 'doing') {
        const since = g.start ? dayDiff(g.start, t0) : null;
        const sub = `<strong>${esc(W.zone)}${g.P.length > 1 ? ' ' + g.P.length + ' แปลง' : ''}</strong>${g.who ? ` · ${esc(g.who)}` : ''}${g.start ? ` · ${g.start > t0 ? 'ลงวันล่วงหน้า ' + esc(dShort(g.start)) : 'เริ่ม ' + esc(dShort(g.start)) + (since > 0 ? ` (${since} วัน)` : '')}` : ''}`;
        return td5Row({
          click: `td5Task('${id}')`,
          icCls: 'is-doing',
          ic: TD5_IC.clock,
          t: esc(g.title),
          pill: '<span class="st-pill doing">⏳ กำลังทำ</span>',
          s: sub,
          s2: W.chips.length ? td5Chips(W.chips) : ''
        });
      }
      const w = g.w, ago = calcDays(w.created);
      const parts = [];
      if (w.reason) parts.push(esc(w.reason));
      if (w.note && w.note !== w.reason) parts.push(esc(w.note));
      parts.push('ฝากไว้' + (ago ? ' ' + ago + ' วันก่อน' : 'วันนี้'));
      return td5Row({
        click: `td5Task('${id}')`,
        icCls: 'is-watch',
        ic: TD5_IC.eye,
        t: esc(g.title),
        pill: '<span class="st-pill watch">ฝากดู</span>',
        s: parts.join(' · '),
        btn: `<span class="td5-row-r"><button type="button" class="td5-chk" aria-label="ดูแล้ว" onclick="event.stopPropagation();td5QuickDone('watch','${esc(qa(w.watch_id))}','${esc(qa(g.title))}')">✓</button>${TD5_CHEV}</span>`
      });
    }
    // ปุ่มลัด ✓ พร้อมแถบยกเลิก 5 วิ (เฉพาะนัด/เตือน และฝากดู · ครบ 5 วิหรือกดอันอื่น/เปลี่ยนแท็บค่อยส่ง API จริง)
    let td5SnackT = null;
    function td5SnackEl() {
      let el = $('td5Snack');
      if (el) return el;
      el = document.createElement('div'); el.id = 'td5Snack'; el.className = 'td5-snack'; el.setAttribute('role', 'status');
      el.innerHTML = `<span id="td5SnackTxt"></span><button type="button" class="td5-snack-undo" id="td5SnackUndo" onclick="td5UndoCancel()">เลิกทำ</button>`;
      document.body.appendChild(el);
      return el;
    }
    function td5SnackHide() { clearTimeout(td5SnackT); const el = $('td5Snack'); if (el) el.classList.remove('show'); }
    function td5SnackMsg(msg, ms) {
      clearTimeout(td5SnackT);
      const el = td5SnackEl();
      $('td5SnackUndo').style.display = 'none';
      $('td5SnackTxt').textContent = msg;
      el.classList.add('show');
      td5SnackT = setTimeout(() => el.classList.remove('show'), ms || 1800);
    }
    function td5FlushUndo(silent) {
      const u = td5Undo;
      if (!u || u.committed) return;
      u.committed = true;
      clearTimeout(u.timer); clearInterval(u.tick);
      td5Undo = null;
      const key = u.kind + ':' + u.id;
      if (td5InFlight.has(key)) return;
      td5InFlight.add(key);
      if (!silent) td5SnackHide();
      const done = () => { td5InFlight.delete(key); };
      if (u.kind === 'rem') {
        remDo('done', u.id).then(ok => {
          done();
          if (!ok) render();
          else if (!silent) td5SnackMsg('✓ บันทึกแล้ว', 1500);
        });
      } else {
        callApi('closeWatch', [u.id]).then(d => {
          done(); init(d);
          if (!silent) td5SnackMsg('✓ บันทึกแล้ว', 1500);
        }).catch(e => { done(); alert('❌ ' + e.message); render(); });
      }
    }
    function td5QuickDone(kind, id, label) {
      if (td5Undo && !td5Undo.committed) td5FlushUndo(true);
      if (td5InFlight.has(kind + ':' + id)) return;
      clearTimeout(td5SnackT);
      const shortLbl = String(label || '').length > 24 ? String(label).slice(0, 24) + '…' : String(label || '');
      const u = { kind, id, label: shortLbl, left: 5, committed: false, timer: null, tick: null };
      td5Undo = u;
      render();
      const el = td5SnackEl(), txt = $('td5SnackTxt'), ub = $('td5SnackUndo');
      ub.style.display = 'inline-flex';
      txt.textContent = `ทำแล้ว: ${shortLbl} (ส่งใน ${u.left} วิ)`;
      el.classList.add('show');
      u.tick = setInterval(() => {
        if (u.committed || td5Undo !== u) { clearInterval(u.tick); return; }
        u.left--;
        if (u.left > 0) txt.textContent = `ทำแล้ว: ${shortLbl} (ส่งใน ${u.left} วิ)`;
      }, 1000);
      u.timer = setTimeout(() => { if (td5Undo === u) td5FlushUndo(false); }, 5000);
    }
    function td5UndoCancel() {
      const u = td5Undo;
      if (!u || u.committed) return;
      u.committed = true;
      clearTimeout(u.timer); clearInterval(u.tick);
      td5Undo = null;
      render();
      td5SnackMsg(`ยกเลิกแล้ว · คืน "${u.label}"`, 1800);
    }
    function td5OpenDueAct(pid, pname, grp) {
      openAct(pid, pname, 'new');
      if (grp) selGrp(grp);
    }
    if (!window._td5UndoBound) {
      window._td5UndoBound = true;
      window.addEventListener('pagehide', () => { if (td5Undo && !td5Undo.committed) td5FlushUndo(true); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && td5Undo && !td5Undo.committed) td5FlushUndo(true); });
    }

    // --- แผ่นล่าง (แบบ v5: เด้งขึ้นเนียน · ลากลงปิด · แตะพื้นหลังปิด)
    function td5El() {
      let r = $('td5Sheet'); if (r) return r;
      r = document.createElement('div'); r.id = 'td5Sheet'; r.className = 'td5';
      r.innerHTML = `<div class="sheet-backdrop" id="td5Bd" aria-hidden="true"><div class="sheet-panel" id="td5Pn" role="dialog" aria-modal="true" aria-labelledby="td5T">
        <div class="sheet-drag-zone" id="td5Dz"><div class="sheet-handle"></div><div class="sheet-header"><div><div class="sheet-title" id="td5T"></div><div class="sheet-subtitle" id="td5S"></div></div>
        <button type="button" class="sheet-close" aria-label="ปิด" onclick="td5Close()">×</button></div></div><div class="sheet-body" id="td5B"></div></div></div>`;
      document.body.appendChild(r);
      const bd = $('td5Bd'), pn = $('td5Pn'), dz = $('td5Dz'); let y0 = 0, dy = 0, on = false;
      bd.addEventListener('click', e => { if (e.target === bd) td5Close(); });
      dz.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; dy = 0; on = true; pn.classList.add('is-dragging'); }, { passive: true });
      dz.addEventListener('touchmove', e => { if (!on) return; dy = Math.max(0, e.touches[0].clientY - y0); pn.style.transform = `translateY(${dy}px)`; }, { passive: true });
      dz.addEventListener('touchend', e => { if (!on) return; on = false; pn.classList.remove('is-dragging'); if (dy > 64) { e.preventDefault(); td5Close(); } else pn.style.transform = ''; }, { passive: false });
      return r;
    }
    function td5Open(t, s, body) {
      td5El(); $('td5T').textContent = t; $('td5S').textContent = s || ''; $('td5S').style.display = s ? 'block' : 'none';
      $('td5B').innerHTML = body; $('td5B').dataset.ly = ''; $('td5B').scrollTop = 0; $('td5Pn').style.transform = '';
      requestAnimationFrame(() => { $('td5Bd').classList.add('open'); $('td5Bd').setAttribute('aria-hidden', 'false'); });
    }
    function td5Close() { const b = $('td5Bd'); if (!b) return; $('td5Pn').style.transform = ''; b.classList.remove('open'); b.setAttribute('aria-hidden', 'true'); }
    const td5Box = (lb, html, cls) => `<div class="detail-box${cls ? ' ' + cls : ''}"><div class="detail-label">${lb}</div>${html}</div>`;
    const td5Btn = (t, act, cls) => `<button type="button" class="sheet-btn${cls ? ' ' + cls : ''}" onclick="td5Close();${act}">${t}</button>`;

    function td5Task(id) {
      const g = td5Ctx.tasks[id]; if (!g) return;
      const W = td5Where(g.P), t0 = todayISO();
      const dueMeta = g.st === 'due'
        ? (g.water || /ให้น้ำ|ขึ้นน้ำ/.test(g.title) ? { grp: 'ขึ้นน้ำ', lbl: '+ บันทึกให้น้ำ' }
          : /ฉีดยา/.test(g.title + ' ' + g.fl) ? { grp: 'ฉีดยา', lbl: '+ บันทึกฉีดยา' }
          : /ปุ๋ย/.test(g.title + ' ' + g.fl) ? { grp: 'ใส่ปุ๋ย', lbl: '+ บันทึกใส่ปุ๋ย' }
          : { grp: '', lbl: '+ บันทึกงาน' })
        : { grp: '', lbl: '+ บันทึกงาน' };
      const plots = td5Box(`แปลง (${g.P.length})`, `<div class="td5-pl">${g.P.map(p => `<div class="td5-pl-r"><span>${esc(p.plot_name)}</span><span class="td5-pl-b">${g.st === 'doing' && g.P.length > 1 ? `<button type="button" class="task-inline-btn is-doing" onclick="td5Close();openAct('${esc(qa(p.plot_id))}','${esc(qa(p.plot_name))}','finish')">เสร็จแปลงนี้</button>` : g.st === 'due' && g.P.length > 1 ? `<button type="button" class="task-inline-btn is-due" onclick="td5Close();td5OpenDueAct('${esc(qa(p.plot_id))}','${esc(qa(p.plot_name))}','${dueMeta.grp}')">+ บันทึก</button>` : ''}<button type="button" class="task-inline-btn" onclick="td5Close();openDossier('${esc(qa(p.plot_id))}')">ดูแปลง</button></span></div>`).join('')}</div>`);
      if (g.st === 'doing') {
        const one = g.P.length === 1, canAll = g.ogs.length === g.P.length && g.ogs.length > 0;
        const eqs = [...new Set(g.ogs.map(o => o.equipment).filter(x => x && x !== '-'))].map(eqS).join(', ');
        const rmks = [...new Set(g.ogs.map(o => cleanRmk(o.remark)).filter(Boolean))].join(' · ');
        const since = g.start ? dayDiff(g.start, t0) : null;
        const eqLine = [eqs ? `รถ/อุปกรณ์: <b>${esc(eqs)}</b>` : '', g.who ? `คนทำ: <b>${esc(g.who)}</b>` : ''].filter(Boolean).join(' · ');
        const stLine = g.start ? (g.start > t0 ? `ลงวันล่วงหน้า ${esc(thDate(g.start))}` : `เริ่ม ${esc(thDate(g.start))}${since > 0 ? ` (ค้าง ${since} วัน)` : ' (วันนี้)'}`) : '';
        td5Open(g.title, `⏳ กำลังทำ · ${W.zone}${g.who ? ' · ' + g.who : ''}`,
          td5Box('รายละเอียดงาน', `<div><b>${esc(g.grp ? g.grp + (g.title !== g.grp ? ' · ' + g.title : '') : g.title)}</b></div>${eqLine ? `<div class="td5-dim">${eqLine}</div>` : ''}${stLine ? `<div class="td5-dim">${stLine}</div>` : ''}${rmks ? `<div class="td5-dim">หมายเหตุ: ${esc(rmks)}</div>` : ''}`) + plots
          + `<div class="sheet-btn-stack">${one ? td5Btn('ลงเสร็จ (เปิดฟอร์มงานเสร็จ)', `openAct('${esc(qa(g.P[0].plot_id))}','${esc(qa(g.P[0].plot_name))}','finish')`, 'primary')
            : canAll ? `<button type="button" class="sheet-btn primary" onclick="td5FinishAll('${id}',this)">ลงเสร็จวันนี้ ทั้ง ${g.P.length} แปลง</button>` : ''}
            ${one ? td5Btn('+ บันทึกงานอื่น', `openAct('${esc(qa(g.P[0].plot_id))}','${esc(qa(g.P[0].plot_name))}','new')`) : ''}</div>
            ${!one && canAll ? '<div class="td5-dim" style="margin-top:8px">เสร็จไม่พร้อมกัน = กด "เสร็จแปลงนี้" ทีละแปลงด้านบน</div>' : ''}`);
      } else if (g.st === 'due') {
        const one = g.P.length === 1, p0 = g.P[0];
        const lw = p0 ? beToISO(p0.last_water_date) : '', rn = p0 ? lastRain(p0) : null;
        const limit = p0 ? (p0.cane_type === 'อ้อยใหม่' ? (num(S('WATER_DAYS_NEW')) || 12) : (num(S('WATER_DAYS_RATOON')) || 15)) : null;
        const pDays = p0 ? calcDays(p0.plant_date) : null;
        const lwLine = one && lw
          ? `ล่าสุด: <b>${esc(thDate(lw))}${rn ? ' (ฝนตก' + (rn.mm ? ' ~' + rn.mm + ' มม.' : '') + ')' : ' (ให้น้ำ)'}</b>${limit ? ` · รอบทุก ${limit} วัน` : ''}${p0.cane_type ? ' · ' + esc(p0.cane_type) : ''}${pDays !== null ? ' อายุ ' + esc(ageTxt(pDays)) : ''}`
          : '';
        const rainBox = g.hint ? td5Box(`พยากรณ์ฝนแถว${esc(W.zone)}`, `<div>${esc(g.hint.replace(/^\s*·\s*/, ''))}</div>`, 'is-rain') : '';
        td5Open(g.title, `ถึงคิว · ${W.zone}${one ? '' : ' · ' + g.P.length + ' แปลง'}`,
          td5Box('ทำไมถึงคิว', `<div style="color:var(--due);font-weight:700">${esc(g.water ? g.sub : g.title)}</div>${lwLine ? `<div class="td5-dim">${lwLine}</div>` : ''}${g.fl ? `<div class="td5-dim">📋 ขั้นตอน: ${esc(g.fl)}</div>` : ''}`, 'is-due')
          + rainBox + plots
          + (one ? `<div class="sheet-btn-stack">${td5Btn(dueMeta.lbl, `td5OpenDueAct('${esc(qa(p0.plot_id))}','${esc(qa(p0.plot_name))}','${dueMeta.grp}')`, 'due-main')}</div>` : ''));
      } else {
        const w = g.w, p = g.P[0], ago = calcDays(w.created);
        const act = w.reason !== 'ไปดูอาการ'
          ? td5Btn('+ บันทึก' + esc(w.reason === 'น้ำขัง สูบออก' ? 'สูบน้ำ' : w.reason), `actFromWatch('${esc(qa(p.plot_id))}','${esc(qa(w.reason))}')`, 'primary')
          : td5Btn('+ บันทึกงาน', `openAct('${esc(qa(p.plot_id))}','${esc(qa(p.plot_name))}','new')`, 'primary');
        td5Open(p.plot_name, `ฝากดู · ${w.reason}`,
          td5Box('ข้อมูลฝากดู', `<div><b>เหตุผล:</b> ${esc(w.reason || '-')}</div>${w.note ? `<div class="td5-dim"><b>โน้ต:</b> ${esc(w.note)}</div>` : ''}<div class="td5-dim">ฝากไว้${ago ? ' ' + ago + ' วันก่อน' : 'วันนี้'}</div>`, 'is-watch')
          + plots
          + `<div class="sheet-btn-stack">${act}<div class="sheet-btn-row">${td5Btn('✓ ดูแล้ว', `td5QuickDone('watch','${esc(qa(w.watch_id))}','${esc(qa(p.plot_name))}')`)}${td5Btn('ยกเลิกฝากดู', `cancelWatchUi('${esc(qa(w.watch_id))}')`, 'danger')}</div></div>`);
      }
    }
    function td5FinishAll(id, btn) {
      const g = td5Ctx.tasks[id]; if (!g) return;
      if (!confirm(`ลงเสร็จวันนี้ ทั้ง ${g.P.length} แปลง (${g.title}) ใช่ไหม?`)) return;
      const ops = g.ogs.map(og => ({ fn: 'finish', log_id: og.log_id, keep: og.activity_group === 'ฉีดยา', date: isoToBE(todayISO()) }));
      call('chatApply', [ops, 'fin' + Date.now()], d => { td5Close(); init(d); render(); }, btn);
    }
    function td5Rem(i) {
      const r = (td5Ctx.rems || [])[i]; if (!r) return;
      const d = beToISO(r.date), t0 = todayISO(), t1 = isoAdd(t0, 1);
      const late = d && d < t0 && r.repeat !== 'วัน', days = late ? dayDiff(d, t0) : 0;
      const cr = r.created ? beToISO(r.created) : '';
      const sub = [late ? `เลยมา ${days} วัน` : 'นัดวันนี้', r.time ? r.time + ' น.' : '', r.repeat ? repTxt(r.repeat) : ''].filter(Boolean).join(' · ');
      const infoLine2 = [r.time ? `เวลา ${esc(r.time)} น.` : '', r.repeat ? `รอบซ้ำ: ${esc(repTxt(r.repeat))}` : ''].filter(Boolean).join(' · ');
      const rid = esc(qa(r.rem_id));
      td5Open(r.text, `นัด/เตือน · ${sub}`,
        td5Box('ข้อมูลนัด', `<div>นัดเดิม <b>${d ? esc(thDate(d)) : '-'}</b>${late ? ` <span style="color:#991B1B;font-weight:700">(เลยมา ${days} วัน)</span>` : ''}</div>${infoLine2 ? `<div class="td5-dim">${infoLine2}</div>` : ''}${cr ? `<div class="td5-dim">จดไว้ ${esc(thDate(cr))}</div>` : ''}`)
        + td5Box('เลื่อนนัด', `<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="task-inline-btn" style="min-height:44px" onclick="remDo('move','${rid}',this,'${t1}').then(ok=>{if(ok)td5Close()})">พรุ่งนี้</button><button type="button" class="task-inline-btn" style="min-height:44px" onclick="remDo('move','${rid}',this,'${isoAdd(t1, 1)}').then(ok=>{if(ok)td5Close()})">มะรืน</button><input type="date" style="flex:1 1 140px;min-height:44px;font-size:16px;border:1px solid var(--border);border-radius:10px;padding:0 10px;background:#fff;color:var(--ink)" min="${t0}" onchange="if(this.value)remDo('move','${rid}',null,this.value).then(ok=>{if(ok)td5Close()})" aria-label="เลือกวัน"></div>`)
        + `<div class="sheet-btn-stack"><div class="sheet-btn-row">${td5Btn('✓ ทำแล้ว', `td5QuickDone('rem','${rid}','${esc(qa(r.text))}')`, 'primary')}${td5Btn('ทำแล้ว → จดเป็นงาน', `remToLog('${rid}')`)}</div><button type="button" class="sheet-btn danger" onclick="if(confirm('ลบนัดนี้?'))remDo('del','${rid}',this).then(ok=>{if(ok)td5Close()})">ลบนัดนี้</button></div>`);
    }
    function td5Guard(id) {
      const g = (gData.guards || []).find(x => x.guard_id === id); if (!g) return;
      const P = guardPlots(g).map(x => gData.plots.find(p => p.plot_id === x)).filter(Boolean);
      td5Open(`เฝ้าไร่ · ${guardWhere(g)}`, g.workers || '', td5Box('สรุป', `<div>${esc(guardLine(g))}</div>`) + td5Box(`แปลง (${P.length})`, `<div>${P.map(p => esc(p.plot_name)).join(', ')}</div>${g.note ? `<div class="td5-dim">${esc(g.note)}</div>` : ''}`)
        + `<div class="sheet-btn-stack">${td5Btn('เลิกเฝ้าวันนี้', `guardEnd('${qa(id)}')`, 'primary')}${td5Btn('ลบ (ลงผิด)', `guardDel('${qa(id)}')`, 'danger-text')}</div>`);
    }
    function td5Fuel(i) {
      const b = fuelShown()[i]; if (!b) return;
      td5Open(b.pump ? 'เบนซิน · เครื่องสูบน้ำ' : 'เบนซิน + 2T · ' + b.team.join(' + '), 'ค่าประมาณ', td5Box('สรุป', `<div>${esc(fuelLine(b))}</div>`)
        + td5Box('วิธีคิด', `<div class="td5-dim" style="margin:0">${b.pump ? `เบนซินล้วน สูบน้ำใส่ถัง 200 ลิตรผสมยา · เติมจนเต็มทุกครั้ง แล้วพิมพ์ในแชต "เติมน้ำมันเครื่องสูบ … ลิตร"${b.rate ? ` · ใช้ต่อวัน ≈ ${r1(b.perDay)} ลิตร` : ''}` : `เบนซิน ${r1(fuelL())} ลิตร/ถัง · ใช้ต่อวัน ≈ ${r1(b.perDay)} ลิตร (เฉลี่ยวันที่ฉีดล่าสุด) · ให้เพิ่ม: พิมพ์ในแชต "ให้น้ำมัน${esc(b.team[0])} 4 ลิตร"`}</div>`)
        + `<div class="sheet-btn-stack">${td5Btn('ลบการให้ล่าสุด (ลงผิด)', `fuelUndo('${qa(b.lastGive.ref)}','${qa(dShort(b.lastGive.iso) + ' ' + r1(b.lastGive.qty) + ' ลิตร')}')`, 'danger-text')}</div>`);
    }
    function td5DqHtml(L) {
      const ok = !L.length, crit = !ok && L.some(o => o.stock || /ติดลบ|ข้างหน้า/.test(o.t || ''));
      return `<section>${td5Head('ตรวจข้อมูล')}<div class="grouped-card">${td5Row({ click: 'td5Dq()', icCls: ok ? 'is-ok' : crit ? 'is-car' : 'is-due', ic: ok ? TD5_IC.auditOk : TD5_IC.auditWarn, t: 'ตรวจข้อมูลอัตโนมัติ',
        pill: ok ? '<span class="u-ok">✓ ไม่พบจุดผิด</span>' : crit ? `<span class="u-pill-crit">🔴 พบ ${L.length} จุด</span>` : `<span class="u-pill-warn">⚠️ พบ ${L.length} จุด</span>`,
        s: ok ? `<span class="u-sub">ตรวจ ${DQ_DAYS} วันล่าสุดเรียบร้อย</span>` : esc(L[0].t + (L[0].s ? ': ' + L[0].s : '')),
        btn: `<button type="button" class="row-action-btn ${ok ? 'is-ghost' : 'is-due'}" onclick="event.stopPropagation();td5Dq()">ดู</button>` })}</div></section>`;
    }
    function td5Dq() {
      const L = dqItems(), what = 'บันทึกซ้ำ · งานค้างนาน · ลงวันข้างหน้า · น้ำมันไม่มีงานฉีด · สต็อกติดลบ · ดาวเทียมแห้งลงไม่มีบันทึก';
      if (!L.length) return td5Open('ตรวจข้อมูลอัตโนมัติ', 'ไม่พบจุดผิด', td5Box(`สิ่งที่ตรวจ (${DQ_DAYS} วันล่าสุด)`, `<div>${what}</div><div class="td5-dim">ตรวจเองทุกครั้งที่เปิดหน้านี้</div>`));
      td5Open('ตรวจข้อมูลอัตโนมัติ', `พบ ${L.length} จุดควรเช็ก`, L.map(o => {
        const k = esc(qa(o.k)), go = o.iso ? `<button type="button" class="task-inline-btn is-due" onclick="td5Close();dqGo('${k}')">ดูในปฏิทิน ${esc(dShort(o.iso))}</button>`
          : o.stock ? `<button type="button" class="task-inline-btn is-due" onclick="td5Close();switchTab('stock')">ไปหน้าสต็อก</button>` : o.pid ? `<button type="button" class="task-inline-btn is-due" onclick="td5Close();dqBurnMap('${qa(o.pid)}')">ดูจุดแห้งบนแผนที่</button>` : '';
        return `<div class="detail-box is-warn" data-dq-k="${esc(o.k)}"><div class="detail-label">${o.ic} ${esc(o.t)}</div><div>${esc(o.s)}</div>${o.x ? `<div class="td5-dim">${esc(o.x)}</div>` : ''}
          ${pendReasonBox(o)}
          <div class="td5-dq-b">${go}<button type="button" class="task-inline-btn" onclick="td5Close();dqDismiss('${k}')">ถูกแล้ว ไม่ต้องเตือน</button></div></div>`;
      }).join('') + `<div class="td5-dim">ตรวจ: ${what}</div>`);
    }

    // ===== 🔎 ตรวจข้อมูลอัตโนมัติ (19 พ.ย. 69 ผู้ใช้: "ต้องเช็คทุกอย่างเหนื่อย") — การ์ดเดียวบนหน้าวันนี้ ขึ้นทุกวัน
    // ปกติ = พื้นขาว "ไม่พบจุดผิด" ท้ายหน้า · เจอ = ส้ม ต่อจาก "ต้องทำวันนี้" · แตะรายการ = กาง (ดูวันนั้นในปฏิทิน / ถูกแล้ว ไม่ต้องเตือน)
    // ตรวจ 30 วันล่าสุด: บันทึกซ้ำ (แปลง+วัน+งาน+คน เดียวกัน คนละชุด) · นอกไร่ซ้ำ (คน+วันเดียวกัน) · งานจริงลงวันข้างหน้า
    // · กำลังทำเกิน 7 วัน · ให้น้ำมันแล้วไม่มีงานฉีด (ก่อน 2 – หลัง 3 วัน) · สต็อกติดลบ · ดาวเทียมแห้งลงไม่มีบันทึก (ผลจากแผนที่ที่เคยเปิด)
    const DQ_DAYS = 30, DQ_LONG = 7;
    const dqOk = () => { try { return JSON.parse(localStorage.getItem('raioy_dqok') || '{}'); } catch (e) { return {}; } };
    let dqOpen = '';
    function burnMemo(x, r) { // จำผลแห้งลงของภาพคู่ล่าสุด ให้หน้าวันนี้ใช้ (ไม่ต้องโหลดดาวเทียมใหม่)
      try { if (x.land || !r || r.cloud) return; const pr = burnPairOf(x); if (!pr || pr.B !== x.last.d) return; // เฉพาะคู่ล่าสุด ไม่ใช่ภาพที่ผู้ใช้เลือกดูย้อนหลัง
        const M = JSON.parse(localStorage.getItem('raioy_burnchk2') || '{}');
        if (r.rai >= 0.2) M[x.id] = { A: r.A, B: r.B, rai: r1(r.dmg || r.rai) }; else delete M[x.id];
        localStorage.setItem('raioy_burnchk2', JSON.stringify(M)); } catch (e) {}
    }
    function dqItems() {
      const t0 = todayISO(), lo = isoAdd(t0, -DQ_DAYS), ok = dqOk(), out = [];
      const pname = id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id;
      const isoOf = a => beToISO(String(a.timestamp || '').split(' ')[0]);
      const det = a => a.activity_detail && a.activity_detail !== '-' ? a.activity_detail : '';
      const add = o => { if (!ok[o.k]) out.push(o); };
      const acts = (gData.activities || []).filter(a => { const d = isoOf(a); return d && d >= lo && !/^ฝนตก/.test(a.activity_group); });
      // 1) บันทึกซ้ำ
      const G = {};
      acts.forEach(a => { const k = [a.plot_id, isoOf(a), grpLabel(a), det(a), logWho(a).slice().sort().join('+')].join('|'); (G[k] = G[k] || []).push(a); });
      Object.keys(G).forEach(k => { const L = G[k], B = [...new Set(L.map(l => String(l.log_id || '').split('_')[0]))]; if (B.length < 2) return;
        const a = L[0], iso = isoOf(a), who = logWho(a).join(' + ');
        add({ k: 'dup:' + k, ic: '📋', t: `บันทึกซ้ำ ${B.length} ครั้ง · ${pname(a.plot_id)}`, s: `${dShort(iso)} · ${det(a) || grpLabel(a)}${who ? ' · ' + who : ''}`,
          x: 'งานเดียวกัน แปลงเดียวกัน คนเดียวกัน วันเดียวกัน ถูกจดไว้มากกว่า 1 ชุด — ถ้าจดเบิ้ล ลบชุดที่เกินในปฏิทิน (ถังยา/ค่าแรงจะนับเกิน)', iso, log: a }); });
      // 2) นอกไร่ซ้ำ: คนเดียวกัน วันเดียวกัน
      const N = {};
      (gData.notes || []).forEach(n => { const iso = beToISO(n.date); if (!iso || iso < lo || n.kind === 'idea') return;
        String(n.workers || '').split(/\s*[+,]\s*/).filter(Boolean).forEach(w => { (N[w + '|' + iso] = N[w + '|' + iso] || []).push(n); }); });
      Object.keys(N).forEach(k => { const L = N[k]; if (L.length < 2) return; const [w, iso] = k.split('|');
        add({ k: 'note:' + k, ic: '🏠', t: `นอกไร่ซ้ำ · ${w}`, s: `${dShort(iso)} · ${L.map(n => String(n.text || '').slice(0, 18)).join(' / ')}`,
          x: `${w} มีบันทึกนอกไร่ ${L.length} อันในวันเดียวกัน — สรุปคนงานจะนับวันเกิน ถ้าเป็นงานเดียวกันลบอันที่เกิน`, iso }); });
      // 3) งานจริงลงวันข้างหน้า / 4) กำลังทำนานเกิน
      const seenB = {};
      (gData.activities || []).forEach(a => { const iso = isoOf(a); if (!iso || /^ฝนตก/.test(a.activity_group)) return; const b = String(a.log_id || '').split('_')[0];
        const on = String(a.remark || '').includes('[⏳กำลังทำ]'), ps = (gData.activities || []).filter(x => String(x.log_id || '').split('_')[0] === b);
        const nm = ps.length > 1 ? `${pname(a.plot_id)} +${ps.length - 1} แปลง` : pname(a.plot_id);
        if (iso > t0 && !seenB['f' + b]) { seenB['f' + b] = 1;
          add({ k: 'fut:' + b, ic: '📅', t: `งานลงวันข้างหน้า · ${nm}`, s: `${dShort(iso)} · ${det(a) || grpLabel(a)}`, x: 'งานที่ยังไม่ได้ทำไม่ควรลงเป็นงานจริง (สต็อก/ผังแปลงเปลี่ยนแล้ว) — ถ้าเป็นแผน ลบแล้วตั้งเป็นนัด/เตือนแทน ถ้าลงวันผิด ลากไปวันที่ทำจริง', iso, log: a }); }
        else if (on && iso <= isoAdd(t0, -DQ_LONG) && !seenB['o' + b]) { seenB['o' + b] = 1;
          const why = (gData.pendNotes || []).find(n => String(n.batch || '') === b);
          const whyDt = why && why.updated ? String(why.updated).split('/').slice(0, 2).join('/') : '';
          const whyLine = why && why.reason ? ` · 📝 ${why.reason}${whyDt ? ' · ' + whyDt : ''}` : '';
          add({ k: 'long:' + b, ic: '⏳', t: `กำลังทำ ${dayDiff(iso, t0)} วันแล้ว · ${nm}`, s: `เริ่ม ${dShort(iso)} · ${det(a) || grpLabel(a)}${whyLine}`, x: `ยังขึ้น "กำลังทำ" เกิน ${DQ_LONG} วัน — ลืมกดเสร็จไหม? ถ้าเสร็จแล้ว แตะงานในปฏิทินแล้วเปลี่ยนสถานะเป็นเสร็จแล้ว`, iso, log: a, batch: b, why: why || null }); } });
      // 5) ให้น้ำมันแล้วไม่มีงานฉีดของทีมนั้น (เครื่องสูบใช้ทุกทีม ไม่ตรวจ)
      try { fuelTeams().forEach(t => { if (t.team.length === 1 && t.team[0] === PUMP) return;
        t.gives.forEach(g => { if (!g.iso || g.iso < lo || g.iso > isoAdd(t0, -2)) return;
          const has = (gData.activities || []).some(a => a.activity_group === 'ฉีดยา' && (d => d >= isoAdd(g.iso, -2) && d <= isoAdd(g.iso, 3))(isoOf(a)) && logWho(a).some(n => t.team.includes(n)));
          if (!has) add({ k: 'fuel:' + g.ref, ic: '⛽', t: `ให้น้ำมันแต่ไม่มีงานฉีด · ${t.team.join(' + ')}`, s: `${dShort(g.iso)} · ${r1(g.qty)} ลิตร`,
            x: `ไม่มีงานฉีดยาของ ${t.team.join(' + ')} ช่วง ${dShort(isoAdd(g.iso, -2))}–${dShort(isoAdd(g.iso, 3))} — ลืมจดงานฉีด หรือใส่ชื่อทีมผิด? (น้ำมันคงเหลือจะคิดผิด)`, iso: g.iso }); }); }); } catch (e) {}
      // 6) สต็อกติดลบ
      (gData.inventory || []).forEach(i => { const q = num(String(i.stock).replace(/,/g, '')); if (!(q < 0)) return;
        add({ k: 'stk:' + i.name + '|' + q, ic: '📦', t: `สต็อกติดลบ · ${i.name}`, s: `เหลือ ${qtyTxt(q, i.unit)}`, x: 'ใช้มากกว่าที่ซื้อเข้า — ลืมจดซื้อ หรือจำนวนถัง/อัตราผิด ตรวจในหน้าสต็อก', stock: 1 }); });
      // 7) ดาวเทียมแห้งลง ไม่มีบันทึก (คิดสาเหตุใหม่ทุกครั้ง: จดเพิ่มแล้วหายเอง)
      try { const M = JSON.parse(localStorage.getItem('raioy_burnchk2') || '{}');
        Object.keys(M).forEach(pid => { const m = M[pid]; if (!m.B || m.B < lo || !(gData.plots || []).some(p => p.plot_id === pid)) return;
          if (!/ควรไปดูหน้างาน/.test(burnCause(pid, m.A, m.B))) return;
          add({ k: 'burn:' + pid + '|' + m.B, ic: '🛰️', t: `แห้งลงไม่มีบันทึก · ${pname(pid)}`, s: `~${r1(m.rai)} ไร่ · ภาพ ${dShort(m.A)} → ${dShort(m.B)}`,
            x: 'ดาวเทียมเห็นจุดที่เขียวกลายเป็นแห้ง แต่ไม่มีบันทึกไฟ/ฉีดยา/ตัดช่วงนั้น — ควรไปดูหน้างาน ถ้าเป็นไฟ จดความเสียหายที่หน้าแปลง', pid }); }); } catch (e) {}
      // 8) แชตเข้าใจผิด จดธรรมดาไว้ = ยังไม่ได้ลงงาน/สต็อก
      const TAGd = /^⚠️ แชตเข้าใจผิด/;
      (gData.assetLogs || []).forEach(l => { const iso = beToISO(String(l.timestamp || '').split(' ')[0]); if (iso && iso >= lo && TAGd.test(l.detail || ''))
        add({ k: 'plain:' + l.log_id, ic: '💬', iso, t: `แชตเข้าใจผิด · ประวัติรถ ${eqS(l.asset_name)}`, s: `${dShort(iso)} · ${String(l.detail).replace(/^⚠️[^·]*·\s*/, '').slice(0, 40)}`,
          x: 'จดเป็นบันทึกธรรมดาไว้ ยังไม่ได้ลงเป็นงาน/สต็อก — พิมพ์ส่งใหม่ในแชต หรือบอก Claude ให้แก้ แล้วลบบันทึกนี้' }); });
      (gData.plotPhotos || []).forEach(x => { const iso = beToISO(String(x.timestamp || '').split(' ')[0]); if (iso && iso >= lo && TAGd.test(x.note || ''))
        add({ k: 'plain:' + (x.photo_id || x.plot_id + iso), ic: '💬', iso, t: `แชตเข้าใจผิด · บันทึกแปลง ${pname(x.plot_id)}`, s: `${dShort(iso)} · ${String(x.note).replace(/^⚠️[^·]*·\s*/, '').slice(0, 40)}`,
          x: 'จดเป็นบันทึกธรรมดาไว้ ยังไม่ได้ลงเป็นงาน — พิมพ์ส่งใหม่ในแชต หรือบอก Claude ให้แก้' }); });
      (gData.notes || []).forEach(n => { const iso = beToISO(n.date); if (iso && iso >= lo && TAGd.test(n.text || ''))
        add({ k: 'plain:' + n.note_id, ic: '💬', iso, t: 'แชตเข้าใจผิด · บันทึกนอกไร่', s: `${dShort(iso)} · ${String(n.text).replace(/^⚠️[^·]*·\s*/, '').slice(0, 40)}`,
          x: 'จดเป็นบันทึกธรรมดาไว้ ยังไม่ได้ลงเป็นงาน — พิมพ์ส่งใหม่ในแชต หรือบอก Claude ให้แก้' }); });
      return out.sort((a, b) => (b.iso || '') < (a.iso || '') ? -1 : 1);
    }
    function dqHtml(head, L) {
      const what = 'บันทึกซ้ำ · งานค้างนาน · ลงวันข้างหน้า · น้ำมันไม่มีงานฉีด · สต็อกติดลบ · ดาวเทียมแห้งลงไม่มีบันทึก';
      if (!L.length) return head('ตรวจข้อมูล', '') + `<div class="td-card"><div class="td-4l"><div class="td-4l-k">ตรวจอัตโนมัติทุกครั้งที่เปิดหน้านี้</div>
        <div class="td-4l-h ok">✓ ไม่พบจุดผิด</div><div class="td-4l-b">ตรวจ ${DQ_DAYS} วันล่าสุดเรียบร้อย</div>
        <div class="td-4l-n">${what.split(' · ').map(w => `<span style="white-space:nowrap">${w}</span>`).join(' · ')}</div></div></div>`;
      return head('ตรวจข้อมูล', `<span style="color:#B45309;font-weight:700">ควรเช็ก ${L.length}</span>`) + `<div class="srow-box">${L.map(o => {
        const open = dqOpen === o.k, go = o.iso ? `<button type="button" class="bigbtn bigbtn-main" onclick="dqGo('${esc(qa(o.k))}')">ดูในปฏิทิน ${esc(dShort(o.iso))}</button>`
          : o.stock ? `<button type="button" class="bigbtn bigbtn-main" onclick="switchTab('stock')">ไปหน้าสต็อก</button>` : o.pid ? `<button type="button" class="bigbtn bigbtn-main" onclick="dqBurnMap('${qa(o.pid)}')">ดูจุดแห้งบนแผนที่</button>` : '';
        return `<div class="srow ${open ? 'open' : ''}" data-dq-k="${esc(o.k)}" style="background:#FFF4E0"><button type="button" class="srow-main" onclick="dqOpen=dqOpen==='${esc(qa(o.k))}'?'':'${esc(qa(o.k))}';render()">
          <span class="srow-l"><span class="srow-n">${o.ic} ${esc(o.t)}</span><span class="srow-s">${esc(o.s)}</span></span><span style="color:#6B736E">${open ? '▴' : '▾'}</span></button>
          ${open ? `<div class="srow-act"><div class="srow-s" style="padding:0 2px 8px;color:#1F2A23">${esc(o.x)}</div>${pendReasonBox(o)}<div class="pq-btns">${go}<button type="button" class="bigbtn bigbtn-out" onclick="dqDismiss('${esc(qa(o.k))}')">ถูกแล้ว ไม่ต้องเตือน</button></div></div>` : ''}</div>`;
      }).join('')}</div>`;
    }
    function pendReasonBox(o) {
      if (!o || !o.batch) return '';
      const b = esc(qa(o.batch)), cur = o.why && o.why.reason ? o.why.reason : '';
      const chips = ['ดินชื้น/แฉะ', 'รอรถไถ', 'รอคนงาน'].map(lbl =>
        `<button type="button" class="task-inline-btn${cur === lbl ? ' is-due' : ''}" style="min-height:44px" onclick="savePendReason('${b}','${esc(qa(lbl))}',this)">${lbl}</button>`
      ).join('');
      return `<div class="pend-box" data-pend-batch="${esc(o.batch)}" style="margin:8px 0;padding:8px;border-radius:10px;background:#fff;border:1px solid #E5E7EB">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${chips}</div>
        <div style="display:flex;gap:6px;align-items:center">
          <input type="text" class="pend-in" maxlength="80" value="${esc(cur)}" placeholder="พิมพ์เหตุผลเอง (ว่าง = ลบ)" aria-label="เหตุผลที่ยังค้าง" style="flex:1;min-width:0;min-height:44px;font-size:16px;border:1px solid var(--border);border-radius:10px;padding:0 10px;background:#fff;color:var(--ink)">
          <button type="button" class="task-inline-btn is-due" style="min-height:44px;white-space:nowrap" onclick="savePendReason('${b}',this.previousElementSibling.value,this)">บันทึกเหตุผล</button>
        </div>
      </div>`;
    }
    function savePendReason(batch, reason, btn) {
      const b = String(batch || '').trim();
      if (!b) return;
      const r = String(reason || '').trim().slice(0, 80);
      call('setPendReason', [b, r], res => {
        gData.pendNotes = (gData.pendNotes || []).filter(n => String(n.batch || '') !== b);
        if (res && res.reason) gData.pendNotes.push({ batch: b, reason: res.reason, updated: res.updated || isoToBE(todayISO()), by: '' });
        try { lsSet(DATA_STORE, JSON.stringify(gData)); } catch (e) {}
        render();
        if ($('td5Bd') && $('td5Bd').classList.contains('open')) td5Dq();
      }, btn);
    }
    function dqDismiss(k) {
      try { const M = dqOk(), lo = isoAdd(todayISO(), -90); Object.keys(M).forEach(x => { if (M[x] < lo) delete M[x]; }); M[k] = todayISO(); localStorage.setItem('raioy_dqok', JSON.stringify(M)); } catch (e) {}
      dqOpen = ''; render();
    }
    // 🛰️ แห้งลง → เปิดแผนที่ไร่ที่แปลงนั้น โหมด "แห้งลง" (ภาพจุดแห้งแบบในแผนที่) ไม่ใช่หน้าแปลงที่เป็นรายการงาน (19 พ.ย. ผู้ใช้: ดูแล้วไม่จบ)
    function dqBurnMap(pid) { dqOpen = ''; fmSatMode = 'b'; burnMin = false; fmSatWant = true; openFarmMap(pid); }
    function dqGo(k) { // เปิดวันนั้นในปฏิทิน + กางการ์ดแก้ไขของงานนั้น (กลุ่มเดียวกับที่ dayRowsHtml วาด)
      const o = dqItems().find(x => x.k === k); if (!o) return;
      calSel = o.iso; calYM = o.iso.slice(0, 7); calLogOpen = ''; calDel = '';
      if (o.log) { const det = a => a.activity_detail && a.activity_detail !== '-' ? a.activity_detail : '', key = a => grpLabel(a) + '|' + det(a) + '|' + logWho(a).join(' + ');
        const X = calIndex()[o.iso]; if (X) calLogOpen = X.logs.filter(a => key(a) === key(o.log)).map(l => l.log_id).join(','); ceRe = () => render(); }
      dqOpen = ''; render();
      requestAnimationFrame(() => requestAnimationFrame(() => { const el = document.querySelector('.cal-day') || document.querySelector('.cal-box'); if (el) el.scrollIntoView({ block: 'start' }); }));
    }

    // แท็บแปลง: บรรทัดเดียวต่อแปลง จัดกลุ่มตามสถานที่ (ผู้ใช้: ห้ามเรียงตามอายุ) แตะแล้วกางการ์ดเต็ม
    let plotOpen = '';
    const plotLoc = n => String(n || '').replace(/\s*\(.*\)\s*$/, '').replace(/\s*\d+$/, '').trim() || n;
    function tglPlot(id) { plotOpen = plotOpen === id ? '' : id; render(); uiSave(); }
    function plotRow(p, st, logs) {
      const kd = kindOf(st), open = plotOpen === p.plot_id;
      const pDays = calcDays(p.plant_date), wDays = calcDays(p.last_water_date);
      const isNew = p.cane_type === 'อ้อยใหม่';
      const sub = p.plot_name;
      const age = pDays === null ? (isNew ? 'ยังไม่ปลูก' : '') : `${Math.floor(pDays / 30)} ด.`;
      const wc = waterChip(p, st, pDays, wDays);
      const wTxt = !wc ? '' : wc.c === 'red' ? `<span style="color:#A3271B;font-weight:600">ขาดน้ำ ${wDays} วัน</span>`
        : wc.c === 'gray' ? (wDays !== null ? `น้ำ ${wDays} วันก่อน` : '') : `น้ำ ${wDays} วันก่อน`;
      const sand = (plotTags(p).includes(TAG_SAND) ? '<span class="prow-tag">ทราย</span>' : '') + (watchesOf(p.plot_id).length ? ' <span class="prow-watch">ฝากดู</span>' : '');
      const right = kd.k === 'normal' ? '' : `<span class="pill pill-${kd.k}">${kd.lbl}</span>`;
      return `<div class="srow ${kd.k === 'doing' ? 'prow-doing' : kd.k === 'urgent' ? 'srow-bad' : ''} ${open ? 'open' : ''}">
        <button type="button" class="srow-main" onclick="tglPlot('${p.plot_id}')">
          <span class="srow-l">
            <span class="srow-n">${esc(sub)} ${sand}</span>
            <span class="srow-s">${esc(p.area_rai)} ไร่ · <span class="${isNew ? 'prow-new' : 'prow-rat'}">${isNew ? 'อ้อยใหม่' : 'ตอ'}${age ? ' ' + age : ''}</span>${wTxt ? ' · ' + wTxt : ''}</span>
          </span>${right}
        </button>
        ${open ? plotQuick(p, st, logs) : ''}
      </div>`;
    }
    // กางสั้น ๆ: ตอนนี้/งานล่าสุด + ขั้นต่อไป + ปุ่ม (รายละเอียด/ประวัติอยู่ในหน้า ดูแปลง)
    function plotQuick(p, st, logs) {
      const note = (p.status_note && p.status_note !== 'nan' && p.status_note !== '-') ? plain(p.status_note.replace('[กำลังทำ]', '')) : '';
      const next = st.isOngoing ? 'ทำให้จบ แล้วกด "งานเสร็จ"' : plain(st.next);
      const pn = qa(p.plot_name);
      return `<div class="srow-act">
        ${note ? `<div class="pq-line"><span class="pq-k">${st.isOngoing ? 'กำลังทำ' : 'ล่าสุด'}</span>${esc(note)}</div>` : ''}
        ${watchesOf(p.plot_id).map(w => `<div class="pq-line"><span class="pq-k" style="color:#5A2E8F">ฝากดู</span>${esc(w.reason)}${w.note ? ' · ' + esc(w.note) : ''}</div>`).join('')}
        <div class="pq-line"><span class="pq-k">ต่อไป</span>${esc(next)}</div>
        <div class="pq-btns">
          ${st.isOngoing ? `<button type="button" class="bigbtn bigbtn-main flex-fill" onclick="openAct('${p.plot_id}','${pn}','finish')">${ICON_CHECK}งานเสร็จ</button>` : ''}
          <button type="button" class="bigbtn ${st.isOngoing ? 'bigbtn-out' : 'bigbtn-main'} flex-fill" onclick="openAct('${p.plot_id}','${pn}','new')">+ บันทึกงาน</button>
          <button type="button" class="bigbtn bigbtn-out flex-fill" onclick="openDossier('${p.plot_id}')">ดูแปลง</button>
        </div>
        <button type="button" class="wbtn mt-2" onclick="openWatch('${p.plot_id}')">+ ฝากดูแปลงนี้</button></div>`;
    }

    function plotListHtml(list, logsBy) {
      const groups = [], idx = {};
      list.forEach(r => { const l = plotLoc(r.p.plot_name); if (!(l in idx)) { idx[l] = groups.length; groups.push({ l, rows: [] }); } groups[idx[l]].rows.push(r); });
      const all = curFil === 'ALL';
      return (all ? '<div class="srow-h" style="margin-top:12px">แตะพื้นที่เพื่อดูแปลงข้างใน</div>' : '') + groups.map(g => {
        const rai = g.rows.reduce((t, r) => t + num(r.p.area_rai), 0);
        const open = !all || grpOpen.includes(g.l) || g.rows.some(r => r.p.plot_id === plotOpen);
        const nU = g.rows.filter(r => r.st.isUrg && !r.st.isOngoing).length, nD = g.rows.filter(r => r.st.isOngoing).length;
        const nS = satInfo ? g.rows.filter(r => { const x = satInfo.items.find(i => i.key === 'plot|' + r.p.plot_id); return x && x.st === 'bad'; }).length : 0;
        const ages = {}; g.rows.forEach(({ p }) => { const d = calcDays(p.plant_date), t = p.cane_type === 'อ้อยใหม่' ? 'อ้อยใหม่' : 'ตอ'; if (d !== null) (ages[t] = ages[t] || []).push(Math.floor(d / 30)); });
        const ageTxt = Object.keys(ages).map(t => { const a = ages[t], lo = Math.min(...a), hi = Math.max(...a); return `${t} ${lo === hi ? lo : lo + '–' + hi} ด.`; }).join(' · ');
        const pills = (nU ? `<span class="pill pill-urgent">ถึงคิว ${nU}</span>` : '') + (nD ? `<span class="st-pill doing">⏳ กำลังทำ ${nD}</span>` : '') + (nS ? `<span class="gpill">🛰️ ควรดู ${nS}</span>` : '');
        const hd = `<button type="button" class="ghd${open ? ' open' : ''}${nU || nS ? ' warn' : ''}" onclick="tglGrp('${qa(g.l)}')"><span class="gl"><b>${esc(g.l)}</b><span>${g.rows.length} แปลง · ${Math.round(rai * 10) / 10} ไร่${ageTxt ? ' · ' + ageTxt : ''}</span>${pills ? `<span class="gps">${pills}</span>` : ''}</span><span class="gch">${open ? '⌃' : '⌄'}</span></button>`;
        return `<div class="gbox${open ? ' open' : ''}">${hd}${open ? `<div class="gin">${g.rows.map(({ p, st }) => plotRow(p, st, logsBy[p.plot_id] || [])).join('')}</div>` : ''}</div>`;
      }).join('');
    }
    var grpOpen = (() => { try { return JSON.parse(localStorage.getItem('raioy_grpOpen') || '[]'); } catch (e) { return []; } })();
    function tglGrp(l) {
      grpOpen = grpOpen.includes(l) ? grpOpen.filter(x => x !== l) : grpOpen.concat(l);
      if (!grpOpen.includes(l) && gData.plots.some(p => p.plot_id === plotOpen && plotLoc(p.plot_name) === l)) plotOpen = '';
      try { localStorage.setItem('raioy_grpOpen', JSON.stringify(grpOpen)); } catch (e) {}
      render();
    }

    function render() {
      let chkHtml = '', totRai = 0, nUrg = 0, nDoing = 0, nNoWater = 0;
      const logsBy = {};
      gData.activities.forEach(a => { (logsBy[a.plot_id] = logsBy[a.plot_id] || []).push(a); });
      const rows = gData.plots.map(p => ({ p, st: analyze(p) }));

      rows.forEach(({ p, st }) => {
        totRai += parseFloat(p.area_rai || 0);
        if (st.isOngoing) nDoing++; else if (st.isUrg) nUrg++;
        if (!st.isHarvested && calcDays(p.last_water_date) === null && !(p.cane_type === 'อ้อยใหม่' && calcDays(p.plant_date) === null)) nNoWater++;
      });

      let list = rows.filter(({ p, st }) => {
        if (curTab === 'urgent') return st.isUrg;
        if (curFil === 'ALL') return true;
        if (curFil === 'กำลังทำ') return st.isOngoing;
        if (curFil === 'ตัดอ้อย') return st.isHarvested || (p.status_note || '').includes('ตัดอ้อย');
        if (curFil === 'อ้อยใหม่' || curFil === 'อ้อยตอ') return p.cane_type === curFil;
        return p.plot_name.includes(curFil);
      });
      if (curTab === 'urgent') list.sort((a, b) => (a.st.isOngoing ? 1 : 0) - (b.st.isOngoing ? 1 : 0));

      let html = curTab === 'all' ? (PLOTS_V ? pl5Html(rows) /* หน้าแปลง v5 */ : farmBtnHtml() + plotListHtml(list, logsBy)) : todayHtml(rows, logsBy);
      if (!html) html = '<div class="empty"><b>ไม่มีแปลงในหมวดนี้</b>ลองเลือกหมวดอื่น</div>';

      chkHtml = rainListHtml();

      $('plot-list').innerHTML = html; $('plot-list').classList.toggle('tdA', curTab === 'urgent' && !!HOME_V); $('plot-list').classList.toggle('td5', (curTab === 'urgent' && HOME_V === '5') || (curTab === 'all' && !!PLOTS_V)); $('plot-list').classList.toggle('pl5', curTab === 'all' && !!PLOTS_V); document.body.classList.toggle('tdA-on', curTab === 'urgent'); // หน้าวันนี้แบบ A (Gemini 24 พ.ย. 69)
      $('chk-list').innerHTML = chkHtml; rainSync();
      const total = nUrg + nDoing + (gData.watches || []).length + (gData.reminders || []).filter(r => { const d = beToISO(r.date); return r.status !== 'done' && d && d <= todayISO() && dayDiff(d, todayISO()) <= 30; }).length; // นับนัดด้วย ให้ตรงกับหัว "ต้องทำวันนี้"
      $('u-cnt').innerText = total; $('u-cnt').style.display = total ? 'inline-flex' : 'none';
      $('t-urg').innerText = nUrg; $('t-doing').innerText = nDoing;
      const none = !nUrg && !nDoing, hideT = curTab === 'urgent' || curTab === 'log' || (curTab === 'all' && !!PLOTS_V); $('tiles').dataset.none = none ? '1' : '';
      $('tiles').style.display = hideT || none ? 'none' : ''; $('t-none').style.display = !hideT && none ? '' : 'none';
      $('sub-info').innerText = `${totRai} ไร่`;
      const n = new Date();
      $('hd-date').innerText = `${gData.plots.length} แปลง · ${TH_DAY[n.getDay()]} ${n.getDate()} ${TH_MON[n.getMonth()]} ${String(n.getFullYear() + 543).slice(2)}`;
      let nSec = list.length;
      if (curTab === 'urgent') { const ids = new Set(list.map(r => r.p.plot_id)); try { nearCutList().forEach(r => ids.add(r.p.plot_id)); } catch (e) {} nSec = ids.size; }
      $('sec-sub').innerText = (curTab === 'urgent' && HOME_V) || (curTab === 'all' && PLOTS_V) ? '' : `${nSec} แปลง`; // v5: จำนวนแปลงอยู่ในแถบสรุปแล้ว
      $('notice-box').innerHTML = (curTab === 'urgent' && nNoWater)
        ? `<div class="notice">มี <b>${nNoWater} แปลง</b> ที่ยังไม่มีวันให้น้ำล่าสุด ระบบจึงยังเตือนคิวน้ำ/คิวฉีดยาของแปลงเหล่านี้ไม่ได้ <button type="button" class="linkbtn" style="padding:0;min-height:0" onclick="switchTab('all')">ไปดูแปลงทั้งหมด</button></div>`
        : '';

      $('table-view').innerHTML = tb6Html(rows); $('table-view').className = 'v6';
      hdS(curTab);
      if (curTab === 'log' && pkTask) renderPick();
    }

    // ===== ก้อน 6 ตารางสรุปทุกแปลง (แบบ table-v1 · 24 พ.ย. 69): หัวติดบน + ชื่อแปลงติดซ้าย + แบ่งพื้นที่ · แตะแถว = หน้าแปลง =====
    var tb6Fil = 'all';
    function tb6Work(note) {
      note = String(note || '').replace(/^nan$/, '');
      if (!note) return '<span class="st-pill">–</span>';
      const doing = /\[กำลังทำ\]/.test(note), m = note.replace(/\[กำลังทำ\]|✅|⏳/g, '').trim(), g = (m.match(/^[^(|\[]+?(?=\s*\(|\s+เสร็จ|\s*\||\s*\[|$)/) || [m])[0].trim();
      const d = (note.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/) || []), tk = (note.match(/\[(\d+(?:\.\d+)?)\s*ถัง\]/) || [])[1];
      const cls = doing ? 'doing' : /ฝน|น้ำ/.test(g) ? 'water' : /ฉีด|ยา/.test(g) ? 'spray' : '';
      const tag = doing ? 'กำลัง' + g.replace(/^กำลัง/, '') : g + (tk ? ` ${tk} ถัง` : '');
      const dt = d[1] ? `${doing ? 'เริ่ม ' : ''}${+d[1]} ${TH_MON[+d[2] - 1]}` : '';
      return `<span class="st-pill ${cls}">${esc(tag.slice(0, 22))}</span>${dt ? `<span class="tb6-d">${dt}</span>` : ''}`;
    }
    function tb6Next(st) {
      const k = pl5St(st), t = plain(st.next || '').replace(/!+/g, '').trim();
      if (k === 'doing') return '<span class="st-pill doing">⏳ กำลังทำ</span>';
      if (/ช่วงใกล้ตัด/.test(t)) return '<span class="st-pill">งดน้ำก่อนตัด</span>';
      return `<span class="st-pill${k === 'due' ? ' due' : ''}">${esc(t.replace(/^ถึงคิว:?\s*/, k === 'due' ? 'ถึงคิว ' : '').slice(0, 30) || '–')}</span>`;
    }
    function tb6Html(rows) {
      const ok = r => tb6Fil === 'all' || (tb6Fil === 'doing' ? pl5St(r.st) === 'doing' : tb6Fil === 'due' ? pl5St(r.st) === 'due' : r.p.cane_type === 'อ้อยตอ');
      const cnt = f => rows.filter(r => f === 'all' || (f === 'ratoon' ? r.p.cane_type === 'อ้อยตอ' : pl5St(r.st) === f)).length;
      const seg = (f, t) => `<button type="button" class="seg-btn${tb6Fil === f ? ' active' : ''}" onclick="tb6Fil='${f}';render()">${t} <span class="seg-cnt">${cnt(f)}</span></button>`;
      const groups = [], idx = {};
      rows.filter(ok).forEach(r => { const l = plotLoc(r.p.plot_name); if (!(l in idx)) { idx[l] = groups.length; groups.push({ l, rows: [] }); } groups[idx[l]].rows.push(r); });
      let b = '';
      groups.forEach(g => {
        const rai = g.rows.reduce((t, r) => t + num(r.p.area_rai), 0);
        b += `<tr class="zg"><td class="c1">${esc(g.l)} · ${r1(rai)} ไร่</td><td colspan="4" style="color:var(--ink-3);font-weight:500">${g.rows.length} แปลง</td></tr>`;
        g.rows.forEach(({ p, st }) => {
          const k = pl5St(st), w = String(p.last_water_date || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
          b += `<tr class="dr${k === 'doing' ? ' is-doing' : k === 'due' ? ' is-due' : ''}" onclick="openDossier('${p.plot_id}')"><td class="c1"><div class="tb6-n">${esc(p.plot_name)}</div><div class="tb6-m"><span>${p.plot_id}</span><span class="crop-mini${p.cane_type === 'อ้อยใหม่' ? ' is-new' : ''}">${esc(p.cane_type || '')}</span></div></td>
            <td style="text-align:right;font-weight:700">${r1(num(p.area_rai))}</td><td style="color:var(--ink-2)">${w ? `${w[1].padStart(2, '0')}/${w[2].padStart(2, '0')}/${w[3].slice(2)}` : '–'}</td><td>${tb6Work(p.status_note)}</td><td>${tb6Next(st)}</td></tr>`;
        });
      });
      if (!b) b = '<tr><td class="c1" style="padding:16px 10px;color:var(--ink-3)">ไม่มีแปลงในหมวดนี้</td><td colspan="4"></td></tr>';
      return `<div class="seg-bar">${seg('all', 'ทั้งหมด')}${seg('doing', 'กำลังทำ')}${seg('due', 'ถึงคิว')}${seg('ratoon', 'อ้อยตอ')}</div>
        <div class="tb6-hint"><button type="button" class="tb6-bk" onclick="switchTab('all')">‹ แบบการ์ด</button><span>แตะแถว = หน้าแปลง</span><b>เลื่อนซ้าย-ขวาดูเพิ่ม →</b></div>
        <div class="tb6-card"><div class="tb6-scroll"><table class="tb6"><thead><tr><th class="c1">แปลง (รหัส · ประเภท)</th><th style="text-align:right">ไร่</th><th>น้ำล่าสุด</th><th>งานล่าสุด</th><th>ต้องทำอะไรต่อ</th></tr></thead><tbody>${b}</tbody></table></div></div>`;
    }
    // หัวแท็บเตี้ย: ทุกแท็บยกเว้นวันนี้ (kicker = แปลง · ไร่ · วันที่ / ชื่อหน้า)
    function hdS(t) {
      const on = true; document.body.classList.toggle('tabS', on); // 24 พ.ย. 69 ผู้ใช้: หัววันนี้กับแปลงไม่เท่ากัน → หัวเตี้ยทุกแท็บ
      document.body.classList.toggle('tabLog', t === 'log'); document.body.classList.toggle('logChat', t === 'log' && logMode === 'chat'); if ($('hdBkIn')) $('hdBkIn').max = todayISO();
      const add = document.querySelector('.hd-addt'); if (add) add.textContent = on ? '+ จด' : '+';
      if (!on || typeof gData === 'undefined' || !gData || !gData.plots) return;
      const n = new Date(), rai = gData.plots.reduce((t, p) => t + num(p.area_rai), 0);
      const T = { urgent: 'วันนี้', all: 'แปลงทั้งหมด', table: 'ตารางสรุปทุกแปลง', log: 'บันทึกงาน', fleet: 'รถ / คน / ปั๊ม', stock: 'สต็อก & ค่าใช้จ่าย' };
      $('hd-st').innerText = T[t] || '';
      $('hd-sk').innerText = `${gData.plots.length} แปลง · ${r1(rai)} ไร่ · ${TH_DAY[n.getDay()]} ${n.getDate()} ${TH_MON[n.getMonth()]} ${String(n.getFullYear() + 543).slice(2)}`;
    }
    function hdBkSet(inp) { const v = inp.value; if (!v) return; if (v > todayISO()) { inp.value = ''; return alert('เลือกวันที่ผ่านมาแล้ว (วันข้างหน้าใช้ "+ นัด/เตือน" ในปฏิทิน)'); } chatDate = v === todayISO() ? '' : v; chatRemId = ''; chatPvRender(); inp.value = ''; }
    function switchTab(t, keep) {
      if (t !== 'urgent' && td5Undo && !td5Undo.committed) td5FlushUndo(true);
      document.body.classList.toggle('tdA-on', t === 'urgent'); // หัว/ขอบมนแบบ A เฉพาะหน้าวันนี้
      if (t !== curTab) {
        const st = (new Error().stack || '').split('\n').slice(2, 4).map(x => x.trim().replace(/^at /, '').replace(/\(.*\)|@.*$/, '').trim()).filter(Boolean).join(' < ');
        dbg(`หน้า ${curTab} → ${t} (${st || '?'})`);
      }
      curTab = t;
      document.querySelectorAll('#mainTab .tab-btn').forEach(e => e.classList.toggle('active', e.dataset.tab === t || (t === 'table' && e.dataset.tab === 'all')));
      const plotTab = t === 'all' || t === 'urgent';
      $('plot-list').style.display = plotTab ? 'block' : 'none';
      $('filter-sec').style.setProperty('display', t === 'all' && !PLOTS_V ? 'flex' : 'none', 'important');
      $('fleet-view').style.display = t === 'fleet' ? 'block' : 'none';
      $('log-view').style.display = t === 'log' ? 'block' : 'none';
      { const hide = t === 'urgent' || t === 'log' || (t === 'all' && !!PLOTS_V), none = $('tiles').dataset.none === '1';
        $('tiles').style.display = hide || none ? 'none' : ''; $('t-none').style.display = !hide && none ? '' : 'none'; }
      if (t === 'log') { logMode = 'pick'; logModeApply(); if (!pkTask) pickStage('task'); else renderPick(); }
      $('stock-view').style.display = t === 'stock' ? 'block' : 'none';
      $('table-view').style.display = t === 'table' ? 'block' : 'none';
      $('notice-box').style.display = t === 'urgent' ? 'block' : 'none';
      const titles = { urgent: 'วันนี้ต้องดูแปลงไหน', all: 'แปลงทั้งหมด', fleet: 'รถ / คน / ปั๊ม', stock: 'สต็อก & ค่าใช้จ่าย', log: 'บันทึกงาน', table: 'ตารางสรุปทุกแปลง' };
      $('sec-title').innerText = t === 'urgent' && HOME_V ? 'วันนี้' /* วันที่อยู่บนหัวแล้ว (24 พ.ย. 69) */ : titles[t] || '';
      document.querySelector('.sec-hd').style.display = t === 'log' && logMode === 'chat' ? 'none' : '';
      $('sec-sub').innerHTML = t === 'all' ? '<button type="button" class="linkbtn" style="padding:0;min-height:0" onclick="switchTab(\'table\')">ดูแบบตาราง</button>' : '';
      if (plotTab) render();
      if (t === 'all') $('sec-sub').innerHTML = '<button type="button" class="linkbtn" style="padding:0;min-height:0" onclick="switchTab(\'table\')">ดูแบบตาราง</button>';
      hdS(t);
      if (!keep) $('app').scrollTo(0, 0);
      if (uiRestored) uiSave();
    }

    function goDoing() {
      curFil = 'กำลังทำ';
      document.querySelectorAll('.filter-chip').forEach(e => e.classList.toggle('active', e.dataset.f === 'กำลังทำ'));
      switchTab('all');
    }

    // ================= V8: เปิดแอป / จำข้อมูลในเครื่อง =================
    function readCache() { try { return JSON.parse(lsGet(DATA_STORE) || 'null'); } catch (e) { return null; } }
    // dataVer: เพิ่มทุกครั้งที่ได้ข้อมูลใหม่จากหลังบ้าน (ทุกที่เรียก saveCache) · รีวิวก้อน 2: loadFresh ที่ส่งไปก่อนบันทึกแต่ตอบทีหลัง ห้ามเอาข้อมูลเก่าทับ
    let dataVer = 0, lfBusy = false;
    function saveCache(d) { dataVer++; lsSet(DATA_STORE, JSON.stringify({ t: Date.now(), d: d })); setNet(''); }
    function hhmm(ts) { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    function whenTxt(ts) { const d = new Date(ts); return d.toDateString() === new Date().toDateString() ? hhmm(ts) + ' น.' : `${d.getDate()} ${TH_MON[d.getMonth()]} ${hhmm(ts)} น.`; }
    function setNet(html) { const n = $('net'); if (!n) return; n.innerHTML = html; n.style.display = html ? 'flex' : 'none'; }
    function loadFresh(hasCache) {
      if (lfBusy) return; lfBusy = true; // กดลองใหม่ซ้ำระหว่างโหลด = ไม่ยิงซ้ำ
      if (hasCache) setNet('<span>กำลังอัปเดตข้อมูลล่าสุด…</span>');
      else bootMsg('กำลังโหลดข้อมูลไร่…');
      const v0 = dataVer; let again = false;
      callApi('getInitialData', []).then(d => {
        try { sessionStorage.removeItem('raioy_key_try'); } catch (e) {}
        hideBoot(); if (dataVer === v0) init(d); else again = true; // ระหว่างโหลดมีข้อมูลใหม่กว่ามาแล้ว (เพิ่งบันทึก) = ทิ้งรอบนี้ แล้วโหลดใหม่อีกรอบ
      }).catch(e => {
        if (e.auth) return;
        if (hasCache) {
          const c = readCache();
          setNet(`<span>เน็ตไม่ดี · แสดงข้อมูลเมื่อ ${c ? whenTxt(c.t) : '-'}</span><button type="button" onclick="this.disabled=true;loadFresh(true)">ลองใหม่</button>`);
        } else bootMsg('โหลดไม่สำเร็จ', e.message, true);
      }).finally(() => { lfBusy = false; if (again) loadFresh(true); });
    }
    function startApp() {
      const c = readCache();
      let ok = false;
      if (c && c.d) {
        try { hideBoot(); init(c.d, true); ok = true; }
        catch (e) { // รีวิวก้อน 2: ข้อมูลที่จำไว้เสีย = เดิมค้างหน้าว่างจนล้างแคช Safari → ลบทิ้งแล้วโหลดใหม่
          dbg('ข้อมูลในเครื่องเสีย ลบแล้วโหลดใหม่: ' + e.message);
          try { localStorage.removeItem(DATA_STORE); } catch (x) {}
          gData = { plots: [], activities: [], options: {}, assets: [], assetLogs: [], inventory: [], stockLogs: [], settings: {} };
        }
      }
      loadFresh(ok);
    }

    // ================= แฟ้มข้อมูลแปลง =================
    // งานรถไถ: อ้อยใหม่ ริปเปอร์ → ผาน 3 → ผาน 7 → ชักร่อง · อ้อยตอ ลงเหล็กระหว่างแถว = ครูดร่อง (ของเก่าลงไว้ว่า "ริปเปอร์ / ครูดร่อง" แยกตามชนิดอ้อย)
    // บันทึกรายวันติดกัน (ห่าง ≤ 2 วัน ส่วนท้ายเหมือนกัน) → ช่วงเดียว "19/01–20/01/2569 (รถ)" (ลงย้อนหลังจากสมุดเป็นรายวัน)
    function dRange(a) {
      const P = a.map(v => { const m = String(v).match(/^(\d\d)\/(\d\d)\/(\d{4})(.*)$/); return m ? { v, t: new Date(+m[3] - 543, +m[2] - 1, +m[1]).getTime(), dm: m[1] + '/' + m[2], rest: m[4] } : { v }; });
      const out = []; let g = null;
      P.forEach(x => { if (g && x.t && g.b.t && x.rest === g.a.rest && x.t - g.b.t > 0 && x.t - g.b.t <= 2 * 864e5) g.b = x; else { if (g) out.push(g); g = { a: x, b: x }; } });
      if (g) out.push(g);
      return out.map(g => g.a === g.b || !g.a.t ? g.a.v : `${g.a.dm}–${g.b.v}`);
    }
    const TRAC_LBL = { 'ริปเปอร์': 'ริปเปอร์', 'ผาน 3': 'ผาน 3', 'ผาน 4': 'ผาน 4 (ไถดะ / แปร)', 'ผาน 7': 'ผาน 7 (รื้อตอ)', 'ไถ': 'ไถ (ไม่ระบุผาน)', 'ชักร่อง': 'ชักร่อง / ทอยปลูก', 'ครูดร่อง': 'ครูดร่อง (ระหว่างแถว)', 'อุ้มร่อง': 'อุ้มร่อง' };
    function tracKind(d, type) {
      d = String(d || '');
      if (/ริปเปอร์/.test(d) && /ครูด/.test(d)) return type === 'อ้อยตอ' ? 'ครูดร่อง' : 'ริปเปอร์';
      if (/ครูด/.test(d)) return 'ครูดร่อง';
      if (/ริปเปอร์/.test(d)) return 'ริปเปอร์';
      if (/ผาน\s*(4|สี่)/.test(d)) return 'ผาน 4';
      if (/ผาน\s*(3|สาม)|ไถดะ/.test(d)) return 'ผาน 3';
      if (/ผาน\s*(7|เจ็ด)|ไถแปร/.test(d)) return 'ผาน 7';
      if (/ทอย/.test(d)) return 'ปลูก';
      if (/ชักร่อง/.test(d)) return 'ชักร่อง';
      if (/ปลูก/.test(d)) return 'ปลูก';
      if (/อุ้มร่อง/.test(d)) return 'อุ้มร่อง';
      if (/ฝังปุ๋ย/.test(d)) return 'ฝังปุ๋ย';
      if (/ไถ|ผาน/.test(d)) return 'ไถ';
      return '';
    }
    // ===== 🔬 วิเคราะห์แปลงนี้ (22 พ.ย. 69): น้ำในดิน (ET) · ความเขียวเทียบแปลงอายุใกล้กัน (ดัชนีผลผลิต) · โซนอ่อนประจำ · ปุ๋ยรายแปลง =====
    const wzMemo = {};
    function weakZone(pid, cb) {
      if (wzMemo[pid] !== undefined) return cb(wzMemo[pid]);
      callApi('getWeakZones', [[pid]]).then(r => wzProc(pid, (r || {})[pid] || '', cb)).catch(() => cb(null));
    }
    // ภาพเทา (ค่า = NDVI เฉลี่ย 240 วัน) → ตัดขอบแปลง ~1 ช่องดาวเทียม (ขอบปนถนน/คันนา ทำให้ดูอ่อนเกินจริง) → เทียบค่าเฉลี่ยของแปลงเอง → ระบายสี
    function wzProc(pid, src, cb) {
      if (!src) { wzMemo[pid] = null; return cb(null); }
      const im = new Image(); im.onload = () => {
        try {
          const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H;
          const g = c.getContext('2d'); g.drawImage(im, 0, 0); const id = g.getImageData(0, 0, W, H), d = id.data;
          let m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = d[i * 4 + 3] > 200 ? 1 : 0;
          const R = Math.max(2, Math.round(Math.min(W, H) / 25));
          let e = m; for (let k = 0; k < R; k++) { const n = new Uint8Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; n[i] = e[i] && e[i - 1] && e[i + 1] && e[i - W] && e[i + W] ? 1 : 0; } e = n; }
          let s = 0, n = 0; for (let i = 0; i < W * H; i++) if (e[i]) { s += d[i * 4] / 255; n++; }
          if (n < 30) { wzMemo[pid] = null; return cb(null); }
          const pl = (gData.plots || []).find(q => q.plot_id === pid), ppts = pl ? pPath(pl.boundary) : [], olds = (gData.damages || []).filter(x => x.plot_id === pid && x.type === 'อ้อยเก่าค้าง').map(x => pPath(x.boundary)).filter(a => a.length >= 3);
          if (olds.length && ppts.length >= 3) { // ตัดพื้นที่อ้อยเก่าค้างออก (ไม่นับทั้งค่าเฉลี่ยและโซนอ่อน)
            const la = ppts.map(q => q[0]), lo = ppts.map(q => q[1]), N = Math.max(...la), S0 = Math.min(...la), Wl = Math.min(...lo), E0 = Math.max(...lo);
            const inP = (pt, poly) => { let c = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [ya, xa] = poly[a], [yb, xb] = poly[b]; if ((ya > pt[0]) !== (yb > pt[0]) && pt[1] < (xb - xa) * (pt[0] - ya) / (yb - ya) + xa) c = !c; } return c; };
            s = 0; n = 0;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!m[i]) continue; const ll = [N - (y + 0.5) / H * (N - S0), Wl + (x + 0.5) / W * (E0 - Wl)]; if (olds.some(o => inP(ll, o))) { e[i] = 0; m[i] = 2; } else if (e[i]) { s += d[i * 4] / 255; n++; } }
            if (n < 30) { wzMemo[pid] = null; return cb(null); }
          }
          const mean = s / n; let w1 = 0, w2 = 0;
          for (let i = 0; i < W * H; i++) {
            const o = i * 4; if (!m[i]) { d[o + 3] = 0; continue; }
            const v = d[o] / 255 - mean;
            if (m[i] === 2) { d[o] = 214; d[o + 1] = 196; d[o + 2] = 140; d[o + 3] = 255; continue; } // อ้อยเก่าค้าง
            if (!e[i]) { d[o] = 230; d[o + 1] = 228; d[o + 2] = 215; d[o + 3] = 255; continue; }
            if (v <= -0.08) { w2++; d[o] = 200; d[o + 1] = 40; d[o + 2] = 30; } else if (v <= -0.04) { w1++; d[o] = 245; d[o + 1] = 140; d[o + 2] = 50; }
            else if (v >= 0.04) { d[o] = 46; d[o + 1] = 140; d[o + 2] = 56; } else { d[o] = 237; d[o + 1] = 230; d[o + 2] = 184; }
            d[o + 3] = 255;
          }
          g.putImageData(id, 0, 0);
          const p = (gData.plots || []).find(q => q.plot_id === pid), rai = num(p && p.area_rai);
          wzMemo[pid] = { img: c.toDataURL(), mean, pct: (w1 + w2) / n, pct2: w2 / n, rai: rai * (w1 + w2) / n };
        } catch (er) { wzMemo[pid] = null; }
        cb(wzMemo[pid]);
      };
      im.onerror = () => { wzMemo[pid] = null; cb(null); }; im.src = src;
    }
    function plotStart(p) { let st = ''; try { const i = flInfo(p); if (i && i.start && !i.pre) st = i.start; } catch (e) {} return st || beToISO(p.plant_date) || ''; }
    // ความเขียวเฉลี่ยตั้งแต่เริ่มฤดู (ภาพใส) เทียบแปลงประเภทเดียวกันที่อายุใกล้กัน (±45 วัน) — ใช้เป็นดัชนีผลผลิตจนกว่าจะมีตันจริงพอทำโมเดล
    function plotGreen(p) {
      if (!satInfo) return null;
      const one = q => { const x = satInfo.items.find(i => i.id === q.plot_id && !i.land), st = plotStart(q); if (!x || !st) return null;
        const g = x.good.filter(o => o.d >= st); if (g.length < 3) return null;
        return { mean: g.reduce((a, o) => a + o.ndvi, 0) / g.length, last: g[g.length - 1].ndvi, age: dayDiff(st, todayISO()), n: g.length }; };
      const me = one(p); if (!me) return null;
      const peers = (gData.plots || []).filter(q => q.plot_id !== p.plot_id && satType(q) === satType(p)).map(q => ({ q, r: one(q) })).filter(o => o.r && Math.abs(o.r.age - me.age) <= 45);
      if (peers.length < 2) return { me, peers: [], rank: null };
      const arr = peers.map(o => o.r.mean).concat(me.mean).sort((a, b) => b - a);
      return { me, peers, rank: arr.indexOf(me.mean) + 1, of: arr.length, med: satMed(peers.map(o => o.r.mean)) };
    }
    // ใบเข้มพอไหม (22 พ.ย. 69): NDRE (red-edge ไวกับคลอโรฟิลล์) คู่ NDVI (ปริมาณใบ) เทียบแปลงประเภทเดียวกันอายุใกล้กัน "ภาพวันเดียวกัน"
    function plotLeaf(p) {
      if (!satInfo) return null;
      const x = satInfo.items.find(i => i.id === p.plot_id && !i.land); if (!x || !x.last || x.last.ndre == null) return null;
      const d = x.last.d, st = plotStart(p), age = st ? dayDiff(st, d) : null; if (age === null) return null;
      const peers = (gData.plots || []).filter(q => q.plot_id !== p.plot_id && satType(q) === satType(p)).map(q => { const o = satInfo.items.find(i => i.id === q.plot_id && !i.land), s2 = plotStart(q), g = o && o.good.find(v => v.d === d);
        return g && g.ndre != null && s2 && Math.abs(dayDiff(s2, d) - age) <= 60 ? g : null; }).filter(Boolean);
      if (peers.length < 2) return { d, age, few: true };
      // NDRE ขึ้นลงตามปริมาณใบด้วย (ค่าดิบ = ซ้ำกับ NDVI) → หา "ใบเข้มกว่า/ซีดกว่าที่ควรเป็นเมื่อใบเท่านี้": เส้นตรง NDRE~NDVI ของทุกแปลงภาพวันเดียวกัน แล้วดูส่วนเกิน
      const all = satInfo.items.filter(o => !o.land).map(o => o.good.find(v => v.d === d)).filter(g => g && g.ndre != null);
      const mx = all.reduce((a, g) => a + g.ndvi, 0) / all.length, my = all.reduce((a, g) => a + g.ndre, 0) / all.length;
      const sxx = all.reduce((a, g) => a + (g.ndvi - mx) ** 2, 0), b = sxx ? all.reduce((a, g) => a + (g.ndvi - mx) * (g.ndre - my), 0) / sxx : 0;
      const dN = x.last.ndvi - satMed(peers.map(g => g.ndvi)), dR = all.length >= 6 ? x.last.ndre - (my + b * (x.last.ndvi - mx)) : 0;
      const lowN = dN <= -0.03, lowR = dR <= -0.025, late = age >= 300 || (() => { try { return isNearHarvest(p, calcDays(p.plant_date)); } catch (e) { return false; } })();
      const k = late ? 'late' : lowN && lowR ? 'nfert' : lowN ? 'other' : lowR ? 'fade' : 'ok';
      return { d, age, n: peers.length, ndre: x.last.ndre, dN, dR, k };
    }
    function plotFert(p) { // กระสอบ/ไร่ ตั้งแต่เริ่มฤดู เทียบเฉลี่ยทั้งไร่ (แปลงประเภทเดียวกัน)
      const per = q => { const st = plotStart(q), rai = num(q.area_rai); if (!rai) return null; let b = 0, k = 0;
        (gData.activities || []).forEach(a => { if (a.plot_id !== q.plot_id) return; const fz = a.activity_group === 'รถไถเตรียมดิน/บำรุง' && /ฝังปุ๋ย/.test(a.activity_detail || ''); if (!fz && (a.activity_group !== 'ใส่ปุ๋ย' || /ถาก|ซ่อม|ตัดพันธุ์|ขุด|ปลูกอ้อย/.test(a.activity_detail || ''))) return; // ฝังปุ๋ยด้วยรถไถก็นับ
          const iso = beToISO(String(a.timestamp || '').split(' ')[0]); if (st && iso < st) return; const m = String(a.quantity || '').match(/([\d.]+)\s*กระสอบ/); if (m) { b += num(m[1]); k++; } });
        return { b, k, pr: b / rai }; };
      const me = per(p); if (!me) return null;
      const all = (gData.plots || []).filter(q => satType(q) === satType(p)).map(per).filter(o => o && o.k);
      return { me, avg: all.length ? all.reduce((a, o) => a + o.pr, 0) / all.length : null, n: all.length };
    }
    function dsAnaFill(pid) {
      const el = $('dsAna'); if (!el) return;
      const p = (gData.plots || []).find(q => q.plot_id === pid); if (!p) return;
      const sc = (() => { try { return soilWx ? soilCalc(p) : null; } catch (e) { return null; } })();
      const gr = plotGreen(p), fe = plotFert(p), wz = wzMemo[pid];
      const yl = (gData.yields || []).filter(y => num(y.tons) > 0).length;
      let h = '';
      // 1) น้ำในดิน (ฝน + ขึ้นน้ำ − ET0 × ค่าตามอายุอ้อย)
      if (sc) { const pc = Math.round(sc.pct * 100), st = SOIL_ST[sc.st] || ['', '#1F2A23'];
        h += `<div class="vh-row pd-r"><div class="vh-dt"><b>💧</b></div><div class="vh-tx"><div class="vh-k" style="font-size:12px">น้ำในดิน (คิดจากฝน + แดด/ลมจริง)</div><div class="vh-main" style="color:${st[1]}">${st[0]} · ~${pc}%</div><div class="vh-sub">${sc.mode === 'norm' && sc.st !== 'wet' ? (sc.pct >= 0.5 ? `ฝนไม่ตก อยู่ได้อีก ~${Math.max(0, sc.left)} วันก่อนต่ำกว่าครึ่ง` : 'ต่ำกว่าครึ่งแล้ว อ้อยเริ่มเครียดน้ำ') + ` · อ้อยใช้น้ำวันนี้ ~${r1(sc.etNow)} มม.` : ''}</div></div></div>`; }
      else h += `<div class="vh-row pd-r"><div class="vh-dt"><b>💧</b></div><div class="vh-tx"><div class="vh-sub">กำลังคำนวณน้ำในดิน…</div></div></div>`;
      // 2) ความเขียวเทียบเพื่อน = ดัชนีผลผลิต
      if (gr && gr.rank) { const df = gr.me.mean - gr.med, good = df >= 0.03, bad = df <= -0.03;
        h += `<div class="vh-row pd-r"><div class="vh-dt"><b>🌿</b></div><div class="vh-tx"><div class="vh-k" style="font-size:12px">ความเขียวสะสมฤดูนี้ (ดัชนีผลผลิต)</div><div class="vh-main" style="color:${good ? '#1F7A3D' : bad ? '#C2410C' : '#1F2A23'}">อันดับ ${gr.rank}/${gr.of} ของ${esc(satType(p))}อายุใกล้กัน</div>
          <div class="vh-sub">เฉลี่ย ${gr.me.mean.toFixed(2)} · กลุ่มนี้ ${gr.med.toFixed(2)} (${df >= 0 ? '+' : ''}${df.toFixed(2)}) · จาก ${gr.me.n} ภาพ</div><div class="vh-sub" style="font-size:12px;color:#4B5563">${yl >= 5 ? '' : `แปลงเป็นตัน/ไร่ได้เมื่อจดผลผลิตส่งโรงงานครบ 5 แปลงขึ้นไป (ตอนนี้ ${yl})`}</div></div></div>`; }
      else if (satInfo) h += `<div class="vh-row pd-r"><div class="vh-dt"><b>🌿</b></div><div class="vh-tx"><div class="vh-sub">ความเขียวสะสม: ภาพใสฤดูนี้ยังน้อย หรือไม่มีแปลงอายุใกล้กันให้เทียบ</div></div></div>`;
      // 3) โซนอ่อนประจำ
      if (wz) h += `<div class="vh-row pd-r"><div class="vh-dt"><img src="${wz.img}" alt="" style="width:54px;border-radius:6px;image-rendering:pixelated"></div><div class="vh-tx"><div class="vh-k" style="font-size:12px">โซนอ่อนประจำ (เฉลี่ย 8 เดือน)</div>
        <div class="vh-main" style="color:${wz.pct >= 0.1 ? '#9A3412' : '#1F7A3D'}">${wz.pct >= 0.03 ? `อ่อนประจำ ~${r1(wz.rai)} ไร่ (${Math.round(wz.pct * 100)}%)` : '✓ สม่ำเสมอทั้งแปลง'}</div>
        <div class="vh-sub">แดง/ส้ม = เขียวน้อยกว่าส่วนอื่นของแปลงเกือบตลอด · ไม่นับขอบแปลง${(gData.damages || []).some(x => x.plot_id === pid && x.type === 'อ้อยเก่าค้าง') ? ' และส่วนอ้อยเก่าค้าง (สีกากี)' : ''}</div><button type="button" class="vh-ph" onclick="wzBig('${qa(pid)}')">ดูภาพใหญ่</button></div></div>`;
      else if (wz === undefined) h += `<div class="vh-row pd-r"><div class="vh-dt"><b>🟥</b></div><div class="vh-tx"><div class="vh-sub">กำลังหาโซนอ่อนประจำ…</div></div></div>`;
      // 4) ปุ๋ยรายแปลง (ทิศทาง ไม่ใช่อัตรา — อัตราใช้ตามฉลาก)
      if (fe) { const hi = fe.avg !== null && fe.me.pr > fe.avg * 1.15, lo = fe.avg !== null && fe.me.pr < fe.avg * 0.85;
        const gd = gr && gr.rank ? gr.me.mean - gr.med : null, G = gd !== null && gd >= 0.03, B = gd !== null && gd <= -0.03;
        const tip = !fe.me.k ? 'ยังไม่มีบันทึกใส่ปุ๋ยฤดูนี้' : B && lo ? 'อ้อยอ่อนกว่าเพื่อน และได้ปุ๋ยน้อยกว่าเฉลี่ย → ปุ๋ยน่าจะเป็นสาเหตุ ลองเพิ่มรอบหน้า (ตามอัตราฉลาก)'
          : B && !lo ? 'ได้ปุ๋ยพอ ๆ เฉลี่ยแต่ยังอ่อนกว่าเพื่อน → น่าจะเป็นน้ำ/ดิน/หญ้า มากกว่าปุ๋ย เช็กน้ำในดินกับโซนอ่อนก่อนเพิ่มปุ๋ย'
          : G && hi ? 'อ้อยดีกว่าเพื่อน และใส่มากกว่าเฉลี่ย → รอบหน้าลองลดเฉพาะแปลงนี้ แล้วดูความเขียวเทียบ'
          : G ? 'อ้อยดีกว่าเพื่อนด้วยปุ๋ยไม่เกินเฉลี่ย → ใส่แบบเดิมได้' : 'ใกล้เคียงเพื่อน → ใส่แบบเดิม';
        const zone = wz && wz.pct >= 0.1 ? ` · มีโซนอ่อนประจำ ~${r1(wz.rai)} ไร่ → ตรวจดิน/เติมเฉพาะตรงนั้น คุ้มกว่าเพิ่มทั้งแปลง` : '';
        h += `<div class="vh-row pd-r"><div class="vh-dt"><b>🌱</b></div><div class="vh-tx"><div class="vh-k" style="font-size:12px">ปุ๋ยรายแปลง (ฤดูนี้)</div><div class="vh-main">${fe.me.k ? `${r1(fe.me.pr)} กระสอบ/ไร่` : 'ยังไม่ใส่'}${fe.avg !== null && fe.me.k ? ` <span style="font-weight:500;color:#6B736E;font-size:13px">· เฉลี่ย${esc(satType(p))} ${r1(fe.avg)}</span>` : ''}</div>
          <div class="vh-sub" style="color:#1F2A23">${tip}${zone}</div><div class="vh-sub" style="font-size:12px;color:#4B5563">แนะนำทิศทางจากความเขียวเทียบเพื่อน · อัตราต่อไร่ยึดฉลากปุ๋ย</div></div></div>`; }
      // 5) ใบเข้มพอไหม (red-edge)
      const lf = plotLeaf(p);
      if (lf && !lf.few) { const T = { nfert: ['ใบน้อยและซีดกว่าเพื่อน → น่าจะขาดปุ๋ย (ไนโตรเจน)', '#C2410C', 'รอบหน้าลองเพิ่มปุ๋ยแปลงนี้ (ตามอัตราฉลาก)'],
          other: ['ใบเขียวเข้มพอ แต่ใบน้อยกว่าเพื่อน → ไม่ใช่ปุ๋ย', '#B45309', 'ดูน้ำในดิน ดินทราย กอขาด หญ้าแย่ง ก่อนเพิ่มปุ๋ย'],
          fade: ['ใบเยอะแต่เริ่มซีดกว่าเพื่อน → ปุ๋ยเริ่มหมด', '#B45309', 'เตรียมใส่ปุ๋ยรอบบำรุงถัดไป'],
          ok: ['ใบเข้มพอ ๆ หรือดีกว่าเพื่อน', '#1F7A3D', 'ไม่ต้องเพิ่มปุ๋ย'],
          late: ['ช่วงใกล้ตัด ใบแก่ซีดเองตามธรรมชาติ', '#6B736E', 'ไม่ใช้ค่านี้ตัดสินเรื่องปุ๋ย'] }[lf.k];
        // หลักฐานจากบันทึกในแอป (22 พ.ย. 69 ผู้ใช้ยืนยัน: 90 วา น้ำขัง+ซ่อมอ้อยเยอะ · ข้างสระ มีอ้อยเก่าค้างปน) → บอกสาเหตุที่น่าจะเป็นแทนคำกลาง ๆ
        const st0 = plotStart(p), ev = [], tg = plotTags(p);
        const nRep = (gData.activities || []).filter(a => a.plot_id === p.plot_id && /ซ่อมอ้อย/.test(a.activity_detail || '') && (!st0 || beToISO(String(a.timestamp || '').split(' ')[0]) >= st0)).length;
        if (tg.includes('น้ำขังง่าย')) ev.push('น้ำขังง่าย'); if (tg.includes(TAG_SAND)) ev.push('ดินทราย'); if (nRep) ev.push(`ซ่อมอ้อยฤดูนี้ ${nRep} ครั้ง (กอขาด/ไม่งอก)`);
        try { const sx = satInfo.items.find(i => i.id === p.plot_id); if (sx && sx.wetSeen && sx.wetSeen.length) ev.push('ดาวเทียมเคยเห็นน้ำบนแปลง'); } catch (e) {}
        if ((tg.includes('มีอ้อยเก่าค้างปน') || (gData.damages || []).some(x => x.plot_id === p.plot_id && x.type === 'อ้อยเก่าค้าง')) && (lf.k === 'fade' || lf.k === 'nfert')) { T[0] = 'ใบซีดกว่าเพื่อน — มีอ้อยเก่าค้างปนในแปลง'; T[1] = '#6B736E'; T[2] = 'อ้อยเก่าใบแก่ซีดเอง ค่านี้ใช้ตัดสินเรื่องปุ๋ยแปลงนี้ไม่ได้'; }
        else if (lf.k === 'other' && ev.length) T[2] = 'น่าจะมาจาก: ' + ev.join(' · ');
        h += `<div class="vh-row pd-r"><div class="vh-dt"><b>🍃</b></div><div class="vh-tx"><div class="vh-k" style="font-size:12px">ใบเข้มพอไหม (คลอโรฟิลล์ จากแสง red-edge)</div><div class="vh-main" style="color:${T[1]}">${T[0]}</div>
          <div class="vh-sub" style="color:#1F2A23">${T[2]}</div><div class="vh-sub">ภาพ ${satDs(lf.d)} · ปริมาณใบ ${lf.dN >= 0 ? '+' : ''}${lf.dN.toFixed(2)} เทียบ${esc(satType(p))}อายุใกล้กัน ${lf.n} แปลง · ความเข้มใบ ${lf.dR >= 0 ? '+' : ''}${lf.dR.toFixed(3)} เทียบแปลงที่ใบเท่ากัน</div></div></div>`; }
      else if (lf && lf.few) h += `<div class="vh-row pd-r"><div class="vh-dt"><b>🍃</b></div><div class="vh-tx"><div class="vh-sub">ใบเข้มพอไหม: ไม่มีแปลงอายุใกล้กันในภาพวันเดียวกันให้เทียบ</div></div></div>`;
      el.innerHTML = `<div class="vh-k">วิเคราะห์แปลงนี้</div><div class="vh-rows">${h}</div>`;
    }
    function dsAnaLoad(pid) {
      dsAnaFill(pid);
      const again = () => { if (mDsPid === pid) dsAnaFill(pid); };
      try { soilLoad(again); } catch (e) {}
      try { satEnsure(again); } catch (e) {}
      if (wzMemo[pid] === undefined) weakZone(pid, again);
    }
    function wzBig(pid) { // v5: แผ่นล่าง (แบบ Gemini ก้อน 3 · 24 พ.ย. 69)
      const z = wzMemo[pid]; if (!z) return;
      const p = (gData.plots || []).find(q => q.plot_id === pid) || {};
      const sum = z.pct >= 0.03 ? `อ่อนประจำ ~${r1(z.rai)} ไร่ (${Math.round(z.pct * 100)}%)` : 'สม่ำเสมอทั้งแปลง ไม่มีโซนอ่อนประจำ'; // คำนวณจากข้อมูลตรง (เดิมดึงตัวหนังสือในหน้าแปลง)
      td5Open('โซนอ่อนประจำ', p.plot_name || '', `<div class="wz5-img"><img src="${z.img}" alt="ภาพโซนอ่อนของแปลง"><span class="wz5-n">N ↑</span>
          <div class="wz5-key"><span><i style="background:#C8281E"></i>อ่อนมาก</span><span><i style="background:#F58C32"></i>อ่อนกว่า</span><span><i style="background:#EDE6B8"></i>ปกติ</span><span><i style="background:#2E8C38"></i>ดีกว่า</span></div></div>
        <div class="task-card st-watch wz5-card"><div class="wz5-l1">เทียบความเขียวเฉลี่ยของทุกภาพใส 8 เดือนที่ผ่านมา กับค่าเฉลี่ยของแปลงเอง</div>
          ${sum ? `<div class="wz5-l2">${esc(sum)}</div>` : ''}
          <div class="wz5-l3">จุดแดง/ส้ม = อ่อนกว่าเพื่อนในแปลงเกือบตลอด (ดินไม่ดี/น้ำไม่ถึง/ขาดปุ๋ย/หญ้า) ไม่ใช่แค่ภาพเดียว</div>
          <div class="wz5-l4">ขอบแปลง (สีเทาอ่อน) ไม่นับ เพราะปนถนน/คันนา · ภาพทิศเหนืออยู่บน</div></div>
        <button type="button" class="sheet-btn" onclick="td5Close()">เข้าใจแล้ว</button>`);
    }
    function openDossier(pid) {
      mDsPid = pid;
      let p = gData.plots.find(x => x.plot_id === pid);
      if (!p) return;
      let logs = gData.activities.filter(a => a.plot_id === pid);
      let chLogs = [...logs].reverse();
      let trac = {}, plant = [], subFert = [], weed = [], labor = [];
      const tAdd = (k, v) => (trac[k] = trac[k] || []).push(v);
      let waterDates = [], sprayList = [], fertList = [], harvList = [];
      let totalFertBags = 0, totalSprayTanks = 0, totalTrips = 0, totalTons = 0;

      // สรุปนับเฉพาะฤดูนี้ (วันที่ >= วันปลูก/เริ่มตอ) · อ้อยใหม่ให้งานรถเตรียมดินก่อนปลูก 180 วันนับด้วย · ประวัติด้านล่างยังดูได้ครบ
      const seasonISO = beToISO(p.plant_date), prepISO = seasonISO && p.cane_type === 'อ้อยใหม่' ? new Date(Date.parse(seasonISO) - 180 * 864e5).toISOString().slice(0, 10) : seasonISO;
      const inSeason = l => { if (!seasonISO) return true; const k = beToISO(l.timestamp); return !k || k >= (l.activity_group === 'รถไถเตรียมดิน/บำรุง' ? prepISO : seasonISO); };
      const lastHarv = logs.filter(l => l.activity_group === 'ตัดอ้อย').map(l => beToISO(l.timestamp)).filter(Boolean).sort().pop() || '';
      const nsBtn = `<button type="button" class="bigbtn ${an0Harv(p) ? 'bigbtn-main' : 'bigbtn-out'}" style="width:100%;min-height:46px;margin-bottom:10px" onclick="nsOpen('${p.plot_id}','${lastHarv}')">🌱 เริ่มฤดูใหม่</button>` + (seasonISO ? `<div class="vh-s" style="margin:-4px 4px 10px">สรุปด้านบนนับเฉพาะฤดูนี้ ตั้งแต่ ${dShort(seasonISO)} · ประวัติงานด้านล่างมีครบทุกปี</div>` : '');
      chLogs.filter(inSeason).forEach(l => {
        let g = l.activity_group || '', d = l.activity_detail || '', q = l.quantity || '', dt = l.timestamp;
        if (g === 'รถไถเตรียมดิน/บำรุง') {
          const k = tracKind(d, p.cane_type), v = `${dt}${l.equipment && l.equipment !== '-' ? ` (${eqS(l.equipment)})` : ''}`;
          if (k === 'ชักร่อง' || k === 'ปลูก') plant.push(v);
          else if (k && k !== 'ฝังปุ๋ย') tAdd(k, v);
          else if (k === 'ฝังปุ๋ย') { subFert.push(`${dt} (${q !== '-' ? q : eqS(l.equipment)})`); let m = q.match(/(\d+(\.\d+)?)\s*กระสอบ/); if (m) totalFertBags += parseFloat(m[1]); }
          else weed.push(`${dt}: ${d}`);
        } else if (g === 'ขึ้นน้ำ' || g === 'ฝนตก') {
          waterDates.push(`${dt} (${g === 'ฝนตก' ? '🌧️ ฝนตก' : '💧 ' + (l.equipment && l.equipment !== '-' ? eqS(l.equipment) : 'ขึ้นน้ำ')})`);
        } else if (g === 'ฉีดยา') {
          sprayList.push({ d: dt, t: d, q: q !== '-' ? q : '', who: l.operator && l.operator !== '-' ? l.operator : '' });
          let m = q.match(/(\d+(\.\d+)?)/); if (m) totalSprayTanks += parseFloat(m[1]);
        } else if (g === 'ใส่ปุ๋ย') {
          if (d.includes('ปลูก')) plant.push(`${dt} (${d})`);
          const who = l.operator && l.operator !== '-' ? ` โดย ${l.operator}` : '';
          // งานคน (ไม่ใช่ปุ๋ย): ถากหญ้า ซ่อมอ้อย ตัดพันธุ์ ขุดร่อง → แยกการ์ด ไม่ปนกับกระสอบปุ๋ย
          if (/ถากหญ้า|ดายหญ้า|ซ่อมอ้อย|ตัดพันธุ์|ขุด/.test(d) && !/ปุ๋ย/.test(d)) labor.push({ k: /หญ้า/.test(d) ? 'ถากหญ้า' : /ซ่อม/.test(d) ? 'ซ่อมอ้อย' : d, v: `<b>${dt}</b>: ${d}${q && q !== '-' ? ` [${q}]` : ''}${who}` });
          else {
            fertList.push({ d: dt, t: d, q: q !== '-' ? q : '', who: l.operator && l.operator !== '-' ? l.operator : '' });
            let m = q.match(/(\d+(\.\d+)?)/); if (m) totalFertBags += parseFloat(m[1]);
          }
        } else if (g === 'ตัดอ้อย') {
          harvList.push({ d: dt, t: d, q: q !== '-' ? q : '', who: l.equipment && l.equipment !== '-' ? '🚛 ' + eqS(l.equipment) : '' });
          let mTon = q.match(/(\d+(\.\d+)?)\s*ตัน/), mTrip = q.match(/(\d+)\s*เที่ยว/);
          if (mTon) totalTons += parseFloat(mTon[1]);
          if (mTrip) totalTrips += parseInt(mTrip[1], 10);
        }
      });

      
      const used = {};
      (gData.stockLogs || []).forEach(s => { if (s.plot_id === pid && num(s.change_qty) < 0) used[s.item_name] = (used[s.item_name] || 0) - num(s.change_qty); });
      const usedHtml = Object.keys(used).map(n => `<span class="badge bg-light text-dark border me-1 mb-1 fw-normal">${n}: <b>${fmtQty(invItem(n) || { unit: '' }, used[n])}</b></span>`).join('') || '<span class="text-muted">ยังไม่มี (เริ่มนับตั้งแต่ V7.0)</span>';

      $('dosTitle').innerHTML = `${esc(p.plot_name)} <span style="font-weight:500;font-size:14px;opacity:.85">· ${esc(p.area_rai)} ไร่</span>`;
      // 22 พ.ย. 69 ผู้ใช้: "หน้าดูแปลงยังยาก" → แบบเดียวกับหน้ารถ: สรุปบนสุด → การ์ดทีละเรื่อง (วันที่ซ้าย | งาน) → ประวัติงาน → แก้ข้อมูลแปลง (พับไว้ล่างสุด)
      const an = (() => { try { return analyze(p); } catch (e) { return {}; } })();
      const ageD = (() => { try { return plotAgeD(p); } catch (e) { return null; } })(), ageM = ageD !== null && ageD >= 0 ? Math.floor(ageD / 30.4) : null;
      const wD = calcDays(p.last_water_date), tags = plotTags(p);
      const dd = v => { const m = String(v).match(/^(\d\d)\/(\d\d)\/(\d{4})/); if (!m) return { b: esc(String(v).slice(0, 10)), y: '' }; const iso = beToISO(m[0]); return { b: dShort(iso), y: vehYY(iso) }; };
      const rowH = (dt, main, sub, tg) => { const x = dt ? dd(dt) : null; return `<div class="vh-row pd-r"><div class="vh-dt">${x ? `<b>${x.b}</b><small>${x.y}</small>` : '<b style="color:#B9B6A8">—</b>'}</div><div class="vh-tx">${tg ? `<span class="vh-tg ${tg[1]}">${tg[0]}</span>` : ''}<div class="vh-main">${main}</div>${sub ? `<div class="vh-sub">${sub}</div>` : ''}</div></div>`; };
      const thR = v => String(v).replace(/(\d\d)\/(\d\d)\/(\d{4})/g, m => dShort(beToISO(m))).replace(/(\d\d)\/(\d\d)–/g, (m, d, mo) => +d + ' ' + TH_MON[+mo - 1] + '–');
      const more = (rows, n) => rows.length <= n ? rows.join('') : rows.slice(0, n).join('') + `<details class="ds-more"><summary>ดูทั้งหมด (${rows.length})</summary>${rows.slice(n).join('')}</details>`;
      const card = (k, ti, col, body, cls) => `<div class="vh-cd ${cls || ''}"><div class="vh-k">${k}</div>${ti ? `<div class="vh-ti" style="color:${body ? col || '#1F2A23' : '#4B5563'};${body ? '' : 'font-size:15px;margin:0'}">${ti}</div>` : ''}${body ? `<div class="vh-rows">${body}</div>` : ''}</div>`;
      const tile = (k, v, col) => `<div class="vh-t"><i>${k}</i><b${col ? ` style="color:${col}"` : ''}>${v}</b></div>`;
      const lastD = arr => arr.length ? arr[arr.length - 1].d : '';
      let html = `<div class="vh-top"><div class="vh-pl">${p.cane_type === 'อ้อยใหม่' ? '🌱' : '🌿'} ${esc(p.cane_type || '')}${p.cane_variety && p.cane_variety !== 'nan' ? ' · พันธุ์ ' + esc(p.cane_variety) : ''}</div>${an.isHarvested ? '<span class="pill pill-normal">ตัดแล้ว</span>' : an.isOngoing ? '<span class="st-pill doing">⏳ กำลังทำ</span>' : an.isUrg ? '<span class="pill pill-urgent">ถึงคิว</span>' : '<span class="pill pill-normal">ปกติ</span>'}</div>`;
      if (tags.length) html += `<div class="vh-note">${tags.includes(TAG_SAND) ? '<span class="chip chip-sand">ดินทราย แห้งง่าย</span> ' : ''}${tags.includes('น้ำขังง่าย') ? '<span class="sw-pr" style="font-size:13px">💧 น้ำขังง่าย</span>' : ''}</div>`;
      html += `<div class="vh-tiles">${tile(p.cane_type === 'อ้อยใหม่' ? 'อายุจากปลูก' : 'อายุตอ', ageM !== null ? (ageM ? ageM + ' เดือน' : ageD + ' วัน') : '—', ageM === null ? '#4B5563' : '')}${tile('น้ำล่าสุด', wD !== null ? (wD === 0 ? 'วันนี้' : wD + ' วันก่อน') : 'ยังไม่มี', wD === null ? '#4B5563' : '')}${tile('ฉีดยารวม', totalSprayTanks ? r1(totalSprayTanks) + ' ถัง' : '0', totalSprayTanks ? '' : '#4B5563')}</div>`;
      if (an.next) html += `<div class="vh-cd ${an.nextCls === 'urgent' ? 'warn' : ''}"><div class="vh-k">ถัดไป</div><div class="vh-ti ${an.nextCls === 'urgent' ? 'o' : 'g'}" style="font-size:16px">${esc(String(an.next).replace(/^[^\p{L}\d]+/u, ''))}</div></div>`;
      html += `<div class="vh-cd" id="dsAna"></div>`;
      html += `<div class="vh-2b" style="margin-bottom:10px"><button type="button" class="bigbtn bigbtn-main" onclick="openAct('${p.plot_id}','${qa(p.plot_name)}','new')">+ จดงานแปลงนี้</button><button type="button" class="bigbtn bigbtn-out" onclick="openFarmMap('${p.plot_id}', ${p.boundary ? 'false' : 'true'})">${p.boundary ? '🗺️ ดูบนแผนที่' : '📍 วาดแนวแปลง'}</button></div>`;
      if (p.boundary && num(p.map_rai)) html += `<div class="vh-s" style="margin:-4px 4px 10px">วัดจากแนวบนแผนที่ได้ ${fmtRai(num(p.map_rai) * 1600)}</div>`;
      // 1) เตรียมดิน / ปลูก / บำรุงด้วยรถ — ทีละขั้น ✓ ทำแล้ว / ○ ยังไม่มี
      const steps = (p.cane_type === 'อ้อยตอ' ? ['ริปเปอร์', 'ครูดร่อง', 'อุ้มร่อง'] : ['ผาน 7', 'ริปเปอร์', 'ผาน 4', 'ชักร่อง', 'อุ้มร่อง']).concat(Object.keys(trac).filter(k => !['ผาน 7', 'ริปเปอร์', 'ผาน 4', 'ชักร่อง', 'อุ้มร่อง', 'ครูดร่อง'].includes(k)));
      const stRows = steps.map(k => { const a = k === 'ชักร่อง' ? plant : (trac[k] || []), r = dRange(a);
        return a.length ? rowH(a[a.length - 1], esc(TRAC_LBL[k] || k), esc(thR(r.join(', '))), ['ทำแล้ว', 'g']) : k === 'ชักร่อง' && p.plant_date ? rowH(p.plant_date, esc(TRAC_LBL[k] || k), 'จากวันปลูก', ['ทำแล้ว', 'g']) : rowH('', `<span style="color:#4B5563">${esc(TRAC_LBL[k] || k)}</span>`, 'ยังไม่มีบันทึก'); });
      stRows.push(subFert.length ? rowH(subFert[subFert.length - 1], 'ฝังปุ๋ย', esc(thR(dRange(subFert).join(', '))), ['ทำแล้ว', 'g']) : rowH('', '<span style="color:#4B5563">ฝังปุ๋ย</span>', 'ยังไม่มีบันทึก'));
      if (weed.length) stRows.push(...weed.map(w => { const m = String(w).match(/^(\S+): (.*)$/); return rowH(m ? m[1] : '', esc(m ? m[2] : w), '', ['รถ', 'n']); }));
      const nDone = steps.filter(k => (k === 'ชักร่อง' ? plant.length || p.plant_date : (trac[k] || []).length)).length;
      html += card('เตรียมดิน / ปลูก / รถบำรุง', `ทำแล้ว ${nDone}/${steps.length} ขั้น`, '#1F5E3B', stRows.join(''));
      // 2) น้ำ
      const wr = dRange(waterDates).reverse();
      html += card('น้ำ & ฝน', wr.length ? `${wr.length} รอบ · ล่าสุด ${p.last_water_date ? dShort(beToISO(p.last_water_date)) : '-'}` : 'ยังไม่มีประวัติ', '#1D6FB8',
        more(wr.map((w, i) => { const m = String(w).match(/^(.*?)\s*\((.*)\)$/) || [w, w, ''], rg = String(m[1]).split('–'), end = rg[rg.length - 1], st = rg.length > 1 ? rg[0] + end.slice(5) : end;
          return rowH(st, esc(String(m[2]).replace(/^[^\p{L}]+/u, '')) || 'ขึ้นน้ำ', rg.length > 1 ? 'ถึง ' + esc(dShort(beToISO(end))) : '', [`รอบ ${wr.length - i}`, /ฝน/.test(m[2]) ? 'n' : 'b']); }), 4));
      // 3) ปุ๋ย 4) ฉีดยา 5) งานคน
      const lst = (arr, unit) => more(arr.slice().reverse().map(x => rowH(x.d, esc(x.t) + (x.q ? ` <b class="ds-q">${esc(x.q)}</b>` : ''), x.who ? esc(x.who) : '')), 4);
      html += card('ใส่ปุ๋ย / บำรุง', fertList.length ? `${fertList.length} ครั้ง${totalFertBags ? ` · รวม ~${r1(totalFertBags)} กระสอบ` : ''}` : 'ยังไม่มีประวัติ', '#6B4E16', fertList.length ? lst(fertList) : '');
      html += card('ฉีดยาคุมหญ้า', sprayList.length ? `${sprayList.length} ครั้ง · รวม ${r1(totalSprayTanks)} ถัง` : 'ยังไม่มีประวัติ', '#B42318', sprayList.length ? lst(sprayList) : '');
      if (labor.length) html += card('งานคน: ถากหญ้า / ซ่อมอ้อย', ['ถากหญ้า', 'ซ่อมอ้อย'].map(t => { const n = labor.filter(x => x.k === t).length; return n ? `${t} ${n} ครั้ง` : ''; }).filter(Boolean).join(' · ') || `${labor.length} ครั้ง`, '#1F7A45',
        more(labor.slice().reverse().map(x => { const v = String(x.v).replace(/<[^>]+>/g, ''), m = v.match(/^(\d\d\/\d\d\/\d{4})\s*:?\s*(.*)$/), t = (m ? m[2] : v).split(/\s+โดย\s+/); return rowH(m ? m[1] : '', esc(t[0] || x.k), t[1] ? esc(t[1]) : ''); }), 4));
      // 6) ยา/ปุ๋ยที่ใช้จริง
      const uk = Object.keys(used);
      html += nsBtn;
      if (uk.length) html += card('ยา / ปุ๋ย ที่ใช้จริง (จากสต็อก)', '', '', uk.map(n => `<div class="vh-row pd-r" style="grid-template-columns:1fr auto!important"><div class="vh-main">${esc(n)}</div><b>${fmtQty(invItem(n) || { unit: '' }, used[n])}</b></div>`).join(''));
      // 7) ตัดอ้อย + ผลผลิต
      html += card('ตัดอ้อย & ส่งโรงงาน', harvList.length ? `${totalTons ? r1(totalTons) + ' ตัน · ' + (totalTons / parseFloat(p.area_rai || 1)).toFixed(1) + ' ตัน/ไร่' : harvList.length + ' ครั้ง'}${totalTrips ? ' · ' + totalTrips + ' เที่ยว' : ''}` : 'ยังไม่ตัดฤดูนี้', '#7A2E0E', harvList.length ? lst(harvList) : '');
      html += dossierYieldHtml(p);
      // 8) รูป เสียหาย รถจ้าง
      html += `${(() => { const pp = (gData.plotPhotos || []).filter(x => x.plot_id === p.plot_id); return pp.length ? `<div class="vh-cd"><div class="vh-k" style="margin-bottom:4px">รูป/บันทึกหน้างาน (${pp.length})</div>
          ${pp.slice(0, 8).map(x => `<button type="button" class="hrow" ${x.file_ids ? `onclick="viewPhotos('${qa(p.plot_name)}','${qa(x.file_ids)}')"` : ''}><span class="hrow-d">${esc(x.timestamp)}</span><span class="hrow-b">${esc(x.diagnosis || 'รูปสภาพแปลง')}<span class="hrow-s" style="white-space:pre-line">${esc(x.note || '')}${x.file_ids ? (x.note ? ' · ' : '') + 'แตะดูรูป' : ''}</span></span></button>`).join('')}</div>` : ''; })()}`;
      html += `<div class="row g-2 small mb-2">          ${(X => X.length ? `<div class="col-12"><div class="dossier-stat" style="border-color:#E9A69B">
            <div class="fw-bold mb-1" style="color:#9A2B1E">🔥 พื้นที่เสียหาย · รวม ${fmtRai(X.reduce((s, x) => s + num(x.map_rai), 0) * 1600)}</div>
            ${X.map(x => `<div>• <b>${esc(x.date)}</b> ${dmgT(x.type)[1]} ${esc(x.type)} ≈ ${fmtRai(num(x.map_rai) * 1600)}${x.note ? ' · ' + esc(x.note) : ''}</div>`).join('')}
            ${X.filter(x => !x.boundary).map(x => `<button type="button" class="btn btn-sm btn-outline-danger fw-bold mt-2 me-1" onclick="dmgDraw('${qa(x.dmg_id)}')">📍 วาดแนวบนแผนที่ (${esc(x.date)})</button>`).join('')}
            <div class="srow-s mt-1">${X.some(x => !x.boundary) ? 'ยังไม่ได้วาดแนว = ไร่ที่ประมาณไว้ · ' : ''}ดู/แก้แนวได้ที่ 🗺️ แผนที่ไร่</div>
          </div></div>` : '')((gData.damages || []).filter(x => x.plot_id === pid && x.type !== 'อ้อยเก่าค้าง'))}
          ${(O => O.length ? `<div class="col-12"><div class="vh-cd" style="margin:0"><div class="vh-k">🌾 อ้อยเก่าค้าง (ไม่ได้ตัดปีก่อน)</div><div class="vh-ti" style="color:#9A7B1F;font-size:16px">~${fmtRai(O.reduce((s, x) => s + num(x.map_rai), 0) * 1600)}</div>${O.map(x => `<div class="vh-sub">${esc(x.note || '')}</div>`).join('')}<div class="vh-sub" style="font-size:12px;color:#4B5563">ตัดส่วนนี้ออกตอนหาโซนอ่อนประจำ · ดู/แก้แนวที่ 🗺️ แผนที่ไร่</div></div></div>` : '')((gData.damages || []).filter(x => x.plot_id === pid && x.type === 'อ้อยเก่าค้าง'))}
          ${(H => H.length ? `<div class="col-12"><div class="dossier-stat" style="border-color:#E9C48F">
            <div class="fw-bold mb-1" style="color:#8A4A06">🤝 รถจ้าง · รวม ${baht(H.reduce((s, x) => s + num(x.h.a), 0))} บาท</div>
            ${H.map(x => `<div>• <b>${esc(x.l.timestamp)}</b> ${esc(x.l.activity_detail)} · ${esc(hireTxt(x.h).replace('🤝 ', ''))}</div>`).join('')}
          </div></div>` : '')(logs.map(l => ({ l, h: hireOf(l) })).filter(x => x.h))}
</div>`;
      html += `<div class="vh-gh"><span>ประวัติงาน</span></div><div id="dsHist"></div>
        <details class="vh-cd ds-edit"><summary>✏️ แก้ข้อมูลแปลง <span>ชื่อ · ไร่ · พันธุ์ · วันปลูก · ป้าย</span></summary>
          <div class="vh-form" style="margin-top:8px">
            <div class="vh-fr"><span>ชื่อแปลง</span><input class="vh-in" id="dp_name" value="${esc(p.plot_name || '')}"></div>
            <div class="vh-fr"><span>พื้นที่ (ไร่)</span><input class="vh-in" type="number" step="0.1" inputmode="decimal" id="dp_rai" value="${esc(p.area_rai || '')}"></div>
            <div class="vh-fr"><span>ประเภท</span><select class="vh-in" id="dp_type"><option value="อ้อยใหม่" ${p.cane_type === 'อ้อยใหม่' ? 'selected' : ''}>🌱 อ้อยใหม่</option><option value="อ้อยตอ" ${p.cane_type !== 'อ้อยใหม่' ? 'selected' : ''}>🌿 อ้อยตอ</option></select></div>
            <div class="vh-fr"><span>พันธุ์</span><input class="vh-in" id="dp_var" value="${esc(p.cane_variety && p.cane_variety !== 'nan' ? p.cane_variety : '')}" placeholder="เช่น ขอนแก่น 3"></div>
            <div class="vh-fr"><span>${p.cane_type === 'อ้อยตอ' ? 'วันเริ่มบำรุงตอ' : 'วันปลูก'}</span><input class="vh-in" type="date" id="dp_date" value="${beToISO(p.plant_date)}"></div>
            <label class="vh-fr"><span>ดินทราย แห้งง่าย</span><input type="checkbox" class="form-check-input m-0 ms-auto" id="dp_sand" ${tags.includes(TAG_SAND) ? 'checked' : ''}></label>
            <label class="vh-fr"><span>น้ำขังง่าย</span><input type="checkbox" class="form-check-input m-0 ms-auto" id="dp_wet" ${tags.includes('น้ำขังง่าย') ? 'checked' : ''}></label>
            <label class="vh-fr"><span>มีอ้อยเก่าค้างปน (ยังไม่ได้ตัดปีก่อน)</span><input type="checkbox" class="form-check-input m-0 ms-auto" id="dp_old" ${tags.includes('มีอ้อยเก่าค้างปน') ? 'checked' : ''}></label>
          </div>
          <div class="vh-s" style="margin:6px 2px">ดินทราย = ป้ายบอกเฉย ๆ · น้ำขังง่าย = หน้าน้ำในดินจะเตือนแปลงนี้ก่อน · อ้อยเก่าค้างปน = ดาวเทียมเห็นใบซีด/สีไม่สม่ำเสมอจากอ้อยเก่า ไม่ใช่ขาดปุ๋ย</div>
          <button type="button" class="bigbtn bigbtn-main" style="width:100%;height:46px" id="btnPlotSave" onclick="savePlotProfile('${p.plot_id}')">บันทึกข้อมูลแปลง</button>
        </details>`;
      $('dossierModal').classList.toggle('is-pl5', !!PLOTS_V); $('dosBody').classList.toggle('td5', !!PLOTS_V); $('dosBody').classList.toggle('pl5', !!PLOTS_V);
      if (PLOTS_V) { // หน้ารายละเอียดแปลง v5: เอาส่วนรูป/เสียหาย/รถจ้าง + ฟอร์มแก้ จากของเดิม ที่เหลือวาดใหม่
        const T = document.createElement('div'); T.innerHTML = html;
        const ph = [...T.querySelectorAll('.vh-cd')].filter(e => /รูป\/บันทึกหน้างาน/.test(e.textContent)).map(e => e.outerHTML).join(''), rg = T.querySelector('.row.g-2'), ed = T.querySelector('details.ds-edit');
        const ex = ph + (rg && rg.textContent.trim() ? rg.outerHTML : '');
        html = `<div class="pl5-stack"><section>${nsBtn}</section>${pl5Dossier({ p, an, ageD, ageM, wD, tags, trac, plant, subFert, weed, labor, waterDates, sprayList, fertList, harvList, totalSprayTanks, totalFertBags, totalTons, totalTrips, used, steps, extraHtml: ex })}${ed ? `<section>${ed.outerHTML}</section>` : ''}</div>`;
        $('dosTitle').innerHTML = `<span style="font-size:15px">${esc(plotLoc(p.plot_name))}</span>`;
      }
      $('dosBody').innerHTML = html; dsOpen = {}; dsHistAll = false; dsFilt = 'all'; dsHist(pid); try { dsAnaLoad(pid); } catch (e) {}
      bootstrap.Modal.getOrCreateInstance($('dossierModal')).show();
    }


    // ===== หน้าแปลง v5 (Gemini plots-gemini-v1 · 24 พ.ย. 69) — CSS ชุด .pl5 (ตัดจากไฟล์แบบ) + ตัวแปรสีของ .td5 =====
    // รายการ: แถบสรุป (ชิปกรองเร็ว) → เครื่องมือ 4 อัน → แปลงแยกตามพื้นที่ (พับ/กาง จำใน raioy_grpOpen) · แตะแปลง = openDossier (หน้ารายละเอียดชุดเดียวกัน)
    let PLOTS_V = '5'; // '' = แบบเดิม
    var pl5Fil = (() => { try { return localStorage.getItem('raioy_pl5fil') || 'all'; } catch (e) { return 'all'; } })();
    const PL5_CHEV = '<span class="chev"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 18l6-6-6-6"/></svg></span>';
    const PL5_DOWN = '<span class="chev cat-chev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></span>';
    function pl5St(st) { return st.isOngoing ? 'doing' : st.isUrg ? 'due' : st.isHarvested ? 'cut' : ''; }
    function pl5Match(p, st) {
      const k = pl5St(st);
      return pl5Fil === 'due' ? k === 'due' : pl5Fil === 'doing' ? k === 'doing' : pl5Fil === 'new' ? p.cane_type === 'อ้อยใหม่' : pl5Fil === 'ratoon' ? p.cane_type !== 'อ้อยใหม่' : true;
    }
    function pl5SetFil(f) {
      pl5Fil = pl5Fil === f && f !== 'all' ? 'all' : f;
      try { localStorage.setItem('raioy_pl5fil', pl5Fil); } catch (e) {}
      if (pl5Fil === 'due' || pl5Fil === 'doing') { // กรองถึงคิว/กำลังทำ = กางพื้นที่ที่มีให้เห็นทันที
        const add = gData.plots.filter(p => pl5Match(p, analyze(p))).map(p => plotLoc(p.plot_name));
        grpOpen = [...new Set(grpOpen.concat(add))]; try { localStorage.setItem('raioy_grpOpen', JSON.stringify(grpOpen)); } catch (e) {}
      }
      render();
    }
    function pl5AllZones(open) {
      grpOpen = open ? [...new Set(gData.plots.map(p => plotLoc(p.plot_name)))] : [];
      try { localStorage.setItem('raioy_grpOpen', JSON.stringify(grpOpen)); } catch (e) {}
      render();
    }
    function pl5Tools() {
      const nB = gData.plots.filter(p => p.boundary).length, nl = (gData.lands || []).length, left = gData.plots.length - nB;
      const mapSub = `${left ? `ยังไม่วาดขอบ ${left} แปลง` : `${gData.plots.length} แปลง`}${nl ? ` · ที่ดิน ${nl}` : ''}`;
      let satSub = '<span style="color:var(--ink-3)">วาดขอบแปลงก่อน</span>', bad = 0;
      if (nB) { satQuiet(); const it = satInfo ? satInfo.items.filter(x => !x.land) : null; bad = it ? it.filter(x => x.st === 'bad').length : 0; const ok = it ? it.filter(x => x.st === 'ok').length : 0;
        satSub = !it ? '<span style="color:var(--ink-3)">กำลังโหลด…</span>' : bad ? `<span class="tele-status-due">⚠️ ควรไปดู ${bad}</span> · ✓ ${ok}` : `<span class="tele-status-ok">✓ ปกติ ${ok} แปลง</span>`; }
      const ico = (cls, svg) => `<span class="tele-ico ${cls}" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${svg}</svg></span>`;
      let h = `<div class="tools-top-grid">
        <button type="button" class="tele-card" onclick="openFarmMap()"><div class="tele-head"><span class="tele-label">${ico('is-map', '<polygon points="3 7 9 4 15 7 21 4 21 17 15 20 9 17 3 20"/><path d="M9 4v13M15 7v13"/>')}แผนที่ไร่</span>${PL5_CHEV}</div><div class="tele-sub tabular">${mapSub}</div></button>
        <button type="button" class="tele-card${bad ? ' is-warn-card' : ''}" onclick="${nB ? 'openSat()' : 'openFarmMap()'}"><div class="tele-head"><span class="tele-label">${ico(bad ? 'is-sat-warn' : 'is-sat', '<path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m8 12 4 4 6-6-4-4Z"/><path d="m16 8 3-3"/><path d="M9 21a6 6 0 0 0-6-6"/>')}ดาวเทียม</span>${PL5_CHEV}</div><div class="tele-sub tabular">${satSub}</div></button></div>`;
      // น้ำในดิน: ซ่อนเมื่อทุกแปลงอยู่ช่วงใกล้ตัด (กติกาเดิม) · ขั้นตอน: ถึงคิว / รอตอบ
      let soil = '';
      if (nB && !gData.plots.every(p => isNearHarvest(p, calcDays(p.plant_date)))) {
        let sub = '', bar = '';
        if (!soilWx) { soilLoad(() => { if (curTab === 'all') render(); }); sub = soilErr ? 'แตะเพื่อลองใหม่' : 'กำลังคำนวณ…'; }
        else { const c = { wet: 0, ok: 0, dry1: 0, dry: 0, stop: 0, cut: 0, none: 0 }; gData.plots.forEach(p => { const r = soilCalc(p); if (r) c[r.st]++; });
          sub = ['ok', 'dry1', 'dry', 'wet', 'stop', 'cut'].filter(k => c[k]).map(k => ['ok', 'stop', 'cut'].includes(k) ? `${SOIL_ST[k][0]} <strong>${c[k]}</strong>` : `<span style="color:${SOIL_ST[k][1]};font-weight:700">${SOIL_ST[k][0]} ${c[k]}</span>`).join(' · ');
          const tot = c.ok + c.dry1 + c.dry + c.wet; if (tot) { const pc = Math.round(c.ok / tot * 100);
            bar = `<div class="soil-bar-wrap" aria-hidden="true"><div class="soil-bar-track"><div class="soil-bar-ok" style="width:${pc}%"></div><div class="soil-bar-dry" style="width:${100 - pc}%"></div></div><span style="font-size:11.5px;color:var(--ink-3)" class="tabular">${pc}% ชื้นพอ</span></div>`; } }
        soil = `<div class="status-row is-clickable" role="button" tabindex="0" onclick="openSoil()"><div class="status-row-left"><div class="status-icon-box is-water" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7l5.6 7.4a7 7 0 1 1-11.2 0L12 2.7z"/></svg></div>
          <div class="status-info"><div class="status-title-row"><span class="status-title">น้ำในดิน (ประมาณ)</span><span class="sec-badge is-muted">ค่าประมาณ</span></div><div class="status-sub tabular">${sub}</div>${bar}</div></div>${PL5_CHEV}</div>`;
      }
      let fc = { n: 0, q: 0 }; try { fc = flDueCount(); } catch (e) {}
      const flow = `<div class="status-row is-clickable" role="button" tabindex="0" onclick="openFlow()"><div class="status-row-left"><div class="status-icon-box ${fc.n ? 'is-due' : 'is-ok'}" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg></div>
        <div class="status-info"><div class="status-title-row"><span class="status-title">ขั้นตอนอ้อยใหม่ / อ้อยตอ</span></div><div class="tool-pills-row tabular">${fc.n ? `<span class="sec-badge is-due">ถึงคิว ${fc.n} งาน</span>` : '<span class="sec-badge is-ok">ไม่มีงานถึงคิว</span>'}${fc.q ? `<span class="sec-badge is-ask">? รอตอบ ${fc.q}</span>` : ''}</div></div></div>${PL5_CHEV}</div>`;
      return `<section><div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">เครื่องมือดูภาพรวมไร่</h2></div></div><div class="tools-wrap">${h}<div class="grouped-card">${soil}${flow}</div></div></section>`;
    }
    function pl5Html(rows) {
      const tot = rows.reduce((t, r) => t + num(r.p.area_rai), 0), nN = rows.filter(r => r.p.cane_type === 'อ้อยใหม่').length, nR = rows.length - nN;
      const nDue = rows.filter(r => pl5St(r.st) === 'due').length, nDo = rows.filter(r => pl5St(r.st) === 'doing').length;
      const chip = (f, t, cls) => `<button type="button" class="stat-mini-chip${cls ? ' ' + cls : ''}${pl5Fil === f ? ' is-active-filter' : ''}" onclick="pl5SetFil('${f}')">${t}</button>`;
      let h = `<section class="farm-strip"><div class="farm-strip-top tabular"><span class="farm-strip-main">${r1(tot)} ไร่ · ${rows.length} แปลง</span><span class="farm-strip-sub">อ้อยใหม่ ${nN} · อ้อยตอ ${nR}</span></div>
        <div class="farm-strip-pills tabular">${nDue ? chip('due', `ถึงคิว <strong>${nDue}</strong>`, 'is-due') : ''}${nDo ? chip('doing', `⏳ กำลังทำ <strong>${nDo}</strong>`, 'is-doing') : ''}${chip('new', `อ้อยใหม่ <strong>${nN}</strong>`)}${chip('ratoon', `อ้อยตอ <strong>${nR}</strong>`)}</div></section>`;
      h += pl5Tools();
      // พื้นที่
      const groups = [], idx = {};
      rows.forEach(r => { const l = plotLoc(r.p.plot_name); if (!(l in idx)) { idx[l] = groups.length; groups.push({ l, rows: [] }); } groups[idx[l]].rows.push(r); });
      const vis = groups.map(g => ({ ...g, show: g.rows.filter(r => pl5Match(r.p, r.st)) })).filter(g => g.show.length);
      const nShow = vis.reduce((t, g) => t + g.show.length, 0), allOpen = vis.length && vis.every(g => grpOpen.includes(g.l));
      const seg = (f, t) => `<button type="button" class="seg-btn${pl5Fil === f ? ' active' : ''}" onclick="pl5SetFil('${f}')">${t}</button>`;
      h += `<section><div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">แปลงแยกตามพื้นที่</h2><span class="sec-badge tabular">${pl5Fil === 'all' ? vis.length + ' พื้นที่' : nShow + ' แปลง'}</span></div>
        <span style="display:flex;gap:6px"><button type="button" class="sec-toggle-btn" onclick="switchTab('table')">ตาราง</button><button type="button" class="sec-toggle-btn" onclick="pl5AllZones(${allOpen ? 0 : 1})">${allOpen ? 'พับทั้งหมด' : 'กางทั้งหมด'}</button></span></div>
        <div class="seg-bar" role="tablist" style="margin-bottom:10px">${seg('all', 'ทั้งหมด')}${seg('due', 'ถึงคิว')}${seg('doing', 'กำลังทำ')}${seg('new', 'อ้อยใหม่')}${seg('ratoon', 'ตอ')}</div><div class="zone-stack">`;
      if (!vis.length) h += '<div class="empty-filter-box">ไม่พบแปลงที่ตรงกับตัวกรองนี้</div>';
      vis.forEach(g => {
        const open = grpOpen.includes(g.l), rai = g.rows.reduce((t, r) => t + num(r.p.area_rai), 0);
        const nD = g.rows.filter(r => pl5St(r.st) === 'doing').length, nU = g.rows.filter(r => pl5St(r.st) === 'due').length;
        const nS = satInfo ? g.rows.filter(r => { const x = satInfo.items.find(i => i.key === 'plot|' + r.p.plot_id); return x && x.st === 'bad'; }).length : 0;
        const ages = {}; g.rows.forEach(({ p }) => { const d = calcDays(p.plant_date), t = p.cane_type === 'อ้อยใหม่' ? 'อ้อยใหม่' : 'ตอ'; if (d !== null) (ages[t] = ages[t] || []).push(Math.floor(d / 30)); });
        const ageTxt = Object.keys(ages).map(t => { const a = ages[t], lo = Math.min(...a), hi = Math.max(...a); return `${t} ${lo === hi ? lo : lo + '–' + hi} ด.`; }).join(' · ');
        const pill = (nD ? `<span class="st-pill doing tabular">⏳ กำลังทำ ${nD}</span>` : '') + (nU ? `<span class="st-pill due tabular">ถึงคิว ${nU}</span>` : '') + (nS ? `<span class="st-pill due tabular">🛰️ ควรดู ${nS}</span>` : '');
        const pRow = ({ p, st }) => {
          const k = pl5St(st), pD = calcDays(p.plant_date), wD = calcDays(p.last_water_date), isNew = p.cane_type === 'อ้อยใหม่';
          const age = pD === null ? (isNew ? 'ยังไม่ปลูก' : '') : `${Math.floor(pD / 30)} ด.`, wc = waterChip(p, st, pD, wD);
          const wTxt = !wc || wD === null ? '' : wc.c === 'red' ? `<span class="u-pill-crit">🔴 ขาดน้ำ ${wD} วัน</span>` : wc.c === 'urg' ? `<span class="u-pill-warn">⚠️ น้ำ ${wD} วันก่อน</span>` : `<span class="water-ago u-sub">· น้ำ <span class="u-num">${wD}</span> วันก่อน</span>`;
          const tg = (plotTags(p).includes(TAG_SAND) ? '<span class="crop-tag">ทราย</span>' : '') + (watchesOf(p.plot_id).length ? '<span class="crop-tag" style="background:#F3EEFF;color:#5A2E8F">ฝากดู</span>' : '');
          const pp = k === 'doing' ? '<span class="st-pill doing">⏳ กำลังทำ</span>' : k === 'due' ? (wc && wc.c === 'red' ? '<span class="u-pill-crit">🔴 ถึงคิว</span>' : '<span class="u-pill-warn">⚠️ ถึงคิว</span>') : k === 'cut' ? '<span class="st-pill muted">ตัดแล้ว</span>' : '';
          return `<button type="button" class="plot-row${k === 'doing' ? ' st-doing' : k === 'due' ? ' st-due' : ''}" onclick="openDossier('${p.plot_id}')"><div class="plot-row-left"><div class="plot-name">${esc(p.plot_name)}</div>
            <div class="plot-meta-line tabular"><span class="plot-rai u-num">${esc(p.area_rai)} ไร่</span><span class="crop-tag ${isNew ? 'is-new' : 'is-ratoon'}">${isNew ? 'อ้อยใหม่' : 'ตอ'}${age ? ` <span class="u-num">${age}</span>` : ''}</span>${wTxt}${tg}</div></div><div class="plot-row-right">${pp}${PL5_CHEV}</div></button>`; };
        // พื้นที่มีแปลงเดียว (เช่น แปดไร่) = ไม่มีหัวกาง/หุบ แสดงแถวแปลงเลย (24 พ.ย. 69 ผู้ใช้: "แปดไร่ขึ้นสองครั้ง กางหุบสับสน")
        if (g.rows.length === 1) { h += `<div class="zone-card is-open is-one${nD ? ' has-doing' : nU || nS ? ' has-due' : ''}"><div class="zone-plots">${g.show.map(pRow).join('')}</div>${nS ? `<div class="zone-one-sat">${pill}</div>` : ''}</div>`; return; }
        h += `<div class="zone-card${open ? ' is-open' : ''}${nD ? ' has-doing' : nU || nS ? ' has-due' : ''}"><button type="button" class="zone-head" aria-expanded="${open}" onclick="tglGrp('${qa(g.l)}')"><div class="zone-head-left"><div class="zone-title-line"><span class="zone-name">${esc(g.l)}</span>${pill}</div>
          <div class="zone-meta tabular">${g.rows.length} แปลง · ${r1(rai)} ไร่${ageTxt ? ' · ' + ageTxt : ''}</div></div><span class="chev zone-chev"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></button>`;
        if (open) h += `<div class="zone-plots">${g.show.map(pRow).join('')}</div>`;
        h += '</div>';
      });
      return `<div class="pl5-stack">${h}</div></section></div>`;
    }

    // ===== หน้ารายละเอียดแปลง v5 (ใช้ข้อมูลที่ openDossier คำนวณแล้ว) =====
    function pl5Cat(el) { const c = el.closest('.cat-acc'); c.classList.toggle('is-open'); c.querySelector('.cat-acc-body').classList.toggle('is-hidden'); }
    function pl5CatAll(btn) { const box = btn.closest('section').querySelectorAll('.cat-acc'), open = [...box].every(c => c.classList.contains('is-open'));
      box.forEach(c => { c.classList.toggle('is-open', !open); c.querySelector('.cat-acc-body').classList.toggle('is-hidden', open); }); btn.textContent = open ? 'กางทั้งหมด' : 'พับทั้งหมด'; }
    function pl5Dossier(o) {
      const { p, an, ageD, ageM, wD, tags, trac, plant, subFert, weed, labor, waterDates, sprayList, fertList, harvList, totalSprayTanks, totalFertBags, totalTons, totalTrips, used, steps, extraHtml } = o;
      const pid = p.plot_id, pn = qa(p.plot_name), isNew = p.cane_type === 'อ้อยใหม่';
      const ds = v => { const m = String(v || '').match(/(\d\d)\/(\d\d)\/(\d{4})/); return m ? dShort(beToISO(m[0])) : ''; };
      const dsy = v => { const m = String(v || '').match(/(\d\d)\/(\d\d)\/(\d{4})/); return m ? `${dShort(beToISO(m[0]))} ${String(+m[3]).slice(2)}` : ''; };
      const paren = v => (String(v).match(/\(([^)]*)\)\s*$/) || [])[1] || '';
      const stP = an.isOngoing ? '<span class="st-pill doing">⏳ กำลังทำ</span>' : an.isUrg ? '<span class="st-pill due">ถึงคิว</span>' : an.isHarvested ? '<span class="st-pill muted">ตัดแล้ว</span>' : '<span class="st-pill muted">ปกติ</span>';
      const variety = p.cane_variety && p.cane_variety !== 'nan' ? esc(p.cane_variety) : '-';
      let h = `<section class="plot-hero"><div class="plot-hero-top"><h1 class="plot-hero-title">${esc(p.plot_name)}</h1>${stP}</div>
        <div class="plot-hero-meta tabular"><strong>${esc(p.area_rai)} ไร่</strong><span class="meta-dot">·</span><span>${isNew ? '🌱' : '🌿'} ${esc(p.cane_type || '')}</span><span class="meta-dot">·</span><span>พันธุ์ ${variety}</span></div>
        ${tags.includes(TAG_SAND) || tags.includes('น้ำขังง่าย') ? `<div class="tool-pills-row" style="margin-top:6px">${tags.includes(TAG_SAND) ? '<span class="sec-badge is-due">ดินทราย แห้งง่าย</span>' : ''}${tags.includes('น้ำขังง่าย') ? '<span class="sec-badge" style="background:var(--water-soft);color:var(--water)">💧 น้ำขังง่าย</span>' : ''}</div>` : ''}</section>`;
      // ตัวเลขหลัก + ถัดไป
      const pD = calcDays(p.plant_date), wc = (() => { try { return waterChip(p, an, pD, wD); } catch (e) { return null; } })();
      const kpi = (k, v, cls) => `<div class="kpi-box${cls ? ' ' + cls : ''}"><span class="kpi-label">${k}</span><span class="kpi-val">${v}</span></div>`;
      const next = an.isOngoing ? 'ลุยงานที่ค้างให้จบ (เสร็จแล้วกดปุ่ม งานเสร็จ)' : an.next ? esc(String(plain(an.next)).replace(/^[^\p{L}\d]+/u, '')) : '';
      const note = (p.status_note && p.status_note !== 'nan' && p.status_note !== '-') ? plain(p.status_note.replace('[กำลังทำ]', '')).replace(/\s*\|\s*/g, ' · ').replace(/(\d\d)\/(\d\d)\/(\d{4})/g, m => dShort(beToISO(m))).trim() : '';
      const W = watchesOf(pid);
      const wKpiCls = wc && wc.c === 'red' ? 'is-crit' : wc && wc.c === 'urg' ? 'is-due' : '';
      const wKpiVal = wD !== null ? `${wc && wc.c === 'red' ? '🔴 ' : wc && wc.c === 'urg' ? '⚠️ ' : ''}${wD === 0 ? 'วันนี้' : wD + ' วันก่อน'}` : 'ยังไม่มี';
      h += `<section style="display:flex;flex-direction:column;gap:8px"><div class="kpi-3-grid tabular">${kpi(isNew ? 'อายุจากปลูก' : 'อายุตอ', ageM !== null ? (ageM ? ageM + ' เดือน' : ageD + ' วัน') : (isNew ? 'ยังไม่ปลูก' : '—'))}${kpi('น้ำล่าสุด', wKpiVal, wKpiCls)}${kpi('ฉีดยารวม', totalSprayTanks ? r1(totalSprayTanks) + ' ถัง' : '0 ถัง')}</div>
        ${next || note || W.length ? `<div class="task-card ${an.isOngoing ? 'st-doing' : an.isUrg ? 'st-due' : 'st-ok'}"><div class="next-card-row"><div style="min-width:0;flex:1">
          ${an.isOngoing && note ? `<div class="next-kicker">กำลังทำ</div><div class="next-text" style="font-weight:600;margin-bottom:4px">${esc(note)}</div>` : ''}
          ${next ? `<div class="next-kicker">ถัดไป</div><div class="next-text">${next}</div>` : ''}
          ${!an.isOngoing && note ? `<div class="an-l4" style="margin-top:3px">ล่าสุด: ${esc(note)}</div>` : ''}
          ${W.map(w => `<div class="an-l3" style="margin-top:4px;color:#5A2E8F">👁 ฝากดู: ${esc(w.reason)}${w.note ? ' · ' + esc(w.note) : ''}</div>`).join('')}</div>
          ${an.isOngoing ? `<button type="button" class="task-inline-btn is-solid" onclick="openAct('${pid}','${pn}','finish')">งานเสร็จ</button>` : ''}</div></div>` : ''}</section>`;
      h += `<section class="action-pair-wrap"><div class="action-pair"><button type="button" class="act-btn is-primary" onclick="openAct('${pid}','${pn}','new')">+ จดงานแปลงนี้</button>
        <button type="button" class="act-btn" onclick="openFarmMap('${pid}', ${p.boundary ? 'false' : 'true'})"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 7 9 4 15 7 21 4 21 17 15 20 9 17 3 20"/><path d="M9 4v13M15 7v13"/></svg><span>${p.boundary ? 'ดูบนแผนที่' : 'วาดแนวแปลง'}</span></button></div>
        <div class="map-measure-note tabular" style="display:flex;justify-content:space-between;gap:8px"><span>${p.boundary && num(p.map_rai) ? 'วัดจากแนวบนแผนที่ได้ ' + fmtRai(num(p.map_rai) * 1600) : ''}</span><button type="button" class="sec-toggle-btn" onclick="openWatch('${pid}')">+ ฝากดูแปลงนี้</button></div></section>`;
      h += `<section><div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">วิเคราะห์แปลงนี้</h2></div><span class="sec-badge is-muted">ดาวเทียม + ฝน</span></div><div class="grouped-card" id="dsAna"></div></section>`;
      // หมวดงาน
      const cat = (key, title, badge, sum, body, right) => `<div class="cat-acc" data-k="${key}"><div class="cat-acc-head" role="button" tabindex="0" onclick="pl5Cat(this)"><div class="cat-acc-left"><div class="cat-acc-title-row"><span class="cat-acc-title">${title}</span>${badge || ''}</div><div class="cat-acc-sum tabular">${sum}</div></div><div class="cat-acc-right">${right || ''}${PL5_DOWN}</div></div><div class="cat-acc-body is-hidden tabular">${body}</div></div>`;
      const sub = (t, m, d, tg) => `<div class="sub-row"><div class="sub-row-left"><div class="sub-row-title"><span>${t}</span>${tg || ''}</div>${m ? `<div class="sub-row-meta">${m}</div>` : ''}</div><span class="step-date">${d}</span></div>`;
      const empty = t => `<div class="cat-empty-note">${t}</div>`;
      const badge = (t, c) => `<span class="sec-badge ${c || 'is-muted'} tabular">${t}</span>`;
      // 1) เตรียมดิน: ขั้นหลัก ✓/○ + งานรถเสริม ★
      const MAIN = ['ผาน 7', 'ริปเปอร์', 'ผาน 4', 'ชักร่อง', 'อุ้มร่อง', 'ครูดร่อง'];
      const main = steps.filter(k => MAIN.includes(k)), extra = steps.filter(k => !MAIN.includes(k));
      const arr = k => k === 'ชักร่อง' ? plant : (trac[k] || []);
      const isDone = k => arr(k).length || (k === 'ชักร่อง' && p.plant_date);
      const nDone = main.filter(isDone).length;
      const stepRow = (k, star) => { const a = arr(k), lbl = esc(TRAC_LBL[k] || k);
        if (a.length) { const r = dRange(a), last = a[a.length - 1]; return `<div class="step-item"><div class="step-item-left"><span class="step-mark ${star ? 'extra' : 'done'}">${star ? '★' : '✓'}</span><div><div class="step-name">${lbl}</div><div class="step-meta">${esc([paren(last), r.length > 1 ? r.length + ' ช่วง' : ''].filter(Boolean).join(' · ')) || '&nbsp;'}${star ? ' · งานบำรุงเสริม' : ''}</div></div></div><span class="step-date">${dsy(last)}</span></div>`; }
        if (k === 'ชักร่อง' && p.plant_date) return `<div class="step-item"><div class="step-item-left"><span class="step-mark done">✓</span><div><div class="step-name">${lbl}</div><div class="step-meta">จากวันปลูก</div></div></div><span class="step-date">${dsy(p.plant_date)}</span></div>`;
        return `<div class="step-item is-pending"><div class="step-item-left"><span class="step-mark pending">○</span><div><div class="step-name">${lbl}</div><div class="step-meta">ยังไม่มีบันทึก</div></div></div><span class="step-date">รอทำ</span></div>`; };
      let prep = `<div class="step-progress-bar tabular"><div class="step-segments">${main.map(k => `<span class="step-seg${isDone(k) ? ' is-done' : ''}"></span>`).join('')}</div><span style="font-size:12px;font-weight:600;color:var(--brand-dark)">ทำแล้ว ${nDone}/${main.length} ขั้นหลัก</span></div><div class="step-list tabular">`;
      prep += main.map(k => stepRow(k)).join('') + extra.map(k => stepRow(k, 1)).join('');
      prep += subFert.length ? `<div class="step-item"><div class="step-item-left"><span class="step-mark done">✓</span><div><div class="step-name">ฝังปุ๋ย</div><div class="step-meta">${esc(paren(subFert[subFert.length - 1]))}</div></div></div><span class="step-date">${dsy(subFert[subFert.length - 1])}</span></div>`
        : '<div class="step-item is-pending"><div class="step-item-left"><span class="step-mark pending">○</span><div><div class="step-name">ฝังปุ๋ย</div><div class="step-meta">ยังไม่มีบันทึก</div></div></div><span class="step-date">รอทำ</span></div>';
      prep += weed.map(w => { const m = String(w).match(/^(\S+): (.*)$/); return `<div class="step-item"><div class="step-item-left"><span class="step-mark extra">★</span><div><div class="step-name">${esc(m ? m[2] : w)}</div><div class="step-meta">งานรถบำรุงเสริม</div></div></div><span class="step-date">${dsy(m ? m[1] : '')}</span></div>`; }).join('') + '</div>';
      const prepSum = main.map(k => esc((TRAC_LBL[k] || k).replace(/\s*\(.*\)$/, '')) + (isDone(k) ? ' ✓' : '')).join(' · ');
      let cats = cat('prep', 'เตรียมดิน / ปลูก / รถบำรุง', badge(`ทำแล้ว ${nDone}/${main.length} ขั้น`, nDone === main.length ? 'is-ok' : 'is-muted'), prepSum, prep);
      // 2) น้ำ & ฝน (ใหม่ → เก่า)
      const wr = dRange(waterDates).reverse();
      cats += cat('water', 'น้ำ & ฝน', wr.length ? badge(`${wr.length} รอบ`) : '', wr.length ? `ล่าสุด ${p.last_water_date ? dShort(beToISO(p.last_water_date)) : ds(wr[0])}` : 'ยังไม่มีประวัติ',
        wr.length ? wr.map((w, i) => { const m = String(w).match(/^(.*?)\s*\((.*)\)$/) || [w, w, ''], rg = String(m[1]).split('–'), end = rg[rg.length - 1], rain = /ฝน/.test(m[2]);
          return sub(`รอบ ${wr.length - i}`, esc(String(m[2]).replace(/^[^\p{L}]+/u, '')), rg.length > 1 ? `${+rg[0].slice(0, 2)}–${ds(end)}` : ds(end), `<span class="work-tag ${rain ? 'rain' : 'water'}">${rain ? '🌧 ฝนตก' : 'ขึ้นน้ำ'}</span>`); }).join('') : empty('ยังไม่มีบันทึกน้ำ/ฝน'));
      // 3) ปุ๋ย 4) ฉีดยา 5) งานคน
      const lst = a => a.slice().reverse().map(x => sub(esc(x.t) + (x.q ? ` <b>${esc(x.q)}</b>` : ''), x.who ? esc(x.who) : '', dsy(x.d))).join('');
      const lastF = fertList[fertList.length - 1];
      cats += cat('fert', 'ใส่ปุ๋ย / บำรุง', fertList.length ? badge(`${fertList.length} ครั้ง`) : '', fertList.length ? `${totalFertBags ? `รวม ~${r1(totalFertBags)} กระสอบ · ` : ''}ล่าสุด ${dsy(lastF.d)} ${esc(lastF.t)}` : 'ยังไม่มีประวัติ', fertList.length ? lst(fertList) : empty('ยังไม่มีบันทึกการใส่ปุ๋ยในแปลงนี้'));
      const uk = Object.keys(used), lastS = sprayList[sprayList.length - 1];
      const sprayDoing = an.isOngoing && /ฉีด/.test(note);
      cats += cat('spray', 'ฉีดยาคุมหญ้า', (sprayList.length ? badge(`${sprayList.length} ครั้ง`) : '') + (sprayDoing ? '<span class="st-pill doing">⏳ กำลังทำ</span>' : ''), sprayList.length ? `${dsy(lastS.d)} ${esc(lastS.t)}${lastS.who ? ' · ' + esc(lastS.who) : ''}` : 'ยังไม่มีประวัติ',
        (sprayList.length ? lst(sprayList) : empty('ยังไม่มีบันทึกการฉีดยา')) + (uk.length ? `<div class="sub-row" style="background:#F6F8F6"><div class="sub-row-left"><div class="sub-row-title">ยา / ปุ๋ย ที่ใช้จริง (จากสต็อก)</div><div class="sub-row-meta">${uk.map(n => `${esc(n)} <b>${fmtQty(invItem(n) || { unit: '' }, used[n])}</b>`).join(' · ')}</div></div></div>` : ''));
      if (labor.length) cats += cat('labor', 'งานคน: ถากหญ้า / ซ่อมอ้อย', badge(`${labor.length} ครั้ง`), ['ถากหญ้า', 'ซ่อมอ้อย'].map(t => { const n = labor.filter(x => x.k === t).length; return n ? `${t} ${n} ครั้ง` : ''; }).filter(Boolean).join(' · ') || `${labor.length} ครั้ง`,
        labor.slice().reverse().map(x => { const v = String(x.v).replace(/<[^>]+>/g, ''), m = v.match(/^(\d\d\/\d\d\/\d{4})\s*:?\s*(.*)$/), t = (m ? m[2] : v).split(/\s+โดย\s+/); return sub(esc(t[0] || x.k), t[1] ? esc(t[1]) : '', dsy(m ? m[1] : '')); }).join(''));
      // 6) ตัดอ้อย 7) ผลผลิต
      const lastH = harvList[harvList.length - 1];
      cats += cat('cut', 'ตัดอ้อย & ส่งโรงงาน', harvList.length ? badge(`${harvList.length} ครั้ง`) : '', harvList.length ? (totalTons ? `${r1(totalTons)} ตัน · ${(totalTons / parseFloat(p.area_rai || 1)).toFixed(1)} ตัน/ไร่${totalTrips ? ' · ' + totalTrips + ' เที่ยว' : ''}` : `ล่าสุด ${dsy(lastH.d)} ${esc(lastH.t)}${lastH.who ? ' · ' + esc(lastH.who) : ''}`) : 'ยังไม่ตัดฤดูนี้', harvList.length ? lst(harvList) : empty('ยังไม่มีประวัติตัดอ้อย'));
      const Y = (gData.yields || []).filter(y => y.plot_id === pid).sort((a, b) => (beToISO(b.cut_date) || '').localeCompare(beToISO(a.cut_date) || ''));
      const yt = Y.reduce((t, y) => t + num(y.tons), 0);
      cats += cat('yield', `⚖️ ผลผลิตส่งโรงงาน (${Y.length})`, '', Y.length ? `รวม ${r1(yt)} ตัน` : 'ยังไม่มี · ตัดเสร็จแล้วรู้น้ำหนักจากโรงงาน กด + บันทึก',
        (Y.length ? Y.map(y => { const r = ylRai(y), tpr = r > 0 ? (num(y.tons) / r).toFixed(2) : '-';
          return `<div class="sub-row"><div class="sub-row-left"><div class="sub-row-title">${num(y.tons)} ตัน · ${tpr} ตัน/ไร่${num(y.ccs) ? ' · CCS ' + num(y.ccs) : ''}</div><div class="sub-row-meta">${esc(y.stage || '')} · ${esc(y.season || '')}${y.cut_date ? ' · ตัด ' + esc(dsy(y.cut_date)) : ''}${y.note ? ' · ' + esc(y.note) : ''}</div>
            <div style="display:flex;gap:6px;margin-top:6px"><button type="button" class="task-inline-btn" onclick="openYield('${pid}','${qa(y.yield_id)}')">แก้</button><button type="button" class="task-inline-btn" style="color:#B42318" onclick="delYield('${qa(y.yield_id)}','${pid}')">ลบ</button></div></div></div>`; }).join('') : empty('ยังไม่มี · พอตัดเสร็จและรู้น้ำหนักจากโรงงาน กดปุ่ม + บันทึกผลผลิต'))
        + ((gData.yields || []).length ? `<div style="padding:8px 12px"><div class="an-l1" style="margin-bottom:4px">เทียบทั้งไร่ (ทุกแปลงที่บันทึก)</div>${yieldCompareHtml()}</div>` : ''),
        `<button type="button" class="task-inline-btn is-doing" onclick="event.stopPropagation();openYield('${pid}')">+ บันทึกผลผลิต</button>`);
      h += `<section><div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">หมวดงานในแปลง</h2></div><button type="button" class="sec-toggle-btn" onclick="pl5CatAll(this)">กางทั้งหมด</button></div><div class="grouped-card">${cats}</div></section>`;
      if (extraHtml) h += `<section>${extraHtml}</section>`;
      h += `<section><div class="sec-head"><div class="sec-title-wrap"><h2 class="sec-title">ประวัติงาน</h2></div></div><div id="dsHist"></div></section>`;
      return h;
    }
    function pl5Hist(pid, el) {
      const { sumHtml, tabsHtml, runs, visRuns, moreHtml } = dsHistPrep(pid);
      const TAG = { 'ฉีดยา': 'spray', 'ขึ้นน้ำ': 'water', 'รถไถ': 'tractor', 'ตัดอ้อย': 'cut', 'ใส่ปุ๋ย': 'fert', 'ฝนตก': 'rain', 'งานคน': 'labor' };
      let h = sumHtml + tabsHtml;
      const byY = []; visRuns.forEach(r => { const y = new Date(r.b).getFullYear() + 543; let g = byY.find(x => x.y === y); if (!g) byY.push(g = { y, r: [] }); g.r.push(r); });
      if (!runs.length) h += '<div class="grouped-card"><div style="padding:16px;text-align:center;color:var(--ink-3);font-size:13.5px">ยังไม่มีประวัติในหมวดนี้</div></div>';
      byY.forEach(G => {
        h += `<div class="grouped-card" style="margin-bottom:10px"><div class="tl-year-bar tabular"><span>ปี ${G.y}</span><span>${G.r.length} แถว</span></div>`;
        G.r.forEach(r => {
          const l = r.items[0].l, lb = grpLabel(l), rain = l.activity_group === 'ฝนตก', A = new Date(r.a), B = new Date(r.b);
          const dt = r.a === r.b ? `${B.getDate()} ${TH_MON[B.getMonth()]}` : A.getMonth() === B.getMonth() ? `${A.getDate()}–${B.getDate()} ${TH_MON[B.getMonth()]}` : `${A.getDate()} ${TH_MON[A.getMonth()]}–${B.getDate()} ${TH_MON[B.getMonth()]}`;
          const qs = r.items.map(x => String(x.l.quantity || '').match(/^([\d.]+)\s*(\S+)$/)).filter(Boolean), qu = qs.length && qs.every(m => m[2] === qs[0][2]) ? `${r1(qs.reduce((a, m) => a + parseFloat(m[1]), 0))} ${qs[0][2]}` : '';
          const key = r.k + r.b, op = dsOpen[key], mmS = rain ? r.items.reduce((t, x) => t + (parseFloat((String(x.l.remark).match(/~?([\d.]+)\s*มม/) || [])[1]) || 0), 0) : 0;
          const who = [l.operator, eqS(l.equipment)].filter(v => v && v !== '-' && v !== 'ธรรมชาติ').map(esc).join(' · ');
          const chs = l.activity_group === 'ฉีดยา' ? logChems(r.items.map(x => x.l)) : '';
          const ongo = /กำลังทำ/.test(String(l.remark || '')) && !/เสร็จ/.test(String(l.remark || ''));
          const title = rain ? (mmS ? `~${r1(mmS)} มม.` : 'ฝนตก') : esc(l.activity_detail === '-' ? lb : l.activity_detail);
          const det = [qu ? `<b>${esc(qu)}</b>` : '', who, chs ? esc(chs) : ''].filter(Boolean).join(' · ');
          h += `<div class="tl-item${op ? ' is-menu-open' : ''}"><div class="tl-row" data-k="${esc(key)}" onclick="dsOpen[this.dataset.k]=!dsOpen[this.dataset.k];dsHist('${pid}')">
            <div class="tl-date-col tabular"><span class="tl-date-main">${dt}</span><span class="tl-date-year">${String(G.y).slice(2)}</span>${r.items.length > 1 ? `<span class="tl-span-pill">${r.items.length} วัน</span>` : ''}</div>
            <div class="tl-work-col"><div class="tl-tag-line"><span class="work-tag ${TAG[rain ? 'ฝนตก' : lb] || 'tractor'}">${rain ? '🌧 ฝนตก' : esc(lb)}</span>${ongo ? '<span class="st-pill doing" style="padding:1px 7px">⏳ กำลังทำ</span>' : ''}</div><div class="tl-work-title">${title}</div>${det ? `<div class="tl-work-detail">${det}</div>` : ''}</div>
            <button type="button" class="tl-more-btn" aria-label="ดู/แก้ไข" aria-expanded="${!!op}">${op ? '⌃' : '⋯'}</button></div>`;
          if (op) h += `<div class="ds-x" style="margin:0 10px 10px;border-radius:10px;border-top:1px solid #1F5E3B">${r.items.map(x => { const q = x.l.quantity && x.l.quantity !== '-' ? ` · <b>${esc(x.l.quantity)}</b>` : '', hr = hireOf(x.l) ? ` · ${esc(hireTxt(hireOf(x.l)))}` : '', xc = r.items.length > 1 && x.l.activity_group === 'ฉีดยา' ? logChems([x.l]) : '';
            const eo = calLogOpen === x.l.log_id;
            return `<div class="ds-xi" onclick="event.stopPropagation();dsEdit('${pid}','${qa(x.l.log_id)}')"><div><b>${dsD(x.t, 1)}</b>${q}${hr}${xc ? `<small>${esc(xc)}</small>` : ''}<small>${esc(rmkClean(x.l.remark)) || '–'}</small></div><span>${eo ? 'ปิด ⌃' : 'แก้ไข / ลบ ›'}</span></div>${eo ? `<div class="ds-ed" onclick="event.stopPropagation()">${calEditHtml({ logs: [x.l] }, id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id)}</div>` : ''}`; }).join('')}</div>`;
          h += '</div>';
        });
        h += '</div>';
      });
      el.innerHTML = h + moreHtml;
    }

    // ===== ประวัติงานในหน้าดูแปลง: รายการบรรทัดเดียว · วันติดกันงานเดียวกันรวมเป็นแถวเดียว · แตะ = กางรายวัน · ฝนแยกตัวกรอง =====
    function grpLabel(l) { const g = l.activity_group, d = l.activity_detail || ''; if (g === 'ใส่ปุ๋ย' && /ซ่อม|ถาก|ตัดพันธุ์|ปลูกอ้อย/.test(d)) return 'งานคน'; if (g === 'รถไถเตรียมดิน/บำรุง') return 'รถไถ'; return g; }
    function rmkClean(r) { return String(r || '').replace(/\[✅เสร็จสิ้น\]\s*/, '').replace(/\s*\(ย้อนหลังจากไฟล์จดมือ\)/, '').trim(); }
    const DS_COL = { 'ขึ้นน้ำ': '#1D6FB8', 'ฉีดยา': '#B42318', 'รถไถ': '#9A6700', 'งานคน': '#1F7A45', 'ตัดอ้อย': '#7A2E0E', 'ใส่ปุ๋ย': '#6B4E16', 'ฝนตก': '#6B736E' };
    let dsFilt = 'all', dsOpen = {}, dsHistAll = false;
    function dsHistCat(l) {
      const lb = grpLabel(l);
      if (l.activity_group === 'ฝนตก') return 'rain';
      if (lb === 'ขึ้นน้ำ') return 'water';
      if (lb === 'ฉีดยา') return 'spray';
      if (lb === 'รถไถ') return 'tractor';
      if (lb === 'ใส่ปุ๋ย' || lb === 'งานคน') return 'fert';
      return 'other';
    }
    function dsHistGroup(list) {
      const runs = [], lastOf = {}; // งานเดียวกันห่างไม่เกิน 2 วัน (วันเว้นวันก็รวม) = แถวเดียว แม้มีงานอื่นคั่น
      list.forEach(x => { const k = [x.l.activity_group, x.l.activity_detail, x.l.operator, x.l.equipment].join('|');
        const g = lastOf[k]; if (g && g.a - x.t <= 2 * 864e5) { g.a = x.t; g.items.push(x); } else runs.push(lastOf[k] = { k, a: x.t, b: x.t, items: [x] }); });
      return runs;
    }
    function dsHistPrep(pid) {
      const all = gData.activities.filter(a => a.plot_id === pid).map(l => ({ l, t: dsT(l) })).sort((a, b) => b.t - a.t);
      const allRuns = dsHistGroup(all);
      const cntRun = cat => allRuns.filter(r => dsHistCat(r.items[0].l) === cat).length;
      const nWater = cntRun('water'), nSpray = cntRun('spray'), nTrac = cntRun('tractor'), nFert = cntRun('fert'), nRain = cntRun('rain');
      const sprayTanks = r1(all.filter(x => x.l.activity_group === 'ฉีดยา').reduce((t, x) => {
        const m = String(x.l.quantity || '').match(/(\d+(?:\.\d+)?)/); return t + (m ? parseFloat(m[1]) : 0);
      }, 0));
      const sumHtml = `<div class="ds-hist-sum tabular">ขึ้นน้ำ <b>${nWater}</b> ครั้ง · ฉีดยา <b>${nSpray}</b> รอบ/<b>${sprayTanks}</b> ถัง · รถไถ <b>${nTrac}</b> · ปุ๋ย/งานคน <b>${nFert}</b></div>`;
      const tabs = [['all', 'ทั้งหมด', allRuns.length], ['water', 'ขึ้นน้ำ', nWater], ['spray', 'ฉีดยา', nSpray], ['tractor', 'รถไถ', nTrac], ['fert', 'ปุ๋ย/งานคน', nFert], ['rain', '🌧 ฝน', nRain]];
      const tabsHtml = `<div class="ds-hist-tabs" role="tablist">${tabs.map(([v, t, n]) => `<button type="button" role="tab" aria-selected="${dsFilt === v}" class="${dsFilt === v ? 'active' : ''}" onclick="dsFilt='${v}';dsHistAll=false;dsHist('${pid}')">${t} <span class="seg-cnt tabular">${n}</span></button>`).join('')}</div>`;
      const L = dsFilt === 'all' ? all : all.filter(x => dsHistCat(x.l) === dsFilt);
      const runs = dsHistGroup(L);
      const visRuns = dsHistAll ? runs : runs.slice(0, 6);
      const moreHtml = runs.length > 6 ? `<button type="button" class="ds-hist-more" onclick="dsHistAll=!dsHistAll;dsHist('${pid}')">${dsHistAll ? 'ย่อ' : `ดูประวัติทั้งหมด (${runs.length} รายการ)`}</button>` : '';
      return { sumHtml, tabsHtml, runs, visRuns, moreHtml };
    }
    function dsT(l) { const m = String(l.timestamp).match(/^(\d\d)\/(\d\d)\/(\d{4})/); return m ? new Date(+m[3] - 543, +m[2] - 1, +m[1]).getTime() : 0; }
    function dsD(t, yr) { const d = new Date(t); return `${d.getDate()} ${TH_MON[d.getMonth()]}${yr ? ' ' + String(d.getFullYear() + 543).slice(2) : ''}`; }
    function dsHist(pid) {
      const el = $('dsHist'); if (!el) return;
      if (PLOTS_V) return pl5Hist(pid, el); // หน้าแปลง v5
      const { sumHtml, tabsHtml, runs, visRuns, moreHtml } = dsHistPrep(pid);
      let h = sumHtml + tabsHtml, yr = '';
      visRuns.forEach((r, i) => {
        const l = r.items[0].l, lb = grpLabel(l), y = new Date(r.b).getFullYear() + 543;
        if (y !== yr) { yr = y; h += `<div class="ds-y">${y}</div>`; }
        const dt = r.a === r.b ? dsD(r.b) : new Date(r.a).getMonth() === new Date(r.b).getMonth() ? `${new Date(r.a).getDate()}–${dsD(r.b)}` : `${dsD(r.a)} – ${dsD(r.b)}`;
        const qs = r.items.map(x => String(x.l.quantity || '').match(/^([\d.]+)\s*(\S+)$/)).filter(Boolean), qu = qs.length && qs.every(m => m[2] === qs[0][2]) ? `${r1(qs.reduce((a, m) => a + parseFloat(m[1]), 0))} ${qs[0][2]}` : '';
        const key = r.k + r.b, op = dsOpen[key], rain = l.activity_group === 'ฝนตก', mmS = rain ? r.items.reduce((t, x) => t + (parseFloat((String(x.l.remark).match(/~?([\d.]+)\s*มม/) || [])[1]) || 0), 0) : 0, mm = mmS ? (r.items.length > 1 ? 'รวม ' : '') + r1(mmS) : '';
        const who = [l.operator, eqS(l.equipment)].filter(v => v && v !== '-' && v !== 'ธรรมชาติ').map(esc).join(' · ');
        const chs = l.activity_group === 'ฉีดยา' ? logChems(r.items.map(x => x.l)) : ''; // E4: แถวฉีดยาโชว์ยาด้วย (ถังอยู่ช่องขวา)
        h += `<div class="ds-r${rain ? ' rain' : ''}${op ? ' op' : ''}" onclick="dsOpen[this.dataset.k]=!dsOpen[this.dataset.k];dsHist('${pid}')" data-k="${esc(key)}">
          <div class="ds-d">${dt}${r.items.length > 1 ? `<small>${r.items.length} วัน</small>` : ''}</div>
          <div class="ds-m"><span class="ds-g" style="color:${DS_COL[lb] || '#4A524D'}">${rain ? '🌧 ฝนตก' : esc(lb)}</span> <b>${rain ? (mm ? `~${mm} มม.` : '') : esc(l.activity_detail === '-' ? '' : l.activity_detail)}</b>${who ? `<small>${who}</small>` : ''}${chs ? `<small style="white-space:normal">${esc(chs)}</small>` : ''}</div>
          <div class="ds-q">${qu ? esc(qu) : ''}<span>${op ? '⌃' : '›'}</span></div></div>`;
        if (op) h += `<div class="ds-x">${r.items.map(x => { const q = x.l.quantity && x.l.quantity !== '-' ? ` · <b>${esc(x.l.quantity)}</b>` : '', hr = hireOf(x.l) ? ` · ${esc(hireTxt(hireOf(x.l)))}` : '', xc = r.items.length > 1 && x.l.activity_group === 'ฉีดยา' ? logChems([x.l]) : '';
          const eo = calLogOpen === x.l.log_id;
          return `<div class="ds-xi" onclick="event.stopPropagation();dsEdit('${pid}','${qa(x.l.log_id)}')"><div><b>${dsD(x.t, 1)}</b>${q}${hr}${xc ? `<small>${esc(xc)}</small>` : ''}<small>${esc(rmkClean(x.l.remark)) || '–'}</small></div><span>${eo ? 'ปิด ⌃' : 'แก้ไข ›'}</span></div>${eo ? `<div class="ds-ed" onclick="event.stopPropagation()">${calEditHtml({ logs: [x.l] }, id => ((gData.plots || []).find(p => p.plot_id === id) || {}).plot_name || id)}</div>` : ''}`; }).join('')}</div>`;
      });
      el.innerHTML = h + (runs.length ? moreHtml : '<div class="text-center text-muted small py-3">ยังไม่มีข้อมูล</div>');
    }

    function an0Harv(p) { try { return !!analyze(p).isHarvested; } catch (e) { return false; } }
    // 🌱 เริ่มฤดูใหม่: แผ่นล่างเลือกรอบ (ตอ/ปลูกใหม่) + วันเริ่ม → startNewSeason
    let nsType = 'อ้อยตอ';
    function nsOpen(pid, harvISO) {
      const p = (gData.plots || []).find(x => x.plot_id === pid); if (!p) return;
      let el = $('nsSheet'); if (el) el.remove();
      el = document.createElement('div'); el.id = 'nsSheet'; el.className = 'td5';
      el.style.cssText = 'position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.4);display:flex;align-items:flex-end';
      nsType = 'อ้อยตอ';
      const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      el.innerHTML = `<div style="background:#fff;width:100%;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom))">
        <div style="font-weight:700;font-size:18px;color:#1F5E3B">🌱 เริ่มฤดูใหม่</div>
        <div class="vh-s" style="margin:4px 0 12px">${esc(p.plot_name)} · เดิม: ${esc(p.cane_type || '-')}</div>
        <div class="vh-2b" style="margin-bottom:12px"><button type="button" id="nsT1" class="bigbtn bigbtn-main" style="min-height:46px" onclick="nsPick('อ้อยตอ')">อ้อยตอ (ไว้ตอ)</button><button type="button" id="nsT2" class="bigbtn bigbtn-out" style="min-height:46px" onclick="nsPick('อ้อยใหม่')">อ้อยใหม่ (รื้อตอปลูกใหม่)</button></div>
        <label class="vh-fr"><span>วันเริ่มรอบใหม่</span><input class="vh-in" type="date" id="nsDate" style="font-size:16px;min-height:44px" value="${harvISO || today}"></label>
        <div class="vh-s" style="margin:8px 2px 12px">ประวัติงานเก่าไม่หาย แต่สรุปกิจกรรมจะเริ่มนับเฉพาะฤดูใหม่ตั้งแต่วันนี้</div>
        <div class="vh-2b"><button type="button" class="bigbtn bigbtn-out" style="min-height:46px" onclick="$('nsSheet').remove()">ยกเลิก</button><button type="button" id="nsGo" class="bigbtn bigbtn-main" style="min-height:46px" onclick="nsSave('${p.plot_id}')">เริ่มฤดูใหม่</button></div></div>`;
      el.addEventListener('click', e => { if (e.target === el) el.remove(); });
      document.body.appendChild(el);
    }
    function nsPick(t) { nsType = t; $('nsT1').className = 'bigbtn ' + (t === 'อ้อยตอ' ? 'bigbtn-main' : 'bigbtn-out'); $('nsT2').className = 'bigbtn ' + (t === 'อ้อยใหม่' ? 'bigbtn-main' : 'bigbtn-out'); }
    function nsSave(pid) {
      const d = $('nsDate').value; if (!d) { alert('เลือกวันเริ่มรอบใหม่ก่อน'); return; }
      call('startNewSeason', [{ plot_id: pid, cane_type: nsType, plant_date: d }], r => { const s = $('nsSheet'); if (s) s.remove(); init(r); openDossier(pid); }, $('nsGo'));
    }

    function savePlotProfile(pid) {
      let payload = {
        plot_id: pid, plot_name: $('dp_name').value.trim(), area_rai: $('dp_rai').value.trim(),
        cane_type: $('dp_type').value, cane_variety: $('dp_var').value.trim(), plant_date: isoToBE($('dp_date').value)
      };
      const p0 = (gData.plots || []).find(x => x.plot_id === pid);
      const tags = plotTags(p0).filter(t => t !== TAG_SAND && t !== 'น้ำขังง่าย' && t !== 'มีอ้อยเก่าค้างปน');
      if ($('dp_sand') && $('dp_sand').checked) tags.push(TAG_SAND);
      if ($('dp_wet') && $('dp_wet').checked) tags.push('น้ำขังง่าย');
      if ($('dp_old') && $('dp_old').checked) tags.push('มีอ้อยเก่าค้างปน');
      payload.tags = tags.join(',');
      call('updatePlotInfo', [payload], d => { init(d); openDossier(pid); alert('บันทึกข้อมูลประจำแปลงเรียบร้อย!'); }, $('btnPlotSave'));
    }

    
    function openLogInspect(logId) {
      let l = gData.activities.find(a => String(a.log_id) === String(logId));
      if (!l) return;
      let p = gData.plots.find(x => x.plot_id === l.plot_id) || { plot_name: l.plot_id };
      $('inspTitle').innerText = `📌 งานวันที่ ${l.timestamp} (${p.plot_name})`;
      $('insp_ref_plot').value = `${l.plot_id} (${p.plot_name})`;
      $('insp_dt').value = beToISO(l.timestamp) || todayISO();
      $('insp_issue').value = ''; $('insp_parts').value = '';
      $('inspDetailBox').innerHTML = `
        <div class="d-flex justify-content-between align-items-start">
          <div>
            <span class="badge" style="background:${DS_COL[grpLabel(l)] || '#1F7A45'}">${grpLabel(l)}</span> <b>${l.activity_detail}</b>
            <div class="small mt-1">📅 <b>วันที่:</b> ${l.timestamp} | 📦 <b>ปริมาณ:</b> ${l.quantity}</div>
            <div class="small">👤 <b>ผู้ปฏิบัติงาน:</b> <span class="text-primary fw-bold">${l.operator}</span></div>
            <div class="small">🚜/🐍 <b>เครื่องจักรที่ใช้:</b> <span class="text-danger fw-bold">${esc(eqS(l.equipment))}</span></div>
            <div class="small text-muted">💬 <b>หมายเหตุ:</b> ${esc(rmkClean(l.remark)) || '–'}${String(l.remark).includes('ย้อนหลังจากไฟล์จดมือ') ? ' <i>(ลงย้อนหลังจากสมุดจด)</i>' : ''}</div>
          </div>
          <button class="btn btn-sm btn-warning fw-bold py-0" onclick="hideModal('logInspModal');openEditLog('${l.log_id}','${qa(p.plot_name)}')">✏️ แก้ไข</button>
        </div>`;

      let ops = (l.operator || '').split('+').map(s => s.trim()).filter(s => s && s !== '-' && s !== 'ไม่ระบุ');
      let eqs = (l.equipment || '').split(',').map(s => s.trim()).filter(s => s && s !== '-');
      let involved = [...eqs, ...ops];
      let optsHtml = '';
      if (involved.length) {
        optsHtml += `<optgroup label="⚡ เครื่องจักร & คนงานในงานนี้ (${l.timestamp})">`;
        involved.forEach(item => { optsHtml += `<option value="${item}">👉 ${item} (ในงานนี้)</option>`; });
        optsHtml += `</optgroup>`;
      }
      const grp = (lbl, ic, arr) => `<optgroup label="${lbl}">` + (arr || []).map(x => `<option value="${x}">${ic} ${x}</option>`).join('') + `</optgroup>`;
      optsHtml += grp('🐍 เครื่องสูบน้ำพญานาคทั้งหมด', '🐍', gData.options.Pump) + grp('🚛 รถสิบล้อทั้งหมด', '🚛', gData.options.Truck)
        + grp('🚜 รถไถทั้งหมด', '🚜', gData.options.Tractor) + grp('👤 คนงานทั้งหมด', '👤', gData.options.Worker);
      $('insp_asset_sel').innerHTML = optsHtml;
      updQuickIssues();
      const noIss = l.activity_group === 'ฝนตก'; $('inspIssueBox').style.display = 'none'; $('inspIssueBtn').style.display = noIss ? 'none' : 'block'; // ฝนตกไม่มีรถ/คนให้แจ้ง · งานอื่นพับไว้เป็นปุ่ม
      bootstrap.Modal.getOrCreateInstance($('logInspModal')).show();
    }

    function updQuickIssues() {
      let val = $('insp_asset_sel').value || '';
      let isWorker = (gData.options.Worker || []).includes(val) || val.includes('ตัวเอง');
      let isPump = val.includes('พญานาค'), isTruck = val.includes('สิบล้อ');
      const b = (cls, st, iss, pts, lbl) => `<button type="button" class="btn btn-sm ${cls} py-0" onclick="setInspQuick('${st}','${iss}','${pts}')">${lbl}</button>`;
      let btns = '';
      if (isWorker) {
        $('insp_status_sel').value = 'ป่วย/ลาพัก';
        btns = b('btn-outline-danger', 'ป่วย/ลาพัก', 'ป่วย ขอลางาน', 'พักรักษาตัว', '🤒 ป่วย/ลางาน') + b('btn-outline-warning text-dark', 'ป่วย/ลาพัก', 'ติดธุระด่วน / ลากิจ', '-', '🏖️ ลากิจ')
          + b('btn-outline-secondary', 'ป่วย/ลาพัก', 'บาดเจ็บ/ปวดหลังจากงาน', 'หายาทา/พัก', '🩹 บาดเจ็บ/ปวดหลัง') + b('btn-outline-success', 'ปกติ', 'กลับมาทำงานตามปกติ', '-', '🟢 กลับมาทำงานปกติ');
      } else if (isPump) {
        $('insp_status_sel').value = 'เสีย/รอซ่อม';
        btns = b('btn-outline-danger', 'เสีย/รอซ่อม', 'กรองตัน น้ำไม่ขึ้น', 'ต้องเปลี่ยนกรองโซล่า/กรองเครื่อง', '🐍 กรองตัน') + b('btn-outline-danger', 'เสีย/รอซ่อม', 'ยางรั่ว', 'รอปะยาง / รอเปลี่ยนยาง', '🛞 ยางรั่ว')
          + b('btn-outline-danger', 'เสีย/รอซ่อม', 'สายพานหย่อน/ขาด', 'เปลี่ยนสายพานพญานาค', '⚙️ สายพานขาด/หย่อน') + b('btn-outline-success', 'พร้อมใช้', '-', 'เปลี่ยนอะไหล่/ซ่อมเสร็จแล้ว', '✅ ซ่อมเสร็จพร้อมใช้');
      } else if (isTruck) {
        $('insp_status_sel').value = 'เสีย/รอซ่อม';
        btns = b('btn-outline-danger', 'เสีย/รอซ่อม', 'เบรครั่ว รอซ่อม', 'ชุดลูกยางเบรค / น้ำมันเบรค', '🛑 เบรครั่ว') + b('btn-outline-warning text-dark', 'จอดบ้าน/รอดัดแปลง', 'จอดอยู่ที่บ้าน รอต่อกล่องวิ่งอ้อยรถตัด', 'เหล็กต่อกระบะกรง', '📦 รอต่อกล่อง')
          + b('btn-outline-danger', 'เสีย/รอซ่อม', 'ยางรั่ว / ยางระเบิด', 'รอปะยาง / เปลี่ยนยางสิบล้อ', '🛞 ยางรั่ว/ระเบิด') + b('btn-outline-success', 'พร้อมใช้', '-', 'ซ่อมเสร็จแล้ว', '✅ ซ่อมเสร็จพร้อมใช้');
      } else {
        $('insp_status_sel').value = 'เสีย/รอซ่อม';
        btns = b('btn-outline-danger', 'เสีย/รอซ่อม', 'จอดนาน แบตเตอรี่เสื่อม สตาร์ทไม่ติด', 'ต้องชาร์จไฟ หรือสลับแบตมาใส่', '🔋 แบตเสื่อม') + b('btn-outline-danger', 'เสีย/รอซ่อม', 'ไฮดรอลิครั่ว / ซีลรั่ว', 'เปลี่ยนซีล / เติมน้ำมันไฮดรอลิค', '🔧 ไฮดรอลิครั่ว')
          + b('btn-outline-success', 'พร้อมใช้', '-', 'ซ่อมบำรุงเสร็จแล้ว', '✅ ซ่อมเสร็จพร้อมใช้');
      }
      $('insp_quick_btns').innerHTML = btns;
    }

    function setInspQuick(st, iss, pts) { $('insp_status_sel').value = st; $('insp_issue').value = iss; $('insp_parts').value = pts; }

    function catOf(name) {
      if ((gData.options.Pump || []).includes(name)) return 'Pump';
      if ((gData.options.Truck || []).includes(name)) return 'Truck';
      if ((gData.options.Tractor || []).includes(name)) return 'Tractor';
      if ((gData.options.Worker || []).includes(name)) return 'Worker';
      return 'Equipment';
    }

    function submitInspIssue() {
      let name = $('insp_asset_sel').value, st = $('insp_status_sel').value;
      if (!checkDate($('insp_dt').value)) return;
      call('saveAssetEvent', [{
        asset_name: name, category: catOf(name), status: st, event_type: st,
        issue_detail: $('insp_issue').value.trim() || st, parts_needed: $('insp_parts').value.trim() || '-',
        custom_date: isoToBE($('insp_dt').value), ref_plot: $('insp_ref_plot').value
      }], d => { hideModal('logInspModal'); init(d); alert(`บันทึกสถานะของ "${name}" เรียบร้อย!`); }, $('btnSaveInsp'));
    }

    
    const isDown = e => /เสีย|จอด|ป่วย|ร้านช่าง/.test(e) && !/ซ่อมเสร็จ|รับรถกลับ/.test(e);
    const isUp = e => /พร้อมใช้|ปกติ|ซ่อมเสร็จ|รับรถกลับ/.test(e);
    function downMap() {
      const m = {}, weak = {};
      [...(gData.assetLogs || [])].reverse().forEach(l => {
        const e = l.event_type || '', n = l.asset_name;
        if (isDown(e)) { if (!m[n]) m[n] = l.timestamp; }
        else if (isUp(e)) { delete m[n]; delete weak[n]; }
        else if (/ดัดแปลง|ซ่อม/.test(e) && !m[n]) (weak[n] = weak[n] || []).push(l.timestamp); // ส่งเข้าร้านก่อน (ดัดแปลง/ซ่อม) แล้วค่อยจดว่าจอดอยู่ = นับวันจากตอนส่งเข้าร้าน
      });
      Object.keys(m).forEach(n => {
        const d0 = beToISO(m[n]), w = (weak[n] || []).find(t => { const g = (new Date(d0) - new Date(beToISO(t))) / 864e5; return g >= 0 && g <= 60; });
        if (w) m[n] = w;
      });
      return m;
    }



    // ================= ฟอร์มยา / ปุ๋ย =================
    // ===== หน้าบันทึกฉีดยา (14 พ.ย. 69): เลือกสูตรของไร่ (chems.json) → ติ๊กยาในสต็อกให้ → ใส่ถัง → คิดยาแต่ละตัว + ตัดสต็อก =====
    let chemFm = '';
    function chemFmList() { return chemLib ? chemLib.formulas : []; }
    function chemFmItems(f) { const by = {}; (chemLib ? chemLib.items : []).forEach(c => { by[c.id] = c; }); return f.items.map(id => by[id]).filter(Boolean); }
    function chemRows() {
      let chems = (gData.inventory || []).filter(i => i.category === 'Chemical');
      if (!chems.length) chems = (gData.options.Chemical || []).map(n => ({ name: n, per_tank: 0, unit: '' }));
      const on = new Set([...document.querySelectorAll('.c-chk:checked')].map(c => c.value));
      $('chem_chks').innerHTML = chems.map((c, i) => `<label class="cf-row" for="ch_${i}"><input class="c-chk" type="checkbox" value="${esc(c.name)}" id="ch_${i}" ${on.has(c.name) ? 'checked' : ''} onchange="chemFm='';chemPreview()"><span class="n">${esc(c.name)}${c.unit ? `<small>เหลือ ${fmtQty(c, num(c.stock))}</small>` : ''}</span><span class="r">${num(c.per_tank) ? `${baht(num(c.per_tank))} ${esc(c.unit)}<small>ต่อถัง</small>` : '<small>ยังไม่ใส่อัตรา</small>'}</span></label>`).join('') || '<div class="cf-row text-muted">ยังไม่มียาในสต็อก (เพิ่มได้ที่แท็บสต็อก)</div>';
      chemFmRender();
    }
    function chemFmRender() {
      const L = chemFmList(), el = $('chem_fm'); if (!el) return;
      el.innerHTML = L.length ? L.map(f => `<button type="button" class="${chemFm === f.id ? 'on' : ''}" onclick="chemPick('${f.id}')">${esc(f.t)}</button>`).join('')
        : `<button type="button" onclick="chemPreset('CHEM_PRESET_NEW')">🌱 อ้อยใหม่</button><button type="button" onclick="chemPreset('CHEM_PRESET_GROW')">🌿 อ้อยโต</button>`;
    }
    function chemPick(fid) {
      const f = chemFmList().find(x => x.id === fid); if (!f) return;
      chemFm = chemFm === fid ? '' : fid;
      const names = chemFm ? chemFmItems(f).map(c => chemInv(c)).filter(Boolean).map(it => it.name) : [];
      document.querySelectorAll('.c-chk').forEach(c => c.checked = names.includes(c.value));
      chemFmRender(); chemPreview();
    }
    function chemPreset(key) {
      const list = String(S(key) || '').split(',').map(s => s.trim()).filter(Boolean);
      document.querySelectorAll('.c-chk').forEach(c => c.checked = list.includes(c.value));
      chemPreview();
    }
    // ถังที่ควรใช้: ไร่รวมของแปลงที่เลือก × ถัง/ไร่ของไร่ (ปัดขึ้นทีละครึ่งถัง) · สูตรรอบไร่ไม่คิดต่อไร่
    function chemSuggest() {
      const f = chemFmList().find(x => x.id === chemFm); if (f && f.noRai) return null;
      const ids = $('act_pid').value.split(',').filter(Boolean), rai = ids.reduce((a, id) => a + num(((gData.plots || []).find(p => p.plot_id === id) || {}).area_rai), 0);
      const k = chemLib ? num(chemLib.perRai) : 0; if (!rai || !k) return null;
      return { rai, t: Math.ceil(rai * k * 2) / 2, k };
    }
    function chemUsage() {
      const t = num($('chem_qty').value), out = [];
      document.querySelectorAll('.c-chk:checked').forEach(c => { const it = invItem(c.value); if (it && num(it.per_tank) > 0 && t > 0) out.push({ name: c.value, qty: r3(num(it.per_tank) * t) }); });
      return out;
    }
    function chemPreview() {
      const t = num($('chem_qty').value), sel = [...document.querySelectorAll('.c-chk:checked')].map(c => c.value), sg = chemSuggest();
      $('chem_hint').innerHTML = sg ? `<div class="cf-sug"><span>แปลงที่เลือก ${r1(sg.rai)} ไร่ × ${sg.k} ถัง/ไร่ ≈ <b>${sg.t} ถัง</b></span>${t === sg.t ? '' : `<button type="button" onclick="$('chem_qty').value=${sg.t};chemPreview()">ใส่ ${sg.t}</button>`}</div>` : '';
      if (!sel.length) { $('chem_preview').innerHTML = ''; return; }
      const miss = sel.filter(n => { const it = invItem(n); return !it || !(num(it.per_tank) > 0); });
      const rows = sel.filter(n => !miss.includes(n)).map(n => { const it = invItem(n), pt = num(it.per_tank), q = r3(pt * t), after = num(it.stock) - q;
        return `<div class="cf-sum-r"><span>${esc(n)}</span><b>${t ? `${baht(r1(q))} ${esc(it.unit)}` : '–'}</b><small${t && after < 0 ? ' class="bad"' : ''}>${baht(pt)} ${esc(it.unit)} × ${t || '?'} ถัง${t ? (after < 0 ? ` · มี ${fmtQty(it, num(it.stock))} ขาดอีก ${fmtQty(it, -after)}` : ` · เหลือ ${fmtQty(it, after)}`) : ''}</small></div>`; }).join('');
      $('chem_preview').innerHTML = `<div class="cf-sum"><div class="cf-sum-h">${t ? 'ต้องใช้ยาทั้งหมด · ตัดสต็อกเมื่อบันทึก' : 'ใส่จำนวนถังเพื่อคิดยา'}</div>${t ? `<div class="cf-sum-t">${t} ถัง = น้ำ ${baht(t * ((chemLib && num(chemLib.tankL)) || 200))} ลิตร</div>` : ''}${rows}
        ${miss.length ? `<div class="cf-warn">ยังไม่รู้อัตราต่อถังของ ${miss.map(esc).join(', ')} — ไม่ตัดสต็อกตัวนี้ (ใส่ได้ที่แท็บสต็อก → แตะยา → แก้ไข)</div>` : ''}</div>`;
    }

    function placeFert() {
      const g = $('act_grp').value, t = $('trac_task').value, blk = $('fert_block');
      const target = g === 'ใส่ปุ๋ย' ? 'fert_slot_gen' : ((g === 'รถไถเตรียมดิน/บำรุง' && t === 'ฝังปุ๋ย') ? 'fert_slot_trac' : null);
      if (target) { $(target).appendChild(blk); blk.style.display = 'block'; } else blk.style.display = 'none';
    }
    function collectFert() {
      const items = [];
      if ($('fert_block').style.display !== 'none') document.querySelectorAll('.f-qty').forEach(i => { const q = num(i.value); if (q > 0) items.push({ name: i.dataset.name, qty: r3(q) }); });
      const total = r3(items.reduce((s, x) => s + x.qty, 0));
      return { items, total, str: items.map(x => `${x.name} x${x.qty}`).join(' + ') };
    }
    function fertSum() { const f = collectFert(), t = f.total || num($('fert_total').value); $('fert_sum').innerText = t ? `รวม ${t} กระสอบ` : ''; }
    function fertPreset(key, task) {
      const total = num($('fert_total').value);
      if (!total) return alert('ใส่จำนวนรวม (กี่ลูก) ก่อนครับ แล้วค่อยกดสูตร');
      const parts = String(S(key) || '').split(',').map(s => s.split(':')).filter(p => p[0]).map(p => ({ f: p[0].trim(), r: num(p[1]) || 1 }));
      const sumR = parts.reduce((s, p) => s + p.r, 0);
      document.querySelectorAll('.f-qty').forEach(i => i.value = '');
      let left = total;
      parts.forEach((p, idx) => {
        const q = idx === parts.length - 1 ? left : Math.round(total * p.r / sumR);
        left -= q;
        const inputs = [...document.querySelectorAll('.f-qty')].filter(i => i.dataset.name.includes(p.f));
        if (!inputs.length) return;
        const pick = inputs.find(i => num((invItem(i.dataset.name) || {}).stock) >= q) || inputs.find(i => num((invItem(i.dataset.name) || {}).stock) > 0) || inputs[0];
        pick.value = num(pick.value) + q;
      });
      if ($('act_grp').value === 'ใส่ปุ๋ย') $('gen_det').value = task;
      fertSum();
    }
    function fillFert(detail) {
      document.querySelectorAll('.f-qty').forEach(i => { const m = String(detail || '').match(new RegExp(escRe(i.dataset.name) + ' x(\\d+(?:\\.\\d+)?)')); i.value = m ? m[1] : ''; });
      $('fert_total').value = ''; fertSum();
    }

    
    function tglTl(id) { let e = $('tl_' + id); e.style.display = e.style.display === 'block' ? 'none' : 'block'; }
    function setFilter(f, b) { curFil = f; document.querySelectorAll('.filter-chip').forEach(e => e.classList.remove('active')); b.classList.add('active'); render(); }

    function popOpts() {
      const tractors = gData.options.Tractor || [], workers = gData.options.Worker || [];
      const trucks = gData.options.Truck || [], pumps = gData.options.Pump || [];
      const assetMap = {};
      (gData.assets || []).forEach(a => assetMap[a.name] = a.status);

      $('act_eq').innerHTML = tractors.map(t => `<option value="${esc(t)}">${esc(eqS(t))} ${assetMap[t] && assetMap[t] !== 'พร้อมใช้' ? '(⚠️ ' + esc(assetMap[t]) + ')' : ''}</option>`).join('');
      $('pump_chks').innerHTML = pumps.map((pm, i) => {
        let st = assetMap[pm] || 'พร้อมใช้';
        return `<div class="form-check form-check-inline"><input class="form-check-input pm-chk" type="checkbox" value="${esc(pm)}" id="pm_${i}"><label class="form-check-label" for="pm_${i}">${esc(pm)} ${st === 'พร้อมใช้' ? '<span class="text-success">(ว่าง)</span>' : `<span class="text-danger fw-bold">(${st})</span>`}</label></div>`;
      }).join('');
      $('worker_chks').innerHTML = `<div class="form-check form-check-inline"><input class="form-check-input" type="checkbox" id="wk_all" onchange="document.querySelectorAll('.w-chk').forEach(c => { if (c.value !== 'ตัวเอง/แฟน') c.checked = this.checked; })"><label class="form-check-label" for="wk_all">ทั้งหมด</label></div>` + ['ตัวเอง/แฟน', ...workers].map((w, i) => `<div class="form-check form-check-inline"><input class="form-check-input w-chk" type="checkbox" value="${esc(w)}" id="wk_${i}"><label class="form-check-label" for="wk_${i}">${esc(w)}</label></div>`).join('');
      $('truck_chks').innerHTML = trucks.map((tr, i) => {
        let st = assetMap[tr] || 'พร้อมใช้';
        return `<div class="form-check form-check-inline"><input class="form-check-input tr-chk" type="checkbox" value="${esc(tr)}" id="tr_${i}"><label class="form-check-label" for="tr_${i}">${esc(eqS(tr))} ${st === 'พร้อมใช้' ? '' : `<span class="text-danger">(${st})</span>`}</label></div>`;
      }).join('');

      // ยา: ดึงจากชีต Inventory
      chemRows(); chemLoad(chemFmRender);

      // ปุ๋ย: ดึงจากชีต Inventory
      const ferts = (gData.inventory || []).filter(i => i.category === 'Fertilizer');
      $('fert_rows').innerHTML = ferts.map(f => `<div class="d-flex align-items-center gap-2 mb-1">
          <span class="flex-fill small">${esc(f.name)} <span class="${num(f.stock) <= 0 ? 'text-danger' : 'text-muted'}">(มี ${r1(num(f.stock))})</span></span>
          <input type="number" inputmode="decimal" min="0" step="any" class="form-control form-control-sm f-qty" data-name="${esc(f.name)}" style="width:80px;" oninput="fertSum()" placeholder="0">
        </div>`).join('') || '<div class="small text-muted">ยังไม่มีรายการปุ๋ย (เพิ่มได้ในแท็บ 📦 สต็อก)</div>';

      const chip = (cat, v) => `<span class="opt-chip">${esc(v)}<button type="button" aria-label="ลบ" onclick="modOpt('${cat}','remove','','${qa(v)}')">✕</button></span>`;
      $('list_pump').innerHTML = pumps.map(v => chip('Pump', v)).join('');
      $('list_worker').innerHTML = workers.map(v => chip('Worker', v)).join('');
      $('list_tractor').innerHTML = tractors.map(v => chip('Tractor', v)).join('');
      $('list_truck').innerHTML = trucks.map(v => chip('Truck', v)).join('');
      if (typeof chatRuleOpenSet !== 'undefined') chatRuleOpenSet = false;
      renderChatRulesList();

      // ฟอร์มตั้งค่า
      $('set_token').value = '';
      $('set_token').placeholder = S('hasToken') ? 'ใส่แล้ว (ไม่ใส่ = ใช้อันเดิม)' : 'วางโทเคนจาก LINE Developers';
      $('set_target').value = S('LINE_TARGET_ID') || '';
      $('set_enabled').value = S('NOTIFY_ENABLED') === 'เปิด' ? 'เปิด' : 'ปิด';
      $('set_evening').value = S('EVENING_ENABLED') === 'ปิด' ? 'ปิด' : 'เปิด';
      const tm = String(S('NOTIFY_TIME') || '04:00').match(/(\d{1,2})[:.](\d{2})/);
      $('set_time').value = tm ? `${pad(+tm[1])}:${tm[2]}` : '04:00';
      $('set_wnew').value = S('WATER_DAYS_NEW') || 12; $('set_wrat').value = S('WATER_DAYS_RATOON') || 15;
      $('set_smin').value = S('SPRAY_DAY_MIN') || 3; $('set_smax').value = S('SPRAY_DAY_MAX') || 5;
      $('set_cnew').value = S('CHEM_PRESET_NEW') || ''; $('set_cgrow').value = S('CHEM_PRESET_GROW') || '';
      $('set_fbase').value = S('FERT_PRESET_BASE') || ''; $('set_frat').value = S('FERT_PRESET_RATOON') || '';
      $('set_status').innerHTML = S('NOTIFY_ENABLED') === 'เปิด'
        ? `เปิดอยู่ · ส่งทุกวัน ${$('set_time').value} น.${S('LAST_NOTIFY') ? ` · ส่งล่าสุด ${S('LAST_NOTIFY')}` : ''}` : 'ยังปิดอยู่';
    }


    function saveSettingsUI(quiet) {
      const o = {
        LINE_CHANNEL_TOKEN: $('set_token').value.trim(), LINE_TARGET_ID: $('set_target').value.trim(),
        NOTIFY_ENABLED: $('set_enabled').value, NOTIFY_TIME: $('set_time').value || '04:00', EVENING_ENABLED: $('set_evening').value,
        WATER_DAYS_NEW: $('set_wnew').value, WATER_DAYS_RATOON: $('set_wrat').value,
        SPRAY_DAY_MIN: $('set_smin').value, SPRAY_DAY_MAX: $('set_smax').value,
        CHEM_PRESET_NEW: $('set_cnew').value, CHEM_PRESET_GROW: $('set_cgrow').value,
        FERT_PRESET_BASE: $('set_fbase').value, FERT_PRESET_RATOON: $('set_frat').value
      };
      if (o.NOTIFY_ENABLED === 'เปิด' && !o.LINE_CHANNEL_TOKEN && !S('hasToken')) { if (quiet) { $('set_enabled').value = 'ปิด'; sw6Sync(); } return alert('ใส่ Channel access token ก่อนเปิดแจ้งเตือนครับ'); };
      if (quiet) return call('saveSettings', [o], d => { init(d); sw6Sync(); planToast('✅ บันทึกแล้ว'); });
      call('saveSettings', [o], d => { init(d); alert('✅ บันทึกการตั้งค่าแล้ว' + (o.NOTIFY_ENABLED === 'เปิด' ? `\nLINE จะส่งสรุปทุกวันเวลา ${o.NOTIFY_TIME} น.${o.EVENING_ENABLED === 'เปิด' ? ' และสรุปงานวันนี้ ~17:00 น.' : ''}` : '')); }, $('btnSetSave'));
    }
    function previewLine() {
      call('previewBrief', [], t => { const b = $('set_preview'); b.textContent = t; b.style.display = 'block'; }, $('btnPrev'), '⏳ กำลังสร้างตัวอย่าง...');
    }
    function previewEve() {
      call('previewEvening', [], t => { const b = $('set_previewE'); b.textContent = t; b.style.display = 'block'; }, $('btnPrevE'), '⏳ กำลังสร้างตัวอย่าง...');
    }
    function sendEveNow() {
      if (!S('hasToken')) return alert('ยังไม่ได้ใส่โทเคน LINE');
      if (!confirm('ส่งสรุปตอนเย็นเข้า LINE ตอนนี้?\n(นับโควตา 1 ข้อความต่อผู้รับ)')) return;
      call('sendEveningNow', [], r => alert((r.ok ? '✅ ' : '❌ ') + r.msg), $('btnSendE'), '⏳ กำลังส่ง LINE...');
    }
    function testLine() {
      if (!S('hasToken')) return alert('กด "บันทึกการตั้งค่า" พร้อมโทเคนก่อนครับ');
      if (!confirm('ส่งสรุปตอนเช้าเข้า LINE ตอนนี้?\n(นับโควตา 1 ข้อความต่อผู้รับ)')) return;
      call('testNotify', [], r => alert((r.ok ? '✅ ' : '❌ ') + r.msg), $('btnTest'), '⏳ กำลังส่ง LINE...');
    }

    function modOpt(cat, act, inputId, valToRemove) {
      let val = act === 'add' ? $(inputId).value.trim() : valToRemove;
      if (!val) return;
      if (act === 'remove' && !confirm(`ต้องการลบ "${val}" ออกจากตัวเลือกใช่ไหม?`)) return;
      call('updateMasterOption', [cat, act, val], d => { if (act === 'add') $(inputId).value = ''; init(d); });
    }

    const cleanRmk = r => String(r || '').replace('[⏳กำลังทำ]', '').replace('[✅เสร็จสิ้น]', '').trim();

    function fillFormFromLog(log) {
      selGrp(log.activity_group);
      document.querySelectorAll('.w-chk').forEach(c => c.checked = (log.operator || '').includes(c.value));
      $('act_dt').value = beToISO(log.timestamp) || todayISO();
      $('act_rmk').value = cleanRmk(log.remark); syncTags();
      const det = log.activity_detail || '';
      if (log.activity_group === 'ขึ้นน้ำ') {
        document.querySelectorAll('.pm-chk').forEach(c => c.checked = (log.equipment || '').includes(c.value));
        $('water_det').value = det !== '-' ? det : 'ราดร่อง/ขึ้นน้ำ';
      } else if (log.activity_group === 'รถไถเตรียมดิน/บำรุง') {
        const tv = det.split(' | ')[0], ts = $('trac_task'); // บันทึกเก่า (ผาน 3, ริปเปอร์ …) ไม่มีในรายการแล้ว → เพิ่มตัวเลือกชั่วคราว
        if (![...ts.options].some(o => o.value === tv)) ts.add(new Option(tv, tv));
        ts.value = tv;
        $('act_eq').value = log.equipment;
        placeFert(); fillFert(det);
      } else if (log.activity_group === 'ฉีดยา') {
        document.querySelectorAll('.c-chk').forEach(c => c.checked = det.split('+').map(s => s.trim()).includes(c.value));
        $('chem_qty').value = (log.quantity || '').replace(' ถัง', '').replace('-', '');
        chemPreview();
      } else if (log.activity_group === 'ใส่ปุ๋ย') {
        $('gen_det').value = det !== '-' ? det.split(' | ')[0] : '';
        fillFert(det);
        const bm = String(log.remark || log.quantity || '').match(/(\d+(?:\.\d+)?)\s*(?:กระสอบ|ลูก)/);
        if (!$('fert_total').value && bm) $('fert_total').value = bm[1];
        fertSum();
        $('gen_qty').value = (!det.includes(' | ') && log.quantity !== '-') ? log.quantity : '';
      } else if (log.activity_group === 'ตัดอ้อย') {
        $('harv_method').value = det.includes('คนตัด') ? 'คนตัด' : 'รถตัดอ้อย';
        $('harv_burn').value = det.includes('ไฟไหม้') ? 'อ้อยไฟไหม้' : 'อ้อยสด';
        document.querySelectorAll('.tr-chk').forEach(c => c.checked = (log.equipment || '').includes(c.value));
        $('harv_qty').value = log.quantity !== '-' ? log.quantity : '';
      }
      if (hireGrp(log.activity_group)) { const x = hireOf(log); if (x) hireFill(x); else if (log.activity_group === 'ตัดอ้อย') hireSet(false); }
    }

    function resetActForm() {
      $('edit_log_id').value = '';
      $('act_rmk').value = ''; $('act_dt').value = todayISO(); $('act_dt2').value = ''; lastMode = 'half'; $('act_dt2_wrap').style.display = ''; syncTags();
      document.querySelectorAll('.c-chk, .w-chk, .tr-chk, .pm-chk').forEach(c => c.checked = false);
      document.querySelectorAll('.f-qty').forEach(i => i.value = '');
      ['chem_qty', 'gen_det', 'gen_qty', 'harv_qty', 'fert_total'].forEach(id => $(id).value = '');
      $('water_det').value = 'ราดร่อง/ขึ้นน้ำ'; $('trac_task').selectedIndex = 0;
      $('chem_preview').innerHTML = ''; $('chem_hint').innerHTML = ''; chemFm = ''; chemFmRender(); $('fert_sum').innerText = '';
      $('hire_by').value = ''; $('hire_rate').value = ''; $('hire_rows').innerHTML = ''; $('hire_sum').innerText = '';
    }

    function openAct(pid, pname, mode) {
      resetActForm();
      $('act_pid').value = pid;
      $('actHeader').className = 'modal-header mhd py-2';
      if (mode === 'finish') {
        
        $('actTitle').innerText = 'ปิดงาน (เสร็จแล้ว)'; $('actPlotNm').innerText = pname;
        $('actHeader').className = 'modal-header mhd py-2';
        const og = gData.activities.find(a => a.plot_id === pid && (a.remark || '').includes('[⏳กำลังทำ]'));
        if (og) {
          fillFormFromLog(og);
          $('edit_log_id').value = og.log_id;
          $('act_dt2_wrap').style.display = 'none';
          let rm = cleanRmk(og.remark);
          if (!rm.includes('เริ่ม')) rm = (rm ? rm + ' ' : '') + 'เริ่ม ' + og.timestamp;
          $('act_rmk').value = rm; syncTags();
        } else selGrp('ขึ้นน้ำ');
        $('act_dt').value = todayISO();
        $('mode_done').checked = true;
      } else {
        $('actTitle').innerText = 'บันทึกงานใหม่'; $('actPlotNm').innerText = pname;
        $('mode_ongoing').checked = true;
        selGrp('ขึ้นน้ำ');
      }
      actPlanShow(); bootstrap.Modal.getOrCreateInstance($('actModal')).show();
    }

    function openEditLog(logId, pname) {
      let log = gData.activities.find(a => String(a.log_id) === String(logId));
      if (!log) return;
      resetActForm();
      $('act_pid').value = log.plot_id;
      $('edit_log_id').value = log.log_id;
      $('act_dt2_wrap').style.display = 'none';
      $('actHeader').className = 'modal-header mhd py-2';
      $('actTitle').innerText = 'แก้ไขงาน'; $('actPlotNm').innerText = pname;
      $((log.remark || '').includes('[⏳กำลังทำ]') ? 'mode_ongoing' : 'mode_done').checked = true;
      fillFormFromLog(log);
      actPlanShow(); bootstrap.Modal.getOrCreateInstance($('actModal')).show();
    }

    function delLog(logId, plotId) {
      if (!confirm('ลบรายการนี้ใช่ไหม? (ระบบจะย้อนสถานะแปลง และคืนยอดสต็อกให้อัตโนมัติ)')) return;
      call('deleteActivity', [logId, plotId], init);
    }

    // ===== รถจ้าง (12 พ.ย. 69): ผู้รับจ้าง · หน่วย ชม./ไร่/ตัน/เหมา × ราคา · จำนวนแยกรายแปลง → คอลัมน์ hire ในชีต Activities (gas hireCell_) =====
    const HIRE_U = ['ชม.', 'ไร่', 'ตัน', 'เหมา'];
    let hireOn = false, hireU = 'ชม.';
    const hireOf = l => { try { const x = JSON.parse((l && l.hire) || 'null'); return x && typeof x === 'object' ? x : null; } catch (e) { return null; } };
    const hireTxt = x => x ? `🤝 ${x.by || 'รถจ้าง'} · ${x.u === 'เหมา' ? 'เหมา' : `${baht(x.q)} ${x.u} × ${baht(x.r)}`} = ${baht(x.a)} บาท` : '';
    const hireGrp = g => g === 'รถไถเตรียมดิน/บำรุง' || g === 'ตัดอ้อย';
    function hireShow(g) {
      $('hire_block').style.display = hireGrp(g) ? 'block' : 'none';
      if (g === 'ตัดอ้อย') hireSet($('harv_method').value === 'รถตัดอ้อย', 'ตัน'); else hireSet(false, 'ชม.');
    }
    function hireSet(on, u) {
      hireOn = !!on; if (u) hireU = u;
      $('hire_yes').classList.toggle('on', hireOn); $('hire_no').classList.toggle('on', !hireOn);
      $('hire_no').innerText = $('act_grp').value === 'ตัดอ้อย' ? '🔪 ไม่ได้จ้าง' : '🚜 รถเรา';
      $('hire_body').style.display = hireOn ? 'block' : 'none';
      $('act_eq').disabled = hireOn;
      if (hireOn) {
        const names = []; (gData.activities || []).forEach(l => { const x = hireOf(l); if (x && x.by && !names.includes(x.by)) names.push(x.by); });
        $('hire_names').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
        hireRender();
      }
    }
    function hireUnit(u) { // รีวิวก้อน 8: จำนวน/ราคาของหน่วยเก่าห้ามค้างข้ามหน่วย (เคย ไร่ 12 → เหมา 12 บาท) · หน่วยใหม่ = โหลดราคาครั้งล่าสุดของหน่วยนั้น
      if (u !== hireU) { document.querySelectorAll('.h-q').forEach(i => { i.value = ''; }); $('hire_rate').value = ''; }
      hireU = u; hireRate(); hireRender();
    }
    function hireRate() { // ผู้รับจ้าง + หน่วยเดิม → ราคาครั้งล่าสุด (ถ้ายังไม่ได้ใส่)
      const by = $('hire_by').value.trim(); if (!by || $('hire_rate').value) return;
      const x = (gData.activities || []).map(hireOf).find(x => x && x.by === by && x.u === hireU && x.r);
      if (x) { $('hire_rate').value = x.r; hireCalc(); }
    }
    function hireRender() {
      const ids = $('act_pid').value.split(',').filter(Boolean), old = {};
      document.querySelectorAll('.h-q').forEach(i => { old[i.dataset.id] = i.value; });
      $('hire_units').innerHTML = HIRE_U.map(u => `<button type="button" class="${u === hireU ? 'on' : ''}" onclick="hireUnit('${u}')">${u}</button>`).join('');
      const lump = hireU === 'เหมา';
      $('hire_rate_row').style.display = lump ? 'none' : 'flex';
      $('hire_rate_lbl').innerText = `ราคา / ${hireU}`;
      $('hire_rows').innerHTML = ids.map(id => {
        const p = (gData.plots || []).find(x => x.plot_id === id) || { plot_name: id }, v = old[id] != null && old[id] !== '' ? old[id] : hireU === 'ไร่' && num(p.area_rai) ? num(p.area_rai) : '';
        return `<div class="hire-r"><span class="hn">${esc(p.plot_name)}<small>${p.area_rai ? esc(p.area_rai) + ' ไร่ · ' : ''}${lump ? 'ค่าเหมา (บาท)' : 'จำนวน ' + hireU}</small></span>
          <input type="number" inputmode="decimal" class="h-q" data-id="${esc(id)}" value="${esc(v)}" placeholder="${lump ? 'บาท' : hireU}" oninput="hireCalc()">${lump ? '' : '<b class="h-a"></b>'}</div>`;
      }).join('');
      hireCalc();
    }
    function hireCalc() {
      const r = num($('hire_rate').value), lump = hireU === 'เหมา'; let tot = 0, tq = 0;
      document.querySelectorAll('.h-q').forEach(i => { const q = num(i.value), a = lump ? q : q * r; tot += a; tq += q; const b = i.parentNode.querySelector('.h-a'); if (b) b.innerText = q && r ? baht(a) : ''; });
      $('hire_sum').innerText = tot ? `รวม ${baht(tot)} บาท${lump ? '' : ` (${baht(tq)} ${hireU})`}` : '';
    }
    function hireCollect() {
      if (!hireOn) return null;
      const q = [...document.querySelectorAll('.h-q')].map(i => num(i.value)), by = $('hire_by').value.trim(), r = num($('hire_rate').value);
      return by || r || q.some(Boolean) ? { by, u: hireU, r: hireU === 'เหมา' ? 0 : r, q } : null;
    }
    function hireFill(x) {
      if (!x) return;
      $('hire_by').value = x.by || ''; $('hire_rate').value = x.r || '';
      hireSet(true, HIRE_U.includes(x.u) ? x.u : 'ชม.');
      const i = document.querySelector('.h-q'); if (i) { i.value = x.q || ''; hireCalc(); }
    }

    function selGrp(g) {
      $('act_grp').value = g;
      document.querySelectorAll('.grp-btn').forEach(b => b.classList.remove('active'));
      const map = { 'ขึ้นน้ำ': 'btn_g_water', 'ฉีดยา': 'btn_g_chem', 'รถไถเตรียมดิน/บำรุง': 'btn_g_trac', 'ใส่ปุ๋ย': 'btn_g_fert', 'ตัดอ้อย': 'btn_g_harv' };
      if (map[g]) $(map[g]).classList.add('active');
      $('sub_water').style.display = g === 'ขึ้นน้ำ' ? 'block' : 'none';
      $('sub_trac').style.display = g === 'รถไถเตรียมดิน/บำรุง' ? 'block' : 'none';
      $('sub_chem').style.display = g === 'ฉีดยา' ? 'block' : 'none';
      if (g === 'ฉีดยา') chemPreview();
      $('sub_gen').style.display = g === 'ใส่ปุ๋ย' ? 'block' : 'none';
      $('sub_harv').style.display = g === 'ตัดอ้อย' ? 'block' : 'none';
      hireShow(g);
      placeFert();
    }

    // ก้อน 8: สถานะ "วางแผน" = ไม่ลงเป็นงานจริง → สร้างนัด/เตือน (remOp) วันข้างหน้า (ผู้ใช้ 24 พ.ย. 69 "วางแผน มีก็ได้")
    function tmrISO() { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
    function actPlanMode() {
      const on = $('mode_plan').checked, dt = $('act_dt');
      $('act_dt_lb').innerText = on ? 'วันที่จะทำ' : 'วันที่ทำ';
      if (on) { dt.removeAttribute('max'); dt.min = tmrISO(); if (!dt.value || dt.value <= todayISO()) dt.value = tmrISO(); }
      else { dt.removeAttribute('min'); dt.max = todayISO(); if (dt.value > todayISO()) dt.value = todayISO(); }
      $('btnSaveAct').innerText = on ? 'ลงเป็นนัด/เตือน' : 'บันทึกข้อมูล';
    }
    function actPlanShow() { const ok = !$('edit_log_id').value; $('mode_plan').disabled = !ok; $('mode_plan_lb').style.display = ok ? '' : 'none'; actPlanMode(); }
    function planToast(t) { let e = $('planToast'); if (!e) { e = document.createElement('div'); e.id = 'planToast'; e.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(86px + env(safe-area-inset-bottom));z-index:3000;pointer-events:none;background:#15452A;color:#fff;font-weight:600;font-size:14px;padding:10px 16px;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.2);max-width:92%;text-align:center'; document.body.appendChild(e); } e.textContent = t; e.style.display = ''; clearTimeout(e._t); e._t = setTimeout(() => e.style.display = 'none', 3500); }
    function actPlanSave(g, det, qty, wks) {
      const iso = $('act_dt').value;
      if (!iso || iso <= todayISO()) return alert('วางแผน ต้องเลือกวันข้างหน้า');
      const what = g === 'อื่นๆ' || det.indexOf(g) === 0 ? det : `${g} ${det}`;
      const text = [what, qty && qty !== '-' ? qty : '', $('actPlotNm').innerText, wks.length ? wks.join(' + ') : '', $('act_rmk').value].filter(Boolean).join(' · ').slice(0, 200);
      const btn = $('btnSaveAct'); btn.disabled = true; btn.innerText = 'กำลังลง…';
      callApi('remOp', [{ fn: 'add', id: 'R' + Date.now(), p: { date: iso, text, lead_days: 1 } }])
        .then(d => { gData.reminders = d.reminders || []; hideModal('actModal'); render(); planToast(`🔔 ลงนัดวันที่ ${isoToBE(iso)} แล้ว · ขึ้นในปฏิทิน + LINE เช้า`); })
        .catch(e => alert('❌ ' + e.message)).finally(() => { btn.disabled = false; actPlanMode(); });
    }
    function submitAct() {
      let g = $('act_grp').value, det = 'ราดร่อง/ขึ้นน้ำ', eq = '-', qty = '-', usage = [];
      const fert = collectFert();
      if (g === 'ขึ้นน้ำ') {
        det = $('water_det').value || 'ราดร่อง/ขึ้นน้ำ';
        let pms = []; document.querySelectorAll('.pm-chk:checked').forEach(c => pms.push(c.value));
        eq = pms.length ? pms.join(', ') : '-';
      } else if (g === 'รถไถเตรียมดิน/บำรุง') {
        det = $('trac_task').value; eq = $('act_eq').value;
        if (det === 'ฝังปุ๋ย' && fert.items.length) { det = `ฝังปุ๋ย | ${fert.str}`; qty = `${fert.total} กระสอบ`; usage = fert.items; }
      } else if (g === 'ฉีดยา') {
        let sc = []; document.querySelectorAll('.c-chk:checked').forEach(c => sc.push(c.value));
        det = sc.length ? sc.join('+') : 'ฉีดยาคุมหญ้า';
        let q = $('chem_qty').value; qty = q ? q + ' ถัง' : '-';
        usage = chemUsage();
      } else if (g === 'ใส่ปุ๋ย') {
        det = $('gen_det').value || 'บำรุงรักษา';
        if (fert.items.length) { det = `${det} | ${fert.str}`; qty = `${fert.total} กระสอบ`; usage = fert.items; }
        else { const tb = num($('fert_total').value); qty = $('gen_qty').value || (tb > 0 ? `${tb} กระสอบ` : '-'); }
      } else if (g === 'ตัดอ้อย') {
        det = `${$('harv_method').value} - ${$('harv_burn').value}`;
        let trs = []; document.querySelectorAll('.tr-chk:checked').forEach(c => trs.push(c.value));
        eq = trs.length ? trs.join(', ') : '-';
        qty = $('harv_qty').value || '-';
      }
      const hire = hireGrp(g) ? hireCollect() : null;
      if (hire) {
        if (g === 'รถไถเตรียมดิน/บำรุง') {
          eq = 'รถจ้าง' + (hire.by ? ' ' + hire.by : '');
          const pids = $('act_pid').value.split(',').filter(Boolean);
          if (qty === '-' && pids.length === 1 && hire.u !== 'เหมา' && hire.q[0]) qty = `${hire.q[0]} ${hire.u}`;
        }
        if (hire.u !== 'เหมา' && !hire.r && !confirm('ยังไม่ได้ใส่ราคาต่อหน่วย บันทึกไปก่อนแล้วค่อยแก้?')) return;
        if (hire.u === 'เหมา' && !hire.q.some(Boolean) && !confirm('ยังไม่ได้ใส่ค่าเหมา บันทึกไปก่อนแล้วค่อยแก้?')) return; // รีวิวก้อน 8
      }
      if ($('mode_plan').checked) { let wp = []; document.querySelectorAll('.w-chk:checked').forEach(c => wp.push(c.value)); return actPlanSave(g, det, qty, wp); }
      if (!checkDate($('act_dt').value)) return;
      let wks = []; document.querySelectorAll('.w-chk:checked').forEach(c => wks.push(c.value));

      const fertBags = (g === 'ใส่ปุ๋ย' || (g === 'รถไถเตรียมดิน/บำรุง' && $('trac_task').value === 'ฝังปุ๋ย')) ? (fert.total || num($('fert_total').value)) : 0;
      let actRmk = $('act_rmk').value;
      if (fertBags > 0 && !/\d+(?:\.\d+)?\s*(?:กระสอบ|ลูก)/.test(actRmk)) actRmk = (actRmk ? actRmk + ' ' : '') + `${fertBags} กระสอบ`;
      const base = {
        edit_log_id: $('edit_log_id').value, plotIds: $('act_pid').value.split(',').filter(Boolean), activity_group: g, activity_detail: det,
        equipment: eq, quantity: qty, operator: wks.length ? wks.join(' + ') : 'ไม่ระบุ',
        custom_date: isoToBE($('act_dt').value), remark: actRmk,
        is_ongoing: $('mode_ongoing').checked, usage, hire
      };
      // ทำหลายวัน (เช่น โทรถามงานแล้วลงย้อนหลัง): บันทึกแยกวันละ 1 รายการ ให้สรุปงานคนงานนับวันถูก
      const d1 = $('act_dt').value, d2 = $('act_dt2').value;
      if (!base.edit_log_id && d2 && d2 > d1) {
        const days = []; for (let t = new Date(d1 + 'T00:00:00'); ; t.setDate(t.getDate() + 1)) {
          const iso = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; if (iso > d2) break; days.push(iso);
        }
        if (days.length > 31) return alert('ช่วงวันยาวเกิน 31 วัน');
        if (!checkDate(d2)) return;
        const rng = `${thDate(d1)}–${thDate(d2)}`;
        const pl = { plot_name: base.plotIds.map(id => ((gData.plots || []).find(x => x.plot_id === id) || { plot_name: id }).plot_name).join(', ') };
        const stayAll = (' ' + base.remark + ' ').includes(' ค้างคืน ');
        let nNight = 0;
        const perDay = days.map((d, k) => {
          const isLast = k === days.length - 1, tg = wsTags(dayRmk(base.remark, isLast));
          if (tg.includes('ค้างคืน')) nNight++;
          let txt = tg.includes('ค้างคืน') ? 'ค้างคืน' : tg.includes('เลิกเที่ยง') ? (stayAll && isLast ? 'เลิกเที่ยง กลับบ้าน' : 'ครึ่งวัน (เลิกเที่ยง)')
            : (stayAll && isLast ? 'เต็มวัน ไม่ค้างที่นี่ (ไปแปลงอื่นต่อ)' : 'เต็มวัน');
          return `${thDate(d).replace(/ \d+$/, '')} : ${txt}`;
        }).join('\n');
        const msg = `${g} · ${pl ? pl.plot_name : ''}\nคน: ${wks.length ? wks.join(', ') : 'ไม่ระบุ'}\n\n${perDay}\n\nรวม ${days.length} วัน${nNight ? ' · ค้าง ' + nNight + ' คืน' : ''}${base.is_ongoing ? '\n\nสถานะ: ยังไม่เสร็จ' : ''}\n\nถูกต้องไหม?`;
        if (!confirm(msg)) return;
        const btn = $('btnSaveAct'); let i = 0;
        const next = d => {
          if (i >= days.length) { hideModal('actModal'); pkAfterSave(); init(d); return; }
          const first = i === 0, last = i === days.length - 1, day = days[i++];
          const p = { ...base, custom_date: isoToBE(day), is_ongoing: last ? base.is_ongoing : false,
            remark: (r => `${r ? r + ' ' : ''}(ช่วง ${rng} วันที่ ${i}/${days.length})`)(dayRmk(base.remark, last)),
            quantity: first ? base.quantity : '-', usage: first ? base.usage : undefined, hire: first ? base.hire : undefined };
          call('saveActivities', [p], next, btn, `⏳ กำลังบันทึก ${i}/${days.length} วัน...`);
        };
        return next();
      }
      call('saveActivities', [base], d => { hideModal('actModal'); pkAfterSave(); init(d); }, $('btnSaveAct'));
    }


    // ===== 📋 ขั้นตอนอ้อยใหม่ / อ้อยตอ (flowchart แก้ได้ · มีทางแยก · สถานะแต่ละแปลงดูจากบันทึกจริง + คำตอบรายแปลง) =====
    // ทำแล้ว = มีบันทึกกลุ่ม/คำตรง ในช่วง f−20 ถึง t+45 วัน · ถึงคิว = อายุอยู่ในช่วงและยังไม่มีบันทึก · เลยช่วงไม่มีบันทึก = เทา (ไม่เตือนแดง)
    // คำตอบรายแปลงอยู่ในชีต Flow แถว key 'ans:<plot_id>' (saveFlowAns) · แกนคิดเหมือน gas/Flow.gs ทุกตัวอักษร
    const FL_RT = 'รถไถเตรียมดิน/บำรุง';
    const FL_G = [[FL_RT, 'รถไถ'], ['ขึ้นน้ำ', 'ขึ้นน้ำ'], ['ฉีดยา', 'ฉีดยา'], ['ใส่ปุ๋ย', 'ปุ๋ย / งานคน'], ['ตัดอ้อย', 'ตัดอ้อย']];
    const FL_K = [['once', 'ปกติ', 'ทำครั้งเดียวในช่วงวัน ทำแล้วติ๊กผ่าน'], ['repeat', 'ทำซ้ำได้', 'ครั้งที่ 2 ขึ้น "ถึงคิว" เมื่อกด "ต้องทำซ้ำ" ที่แปลงนั้นเท่านั้น'],
      ['branch', 'มีกิ่ง', 'งานแทรกเฉพาะแปลงที่เข้าเงื่อนไข แล้วกลับเส้นหลัก'], ['ask', 'มีคำถาม', 'แอปถามรายแปลงในหน้าแรก คำตอบเลือกทางเดิน'], ['note', 'ข้อควรจำ', 'ไม่มีงาน ไม่เตือน']];
    const FL_GO = { do: 'ทำขั้นนี้', skip: 'ข้ามขั้นนี้', next: 'ไปต่อ (แยกทาง)', ratoon: 'ไปผังอ้อยตอ', replant: 'รื้อ → อ้อยใหม่' };
    // ระยะการเจริญเติบโต (วันนับจากวันปลูก/วันตัด) — ทรูปลูกปัญญา, กรมส่งเสริมการเกษตร 2564, KBS
    const FL_PH = [[-9999, 'เตรียมดิน', 'ก่อนปลูก', 'รื้อตอ ไถ ตัดพันธุ์'], [0, 'ระยะงอก', '0–1.5 เดือน', 'หน่อโผล่พ้นดินใน 2–3 สัปดาห์ · ช่วงนี้ดูความงอกแล้วซ่อม'],
      [45, 'ระยะแตกกอ', '1.5–4 เดือน', 'แตกกอมากสุด 2.5–4 เดือน · ปุ๋ย พรวน คุมหญ้าช่วงนี้ได้ผลสุด'], [121, 'ระยะย่างปล้อง', '4–8 เดือน', 'ลำยืดเร็ว ต้องการน้ำมาก · รถเข้าแปลงยากแล้ว'],
      [241, 'ระยะสุกแก่', '8 เดือน – ตัด', 'สะสมน้ำตาลจากโคนไปปลาย · ตัดอายุ 10–14 เดือน']];
    // ระยะอ้อยแบบรูป (14 พ.ย. 69 ผู้ใช้ส่งรูปตัวอย่าง 4 ช่อง: ไม่เอากราฟ/เลือกเดือน) · ความสูงค่าประมาณ ยังไม่ได้วัดจริงในไร่
    const FL_STAGE_SVG = '<svg viewBox="0 0 358 184" width="100%" role="img" aria-label="ความสูงอ้อยแต่ละระยะ" xmlns="http://www.w3.org/2000/svg"><rect x="31.0" y="4" width="76.5" height="176" rx="10" fill="#F6F4EA"/><path d="M31.0 166h76.5v4a10 10 0 0 1-10 10h-56.5a10 10 0 0 1-10-10z" fill="#8B6544"/><rect x="31.0" y="166" width="76.5" height="2.5" fill="#A47B55"/><rect x="113.5" y="4" width="76.5" height="176" rx="10" fill="#F6F4EA"/><path d="M113.5 166h76.5v4a10 10 0 0 1-10 10h-56.5a10 10 0 0 1-10-10z" fill="#8B6544"/><rect x="113.5" y="166" width="76.5" height="2.5" fill="#A47B55"/><rect x="196.0" y="4" width="76.5" height="176" rx="10" fill="#F6F4EA"/><path d="M196.0 166h76.5v4a10 10 0 0 1-10 10h-56.5a10 10 0 0 1-10-10z" fill="#8B6544"/><rect x="196.0" y="166" width="76.5" height="2.5" fill="#A47B55"/><rect x="278.5" y="4" width="76.5" height="176" rx="10" fill="#F6F4EA"/><path d="M278.5 166h76.5v4a10 10 0 0 1-10 10h-56.5a10 10 0 0 1-10-10z" fill="#8B6544"/><rect x="278.5" y="166" width="76.5" height="2.5" fill="#A47B55"/><line x1="22" y1="166" x2="26" y2="166" stroke="#8A8F8B"/><text x="19" y="169.5" font-size="10" fill="#6B736E" text-anchor="end" font-family="IBM Plex Sans Thai, sans-serif">0ม.</text><line x1="22" y1="129" x2="26" y2="129" stroke="#8A8F8B"/><text x="19" y="132.5" font-size="10" fill="#6B736E" text-anchor="end" font-family="IBM Plex Sans Thai, sans-serif">1ม.</text><line x1="22" y1="92" x2="26" y2="92" stroke="#8A8F8B"/><text x="19" y="95.5" font-size="10" fill="#6B736E" text-anchor="end" font-family="IBM Plex Sans Thai, sans-serif">2ม.</text><line x1="22" y1="55" x2="26" y2="55" stroke="#8A8F8B"/><text x="19" y="58.5" font-size="10" fill="#6B736E" text-anchor="end" font-family="IBM Plex Sans Thai, sans-serif">3ม.</text><line x1="22" y1="18" x2="26" y2="18" stroke="#8A8F8B"/><text x="19" y="21.5" font-size="10" fill="#6B736E" text-anchor="end" font-family="IBM Plex Sans Thai, sans-serif">4ม.</text><line x1="26" y1="166" x2="26" y2="18" stroke="#8A8F8B"/><line x1="28" y1="129" x2="356" y2="129" stroke="#CFCBBE" stroke-width="0.7" stroke-dasharray="3 3"/><line x1="28" y1="92" x2="356" y2="92" stroke="#CFCBBE" stroke-width="0.7" stroke-dasharray="3 3"/><line x1="28" y1="55" x2="356" y2="55" stroke="#CFCBBE" stroke-width="0.7" stroke-dasharray="3 3"/><line x1="28" y1="18" x2="356" y2="18" stroke="#CFCBBE" stroke-width="0.7" stroke-dasharray="3 3"/><path d="M58.2 175 q-3.3 3 -4.4 7" stroke="#B89A6A" stroke-width="1" fill="none"/><path d="M64.2 175 q-1.5 3 -2.0 7" stroke="#B89A6A" stroke-width="1" fill="none"/><path d="M71.2 175 q0.6 3 0.8 7" stroke="#B89A6A" stroke-width="1" fill="none"/><path d="M77.2 175 q2.4 3 3.2 7" stroke="#B89A6A" stroke-width="1" fill="none"/><path d="M81.2 175 q3.6 3 4.8 7" stroke="#B89A6A" stroke-width="1" fill="none"/><rect x="55.25" y="170" width="28" height="6" rx="3" fill="#C9B65A"/><rect x="68.25" y="170" width="2" height="6" fill="#8E7A2A"/><rect x="55.25" y="171" width="28" height="1" fill="#E3D48A"/><path d="M63.5 169.0 L63.9 168.1 L64.2 167.2 L64.5 166.2 L64.7 165.3 L64.8 164.4 L64.9 163.5 L64.9 162.6 L64.8 161.7 L64.7 160.8 L64.6 159.8 L64.4 158.9 L64.1 157.9 L64.5 157.1 L64.3 156.1 L63.8 156.0 L63.3 156.9 L63.4 157.8 L62.9 158.7 L62.5 159.6 L62.2 160.5 L62.0 161.5 L61.8 162.4 L61.8 163.4 L61.8 164.3 L61.9 165.3 L62.0 166.2 L62.3 167.1 L62.6 168.1 L63.0 169.0Z" fill="#3B8730"/><path d="M63.5 168.9 L63.6 168.0 L63.5 167.2 L63.4 166.4 L63.1 165.6 L62.8 164.9 L62.4 164.2 L61.9 163.5 L61.3 162.9 L60.7 162.4 L59.9 162.0 L59.1 161.7 L58.3 161.6 L57.8 160.9 L57.0 160.9 L56.7 161.3 L57.2 162.0 L57.9 162.1 L58.2 162.9 L58.6 163.6 L58.9 164.2 L59.2 164.8 L59.5 165.4 L59.9 166.0 L60.3 166.5 L60.7 167.0 L61.2 167.6 L61.7 168.1 L62.3 168.6 L63.0 169.1Z" fill="#7CC255"/><path d="M63.5 169.1 L64.2 168.6 L64.8 168.1 L65.3 167.6 L65.8 167.0 L66.2 166.5 L66.6 166.0 L67.0 165.4 L67.3 164.8 L67.6 164.2 L67.9 163.6 L68.3 162.9 L68.6 162.1 L69.3 162.0 L69.8 161.3 L69.5 160.9 L68.7 160.9 L68.2 161.6 L67.4 161.7 L66.6 162.0 L65.8 162.4 L65.2 162.9 L64.6 163.5 L64.1 164.2 L63.7 164.9 L63.4 165.6 L63.1 166.4 L63.0 167.2 L62.9 168.0 L63.0 168.9Z" fill="#55A63B"/><path d="M75.5 169.0 L75.9 168.3 L76.2 167.6 L76.5 166.9 L76.7 166.2 L76.8 165.5 L76.9 164.8 L76.9 164.1 L76.8 163.4 L76.7 162.7 L76.5 162.0 L76.3 161.2 L76.0 160.5 L76.4 159.8 L76.1 159.1 L75.6 159.0 L75.1 159.6 L75.3 160.4 L74.8 161.1 L74.5 161.8 L74.2 162.5 L74.0 163.2 L73.8 163.9 L73.8 164.6 L73.8 165.4 L73.9 166.1 L74.0 166.8 L74.3 167.6 L74.6 168.3 L75.0 169.0Z" fill="#3B8730"/><path d="M75.5 168.9 L75.6 168.2 L75.6 167.5 L75.6 166.9 L75.4 166.2 L75.2 165.6 L74.9 165.1 L74.5 164.6 L74.0 164.1 L73.5 163.7 L72.9 163.5 L72.2 163.3 L71.5 163.2 L71.1 162.6 L70.4 162.7 L70.2 163.1 L70.5 163.7 L71.1 163.8 L71.3 164.4 L71.5 165.0 L71.7 165.5 L71.9 166.0 L72.1 166.5 L72.4 166.9 L72.7 167.3 L73.0 167.7 L73.4 168.0 L73.9 168.4 L74.4 168.8 L75.0 169.1Z" fill="#7CC255"/><path d="M75.5 169.1 L76.1 168.8 L76.6 168.4 L77.1 168.0 L77.5 167.7 L77.8 167.3 L78.1 166.9 L78.4 166.5 L78.6 166.0 L78.8 165.5 L79.0 165.0 L79.2 164.4 L79.4 163.8 L80.0 163.7 L80.3 163.1 L80.1 162.7 L79.4 162.6 L79.0 163.2 L78.3 163.3 L77.6 163.5 L77.0 163.7 L76.5 164.1 L76.0 164.6 L75.6 165.1 L75.3 165.6 L75.1 166.2 L74.9 166.9 L74.9 167.5 L74.9 168.2 L75.0 168.9Z" fill="#55A63B"/><path d="M146.0 166.0 L146.3 163.9 L146.4 161.9 L146.3 159.9 L146.2 157.8 L145.9 155.8 L145.5 153.8 L144.9 151.9 L144.2 150.0 L143.3 148.1 L142.3 146.4 L141.1 144.7 L139.7 143.1 L139.1 141.2 L137.6 139.8 L137.2 140.0 L137.8 142.0 L139.0 143.5 L139.4 145.5 L139.8 147.4 L140.2 149.3 L140.6 151.2 L141.1 153.1 L141.5 154.9 L142.0 156.8 L142.6 158.6 L143.2 160.5 L143.9 162.3 L144.6 164.2 L145.5 166.0Z" fill="#3B8730"/><path d="M146.0 165.9 L145.8 163.8 L145.5 161.8 L144.9 159.8 L144.2 157.8 L143.3 155.9 L142.1 154.2 L140.7 152.5 L139.1 151.1 L137.3 149.9 L135.4 148.9 L133.4 148.3 L131.3 148.1 L129.4 147.2 L127.3 147.5 L127.3 148.0 L129.2 148.8 L131.1 148.8 L132.7 150.0 L134.1 151.3 L135.4 152.6 L136.7 153.9 L137.8 155.3 L138.9 156.7 L140.0 158.2 L141.0 159.7 L142.1 161.3 L143.1 162.9 L144.3 164.5 L145.5 166.1Z" fill="#55A63B"/><path d="M146.0 166.0 L146.7 164.1 L147.3 162.2 L147.8 160.4 L148.3 158.6 L148.8 156.8 L149.4 155.1 L150.0 153.4 L150.7 151.7 L151.4 150.1 L152.3 148.4 L153.3 146.8 L154.4 145.2 L156.2 144.5 L157.8 143.2 L157.5 142.7 L155.5 143.0 L154.0 144.5 L152.1 145.3 L150.3 146.6 L148.8 148.0 L147.5 149.7 L146.4 151.6 L145.6 153.6 L145.0 155.7 L144.7 157.8 L144.6 159.9 L144.7 161.9 L145.0 164.0 L145.5 166.0Z" fill="#7CC255"/><path d="M146.0 165.9 L145.4 164.0 L144.7 162.3 L143.7 160.6 L142.5 159.1 L141.1 157.7 L139.5 156.5 L137.6 155.6 L135.7 155.0 L133.6 154.8 L131.6 155.1 L129.7 155.7 L128.1 156.7 L126.2 157.3 L125.2 158.8 L125.5 159.2 L127.2 158.5 L128.5 157.4 L130.3 157.5 L131.9 157.7 L133.5 158.1 L134.9 158.7 L136.2 159.4 L137.6 160.1 L138.8 161.0 L140.1 161.9 L141.4 162.9 L142.7 163.9 L144.0 165.1 L145.5 166.1Z" fill="#7CC255"/><path d="M146.0 166.1 L147.1 164.6 L148.0 163.1 L148.9 161.7 L149.8 160.3 L150.8 159.1 L151.7 157.9 L152.7 156.7 L153.8 155.7 L155.0 154.7 L156.3 153.8 L157.8 153.1 L159.5 152.5 L161.1 153.2 L162.9 153.3 L163.1 152.8 L161.6 151.7 L159.6 151.7 L157.8 151.2 L155.8 151.2 L153.8 151.6 L151.9 152.4 L150.2 153.6 L148.8 155.0 L147.6 156.7 L146.7 158.4 L146.0 160.3 L145.6 162.2 L145.5 164.0 L145.5 165.9Z" fill="#55A63B"/><path d="M145.9 165.8 L145.1 164.4 L144.1 163.1 L143.0 162.0 L141.6 160.9 L140.1 160.2 L138.4 159.6 L136.6 159.4 L134.8 159.6 L133.1 160.2 L131.6 161.1 L130.4 162.3 L129.6 163.8 L128.4 164.9 L128.3 166.5 L128.8 166.7 L129.9 165.5 L130.3 164.2 L131.7 163.7 L133.0 163.4 L134.3 163.3 L135.5 163.3 L136.7 163.5 L137.8 163.7 L139.0 164.0 L140.2 164.3 L141.4 164.8 L142.7 165.2 L144.1 165.7 L145.6 166.2Z" fill="#3B8730"/><path d="M146.0 166.1 L147.3 165.2 L148.4 164.3 L149.5 163.5 L150.5 162.7 L151.6 162.0 L152.6 161.4 L153.6 160.8 L154.7 160.3 L155.8 159.9 L157.1 159.6 L158.4 159.5 L159.9 159.5 L160.7 160.6 L162.1 161.4 L162.5 161.1 L161.9 159.6 L160.4 158.9 L159.2 157.8 L157.7 157.0 L155.9 156.6 L154.2 156.6 L152.4 156.9 L150.8 157.7 L149.3 158.7 L148.1 159.9 L147.1 161.3 L146.4 162.8 L145.9 164.3 L145.5 165.9Z" fill="#3B8730"/><path d="M152.0 166.0 L152.6 163.7 L153.0 161.4 L153.4 159.1 L153.7 156.9 L154.0 154.6 L154.3 152.4 L154.5 150.1 L154.7 147.9 L154.8 145.6 L155.0 143.3 L155.2 141.0 L155.4 138.7 L156.5 136.7 L156.9 134.3 L156.4 134.1 L155.0 136.1 L154.6 138.4 L153.4 140.5 L152.4 142.7 L151.6 144.9 L151.0 147.2 L150.5 149.5 L150.2 151.9 L150.0 154.3 L150.1 156.6 L150.2 159.0 L150.5 161.3 L150.9 163.7 L151.5 166.0Z" fill="#3B8730"/><path d="M152.0 165.9 L152.1 163.5 L152.0 161.1 L151.7 158.8 L151.1 156.4 L150.4 154.0 L149.4 151.8 L148.1 149.6 L146.5 147.7 L144.7 146.0 L142.7 144.5 L140.5 143.4 L138.2 142.6 L136.2 141.3 L133.8 141.2 L133.7 141.7 L135.7 142.8 L137.9 143.4 L139.6 145.0 L141.1 146.6 L142.5 148.3 L143.7 150.1 L144.8 152.0 L145.8 153.8 L146.8 155.7 L147.7 157.7 L148.6 159.7 L149.5 161.8 L150.4 163.9 L151.5 166.1Z" fill="#55A63B"/><path d="M152.0 166.1 L153.1 163.9 L154.0 161.8 L154.9 159.7 L155.8 157.7 L156.7 155.7 L157.7 153.8 L158.7 152.0 L159.8 150.1 L161.0 148.3 L162.4 146.6 L163.9 145.0 L165.6 143.4 L167.8 142.8 L169.8 141.7 L169.7 141.2 L167.3 141.3 L165.3 142.6 L163.0 143.4 L160.8 144.5 L158.8 146.0 L157.0 147.7 L155.4 149.6 L154.1 151.8 L153.1 154.0 L152.4 156.4 L151.8 158.8 L151.5 161.1 L151.4 163.5 L151.5 165.9Z" fill="#7CC255"/><path d="M152.0 165.9 L151.6 163.7 L151.0 161.6 L150.1 159.6 L149.0 157.6 L147.7 155.8 L146.0 154.1 L144.1 152.7 L142.0 151.7 L139.7 151.1 L137.4 150.9 L135.1 151.3 L133.0 152.1 L130.8 152.4 L129.2 153.9 L129.5 154.3 L131.6 153.8 L133.3 152.8 L135.4 153.1 L137.3 153.6 L139.0 154.3 L140.6 155.2 L142.1 156.2 L143.5 157.4 L144.9 158.6 L146.2 160.0 L147.5 161.4 L148.8 162.9 L150.1 164.5 L151.5 166.1Z" fill="#7CC255"/><path d="M152.0 166.1 L153.4 164.5 L154.7 162.9 L156.0 161.4 L157.3 160.0 L158.6 158.6 L160.0 157.4 L161.4 156.2 L162.9 155.2 L164.5 154.3 L166.2 153.6 L168.1 153.1 L170.2 152.8 L171.9 153.8 L174.0 154.3 L174.3 153.9 L172.7 152.4 L170.5 152.1 L168.4 151.3 L166.1 150.9 L163.8 151.1 L161.5 151.7 L159.4 152.7 L157.5 154.1 L155.8 155.8 L154.5 157.6 L153.4 159.6 L152.5 161.6 L151.9 163.7 L151.5 165.9Z" fill="#55A63B"/><path d="M151.9 165.8 L151.2 164.1 L150.3 162.5 L149.1 161.0 L147.7 159.7 L146.1 158.5 L144.3 157.6 L142.3 157.1 L140.3 156.9 L138.3 157.2 L136.4 157.9 L134.8 159.0 L133.5 160.5 L131.9 161.6 L131.5 163.4 L131.9 163.6 L133.3 162.4 L134.1 161.1 L135.8 160.6 L137.4 160.4 L138.9 160.5 L140.3 160.7 L141.7 161.0 L143.1 161.5 L144.4 162.1 L145.8 162.8 L147.1 163.5 L148.5 164.4 L150.0 165.3 L151.6 166.2Z" fill="#3B8730"/><path d="M151.9 166.2 L153.5 165.3 L155.0 164.4 L156.4 163.5 L157.7 162.8 L159.1 162.1 L160.4 161.5 L161.8 161.0 L163.2 160.7 L164.6 160.5 L166.1 160.4 L167.7 160.6 L169.4 161.1 L170.2 162.4 L171.6 163.6 L172.0 163.4 L171.6 161.6 L170.0 160.5 L168.7 159.0 L167.1 157.9 L165.2 157.2 L163.2 156.9 L161.2 157.1 L159.2 157.6 L157.4 158.5 L155.8 159.7 L154.4 161.0 L153.2 162.5 L152.3 164.1 L151.6 165.8Z" fill="#3B8730"/><path d="M158.0 166.0 L158.9 164.2 L159.6 162.3 L160.3 160.5 L160.9 158.6 L161.5 156.8 L162.0 154.9 L162.4 153.1 L162.9 151.2 L163.3 149.3 L163.7 147.4 L164.1 145.5 L164.5 143.5 L165.7 142.0 L166.3 140.0 L165.9 139.8 L164.4 141.2 L163.8 143.1 L162.4 144.7 L161.2 146.4 L160.2 148.1 L159.3 150.0 L158.6 151.9 L158.0 153.8 L157.6 155.8 L157.3 157.8 L157.2 159.9 L157.1 161.9 L157.2 163.9 L157.5 166.0Z" fill="#3B8730"/><path d="M158.0 166.0 L158.5 164.0 L158.8 161.9 L158.9 159.9 L158.8 157.8 L158.5 155.7 L157.9 153.6 L157.1 151.6 L156.0 149.7 L154.7 148.0 L153.2 146.6 L151.4 145.3 L149.5 144.5 L148.0 143.0 L146.0 142.7 L145.7 143.2 L147.3 144.5 L149.1 145.2 L150.2 146.8 L151.2 148.4 L152.1 150.1 L152.8 151.7 L153.5 153.4 L154.1 155.1 L154.7 156.8 L155.2 158.6 L155.7 160.4 L156.2 162.2 L156.8 164.1 L157.5 166.0Z" fill="#55A63B"/><path d="M158.0 166.1 L159.2 164.5 L160.4 162.9 L161.4 161.3 L162.5 159.7 L163.5 158.2 L164.6 156.7 L165.7 155.3 L166.8 153.9 L168.1 152.6 L169.4 151.3 L170.8 150.0 L172.4 148.8 L174.3 148.8 L176.2 148.0 L176.2 147.5 L174.1 147.2 L172.2 148.1 L170.1 148.3 L168.1 148.9 L166.2 149.9 L164.4 151.1 L162.8 152.5 L161.4 154.2 L160.2 155.9 L159.3 157.8 L158.6 159.8 L158.0 161.8 L157.7 163.8 L157.5 165.9Z" fill="#7CC255"/><path d="M158.0 165.9 L158.0 164.0 L157.9 162.2 L157.5 160.3 L156.8 158.4 L155.9 156.7 L154.7 155.0 L153.3 153.6 L151.6 152.4 L149.7 151.6 L147.7 151.2 L145.7 151.2 L143.9 151.7 L141.9 151.7 L140.4 152.8 L140.6 153.3 L142.4 153.2 L144.0 152.5 L145.7 153.1 L147.2 153.8 L148.5 154.7 L149.7 155.7 L150.8 156.7 L151.8 157.9 L152.7 159.1 L153.7 160.3 L154.6 161.7 L155.5 163.1 L156.4 164.6 L157.5 166.1Z" fill="#7CC255"/><path d="M158.0 166.1 L159.5 165.1 L160.8 163.9 L162.1 162.9 L163.4 161.9 L164.7 161.0 L165.9 160.1 L167.3 159.4 L168.6 158.7 L170.0 158.1 L171.6 157.7 L173.2 157.5 L175.0 157.4 L176.3 158.5 L178.0 159.2 L178.3 158.8 L177.3 157.3 L175.4 156.7 L173.8 155.7 L171.9 155.1 L169.9 154.8 L167.8 155.0 L165.9 155.6 L164.0 156.5 L162.4 157.7 L161.0 159.1 L159.8 160.6 L158.8 162.3 L158.1 164.0 L157.5 165.9Z" fill="#55A63B"/><path d="M158.0 165.9 L157.6 164.3 L157.1 162.8 L156.4 161.3 L155.4 159.9 L154.2 158.7 L152.7 157.7 L151.1 156.9 L149.3 156.6 L147.6 156.6 L145.8 157.0 L144.3 157.8 L143.1 158.9 L141.6 159.6 L141.0 161.1 L141.4 161.4 L142.8 160.6 L143.6 159.5 L145.1 159.5 L146.4 159.6 L147.7 159.9 L148.8 160.3 L149.9 160.8 L150.9 161.4 L151.9 162.0 L153.0 162.7 L154.0 163.5 L155.1 164.3 L156.2 165.2 L157.5 166.1Z" fill="#3B8730"/><path d="M157.9 166.2 L159.4 165.7 L160.8 165.2 L162.1 164.8 L163.3 164.3 L164.5 164.0 L165.7 163.7 L166.8 163.5 L168.0 163.3 L169.2 163.3 L170.5 163.4 L171.8 163.7 L173.2 164.2 L173.6 165.5 L174.7 166.7 L175.2 166.5 L175.1 164.9 L173.9 163.8 L173.1 162.3 L171.9 161.1 L170.4 160.2 L168.7 159.6 L166.9 159.4 L165.1 159.6 L163.4 160.2 L161.9 160.9 L160.5 162.0 L159.4 163.1 L158.4 164.4 L157.6 165.8Z" fill="#3B8730"/><path d="M224.9 166 L222.5 119.8 L226.0 119.8 L229.6 166Z" fill="#C9B65A"/><path d="M225.8 166 L223.2 119.8" stroke="#E3D48A" stroke-width="1"/><rect x="224.6" y="160.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="224.0" y="151.5" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="223.5" y="143.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="222.9" y="134.5" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="222.4" y="126.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M224.5 119.8 L225.1 117.6 L225.6 115.4 L226.0 113.2 L226.3 111.1 L226.5 109.0 L226.7 106.8 L226.8 104.7 L226.9 102.5 L227.0 100.4 L227.0 98.2 L226.9 96.0 L226.9 93.8 L227.8 91.8 L227.8 89.5 L227.3 89.4 L226.2 91.3 L226.1 93.6 L225.0 95.6 L224.2 97.7 L223.5 99.9 L223.0 102.0 L222.7 104.2 L222.4 106.5 L222.4 108.7 L222.4 110.9 L222.6 113.1 L222.9 115.4 L223.4 117.6 L224.0 119.8Z" fill="#3B8730"/><path d="M224.5 119.7 L224.7 117.0 L224.6 114.4 L224.4 111.7 L223.9 109.1 L223.2 106.5 L222.2 103.9 L220.9 101.5 L219.3 99.2 L217.5 97.2 L215.4 95.4 L213.1 93.9 L210.7 92.8 L208.6 91.2 L206.0 90.7 L205.8 91.2 L207.9 92.7 L210.3 93.6 L212.0 95.5 L213.6 97.5 L214.9 99.5 L216.2 101.6 L217.3 103.7 L218.3 105.9 L219.3 108.1 L220.2 110.3 L221.1 112.6 L222.0 115.0 L222.9 117.4 L224.0 119.8Z" fill="#55A63B"/><path d="M224.5 119.8 L225.6 117.4 L226.5 115.0 L227.4 112.6 L228.3 110.3 L229.2 108.1 L230.2 105.9 L231.2 103.7 L232.3 101.6 L233.6 99.5 L234.9 97.5 L236.5 95.5 L238.2 93.6 L240.6 92.7 L242.7 91.2 L242.5 90.7 L239.9 91.2 L237.8 92.8 L235.4 93.9 L233.1 95.4 L231.0 97.2 L229.2 99.2 L227.6 101.5 L226.3 103.9 L225.3 106.5 L224.6 109.1 L224.1 111.7 L223.9 114.4 L223.8 117.0 L224.0 119.7Z" fill="#7CC255"/><path d="M224.5 119.6 L224.0 117.0 L223.3 114.4 L222.3 111.9 L221.0 109.5 L219.4 107.2 L217.6 105.1 L215.4 103.3 L212.9 101.9 L210.2 100.9 L207.4 100.5 L204.7 100.5 L202.1 101.2 L199.3 101.4 L197.2 102.9 L197.3 103.4 L199.9 102.9 L202.2 102.0 L204.7 102.5 L207.1 103.2 L209.2 104.2 L211.2 105.5 L213.1 106.8 L214.8 108.4 L216.4 110.0 L218.0 111.8 L219.5 113.7 L220.9 115.7 L222.4 117.8 L224.0 119.9Z" fill="#7CC255"/><path d="M224.5 119.9 L226.1 117.8 L227.6 115.7 L229.0 113.7 L230.5 111.8 L232.1 110.0 L233.7 108.4 L235.4 106.8 L237.3 105.5 L239.3 104.2 L241.4 103.2 L243.8 102.5 L246.3 102.0 L248.6 102.9 L251.2 103.4 L251.3 102.9 L249.2 101.4 L246.4 101.2 L243.8 100.5 L241.1 100.5 L238.3 100.9 L235.6 101.9 L233.1 103.3 L230.9 105.1 L229.1 107.2 L227.5 109.5 L226.2 111.9 L225.2 114.4 L224.5 117.0 L224.0 119.6Z" fill="#55A63B"/><path d="M224.4 119.6 L223.5 117.4 L222.3 115.2 L220.9 113.2 L219.2 111.4 L217.2 109.7 L214.9 108.4 L212.4 107.6 L209.8 107.2 L207.2 107.3 L204.7 108.0 L202.4 109.2 L200.6 110.8 L198.5 112.2 L197.6 114.4 L198.0 114.7 L199.8 113.2 L201.2 111.5 L203.4 110.8 L205.5 110.6 L207.6 110.7 L209.6 111.1 L211.5 111.7 L213.4 112.5 L215.1 113.4 L216.9 114.5 L218.6 115.7 L220.4 117.1 L222.1 118.5 L224.1 119.9Z" fill="#3B8730"/><path d="M224.4 119.9 L226.4 118.5 L228.1 117.1 L229.9 115.7 L231.6 114.5 L233.4 113.4 L235.1 112.5 L237.0 111.7 L238.9 111.1 L240.9 110.7 L243.0 110.6 L245.1 110.8 L247.3 111.5 L248.7 113.2 L250.5 114.7 L250.9 114.4 L250.0 112.2 L247.9 110.8 L246.1 109.2 L243.8 108.0 L241.3 107.3 L238.7 107.2 L236.1 107.6 L233.6 108.4 L231.3 109.7 L229.3 111.4 L227.6 113.2 L226.2 115.2 L225.0 117.4 L224.1 119.6Z" fill="#3B8730"/><path d="M224.4 119.6 L223.5 117.9 L222.4 116.4 L221.1 115.0 L219.6 113.7 L217.8 112.7 L215.9 112.0 L213.9 111.7 L211.8 111.8 L209.8 112.3 L208.0 113.2 L206.5 114.6 L205.4 116.2 L203.9 117.4 L203.7 119.3 L204.1 119.5 L205.4 118.1 L206.1 116.7 L207.7 116.0 L209.3 115.7 L210.8 115.6 L212.3 115.7 L213.7 115.9 L215.1 116.3 L216.5 116.7 L217.9 117.2 L219.3 117.8 L220.8 118.5 L222.4 119.3 L224.1 119.9Z" fill="#55A63B"/><path d="M224.4 119.9 L226.1 119.3 L227.7 118.5 L229.2 117.8 L230.6 117.2 L232.0 116.7 L233.4 116.3 L234.8 115.9 L236.2 115.7 L237.7 115.6 L239.2 115.7 L240.8 116.0 L242.4 116.7 L243.1 118.1 L244.4 119.5 L244.8 119.3 L244.6 117.4 L243.1 116.2 L242.0 114.6 L240.5 113.2 L238.7 112.3 L236.7 111.8 L234.6 111.7 L232.6 112.0 L230.7 112.7 L228.9 113.7 L227.4 115.0 L226.1 116.4 L225.0 117.9 L224.1 119.6Z" fill="#7CC255"/><path d="M238.9 166 L242.5 123.5 L246.0 123.5 L243.6 166Z" fill="#C9B65A"/><path d="M239.8 166 L243.2 123.5" stroke="#E3D48A" stroke-width="1"/><rect x="239.4" y="160.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="240.0" y="151.5" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="240.6" y="143.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="241.2" y="134.5" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M244.5 123.5 L245.1 121.3 L245.6 119.1 L246.0 116.9 L246.3 114.8 L246.5 112.7 L246.7 110.5 L246.8 108.4 L246.9 106.2 L247.0 104.1 L247.0 101.9 L246.9 99.7 L246.9 97.5 L247.8 95.5 L247.8 93.2 L247.3 93.1 L246.2 95.0 L246.1 97.3 L245.0 99.3 L244.2 101.4 L243.5 103.6 L243.0 105.7 L242.7 107.9 L242.4 110.2 L242.4 112.4 L242.4 114.6 L242.6 116.8 L242.9 119.1 L243.4 121.3 L244.0 123.5Z" fill="#3B8730"/><path d="M244.5 123.4 L244.7 120.7 L244.6 118.1 L244.4 115.4 L243.9 112.8 L243.2 110.2 L242.2 107.6 L240.9 105.2 L239.3 102.9 L237.5 100.9 L235.4 99.1 L233.1 97.6 L230.7 96.5 L228.6 94.9 L226.0 94.4 L225.8 94.9 L227.9 96.4 L230.3 97.3 L232.0 99.2 L233.6 101.2 L234.9 103.2 L236.2 105.3 L237.3 107.4 L238.3 109.6 L239.3 111.8 L240.2 114.0 L241.1 116.3 L242.0 118.7 L242.9 121.1 L244.0 123.5Z" fill="#55A63B"/><path d="M244.5 123.5 L245.6 121.1 L246.5 118.7 L247.4 116.3 L248.3 114.0 L249.2 111.8 L250.2 109.6 L251.2 107.4 L252.3 105.3 L253.6 103.2 L254.9 101.2 L256.5 99.2 L258.2 97.3 L260.6 96.4 L262.7 94.9 L262.5 94.4 L259.9 94.9 L257.8 96.5 L255.4 97.6 L253.1 99.1 L251.0 100.9 L249.2 102.9 L247.6 105.2 L246.3 107.6 L245.3 110.2 L244.6 112.8 L244.1 115.4 L243.9 118.1 L243.8 120.7 L244.0 123.4Z" fill="#7CC255"/><path d="M244.5 123.3 L244.0 120.7 L243.3 118.1 L242.3 115.6 L241.0 113.2 L239.4 110.9 L237.6 108.8 L235.4 107.0 L232.9 105.6 L230.2 104.6 L227.4 104.2 L224.7 104.2 L222.1 104.9 L219.3 105.1 L217.2 106.6 L217.3 107.1 L219.9 106.6 L222.2 105.7 L224.7 106.2 L227.1 106.9 L229.2 107.9 L231.2 109.2 L233.1 110.5 L234.8 112.1 L236.4 113.7 L238.0 115.5 L239.5 117.4 L240.9 119.4 L242.4 121.5 L244.0 123.6Z" fill="#7CC255"/><path d="M244.5 123.6 L246.1 121.5 L247.6 119.4 L249.0 117.4 L250.5 115.5 L252.1 113.7 L253.7 112.1 L255.4 110.5 L257.3 109.2 L259.3 107.9 L261.4 106.9 L263.8 106.2 L266.3 105.7 L268.6 106.6 L271.2 107.1 L271.3 106.6 L269.2 105.1 L266.4 104.9 L263.8 104.2 L261.1 104.2 L258.3 104.6 L255.6 105.6 L253.1 107.0 L250.9 108.8 L249.1 110.9 L247.5 113.2 L246.2 115.6 L245.2 118.1 L244.5 120.7 L244.0 123.3Z" fill="#55A63B"/><path d="M244.4 123.3 L243.5 121.1 L242.3 118.9 L240.9 116.9 L239.2 115.1 L237.2 113.4 L234.9 112.1 L232.4 111.3 L229.8 110.9 L227.2 111.0 L224.7 111.7 L222.4 112.9 L220.6 114.5 L218.5 115.9 L217.6 118.1 L218.0 118.4 L219.8 116.9 L221.2 115.2 L223.4 114.5 L225.5 114.3 L227.6 114.4 L229.6 114.8 L231.5 115.4 L233.4 116.2 L235.1 117.1 L236.9 118.2 L238.6 119.4 L240.4 120.8 L242.1 122.2 L244.1 123.6Z" fill="#3B8730"/><path d="M244.4 123.6 L246.4 122.2 L248.1 120.8 L249.9 119.4 L251.6 118.2 L253.4 117.1 L255.1 116.2 L257.0 115.4 L258.9 114.8 L260.9 114.4 L263.0 114.3 L265.1 114.5 L267.3 115.2 L268.7 116.9 L270.5 118.4 L270.9 118.1 L270.0 115.9 L267.9 114.5 L266.1 112.9 L263.8 111.7 L261.3 111.0 L258.7 110.9 L256.1 111.3 L253.6 112.1 L251.3 113.4 L249.3 115.1 L247.6 116.9 L246.2 118.9 L245.0 121.1 L244.1 123.3Z" fill="#3B8730"/><path d="M244.4 123.3 L243.5 121.6 L242.4 120.1 L241.1 118.7 L239.6 117.4 L237.8 116.4 L235.9 115.7 L233.9 115.4 L231.8 115.5 L229.8 116.0 L228.0 116.9 L226.5 118.3 L225.4 119.9 L223.9 121.1 L223.7 123.0 L224.1 123.2 L225.4 121.8 L226.1 120.4 L227.7 119.7 L229.3 119.4 L230.8 119.3 L232.3 119.4 L233.7 119.6 L235.1 120.0 L236.5 120.4 L237.9 120.9 L239.3 121.5 L240.8 122.2 L242.4 123.0 L244.1 123.6Z" fill="#55A63B"/><path d="M244.4 123.6 L246.1 123.0 L247.7 122.2 L249.2 121.5 L250.6 120.9 L252.0 120.4 L253.4 120.0 L254.8 119.6 L256.2 119.4 L257.7 119.3 L259.2 119.4 L260.8 119.7 L262.4 120.4 L263.1 121.8 L264.4 123.2 L264.8 123.0 L264.6 121.1 L263.1 119.9 L262.0 118.3 L260.5 116.9 L258.7 116.0 L256.7 115.5 L254.6 115.4 L252.6 115.7 L250.7 116.4 L248.9 117.4 L247.4 118.7 L246.1 120.1 L245.0 121.6 L244.1 123.3Z" fill="#7CC255"/><path d="M231.9 166 L232.5 114.2 L236.0 114.2 L236.6 166Z" fill="#C9B65A"/><path d="M232.8 166 L233.2 114.2" stroke="#E3D48A" stroke-width="1"/><rect x="231.9" y="160.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="231.9" y="151.5" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="231.9" y="143.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="231.9" y="134.5" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="231.9" y="126.0" width="4.6" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M234.5 114.2 L235.1 112.0 L235.6 109.8 L236.0 107.7 L236.3 105.5 L236.5 103.4 L236.7 101.3 L236.8 99.1 L236.9 97.0 L237.0 94.8 L237.0 92.7 L236.9 90.5 L236.9 88.2 L237.8 86.2 L237.8 84.0 L237.3 83.8 L236.2 85.8 L236.1 88.0 L235.0 90.1 L234.2 92.2 L233.5 94.3 L233.0 96.5 L232.7 98.7 L232.4 100.9 L232.4 103.1 L232.4 105.4 L232.6 107.6 L232.9 109.8 L233.4 112.0 L234.0 114.2Z" fill="#3B8730"/><path d="M234.5 114.2 L234.7 111.5 L234.6 108.8 L234.4 106.2 L233.9 103.5 L233.2 100.9 L232.2 98.4 L230.9 96.0 L229.3 93.7 L227.5 91.6 L225.4 89.8 L223.1 88.4 L220.7 87.3 L218.6 85.6 L216.0 85.2 L215.8 85.7 L217.9 87.2 L220.3 88.0 L222.0 89.9 L223.6 91.9 L224.9 94.0 L226.2 96.0 L227.3 98.2 L228.3 100.3 L229.3 102.5 L230.2 104.8 L231.1 107.1 L232.0 109.4 L232.9 111.8 L234.0 114.2Z" fill="#55A63B"/><path d="M234.5 114.2 L235.6 111.8 L236.5 109.4 L237.4 107.1 L238.3 104.8 L239.2 102.5 L240.2 100.3 L241.2 98.2 L242.3 96.0 L243.6 94.0 L244.9 91.9 L246.5 89.9 L248.2 88.0 L250.6 87.2 L252.7 85.7 L252.5 85.2 L249.9 85.6 L247.8 87.3 L245.4 88.4 L243.1 89.8 L241.0 91.6 L239.2 93.7 L237.6 96.0 L236.3 98.4 L235.3 100.9 L234.6 103.5 L234.1 106.2 L233.9 108.8 L233.8 111.5 L234.0 114.2Z" fill="#7CC255"/><path d="M234.5 114.1 L234.0 111.5 L233.3 108.9 L232.3 106.4 L231.0 103.9 L229.4 101.6 L227.6 99.5 L225.4 97.8 L222.9 96.3 L220.2 95.4 L217.4 94.9 L214.7 95.0 L212.1 95.6 L209.3 95.8 L207.2 97.3 L207.3 97.8 L209.9 97.3 L212.2 96.4 L214.7 96.9 L217.1 97.7 L219.2 98.7 L221.2 99.9 L223.1 101.3 L224.8 102.8 L226.4 104.5 L228.0 106.3 L229.5 108.2 L230.9 110.2 L232.4 112.2 L234.0 114.3Z" fill="#7CC255"/><path d="M234.5 114.3 L236.1 112.2 L237.6 110.2 L239.0 108.2 L240.5 106.3 L242.1 104.5 L243.7 102.8 L245.4 101.3 L247.3 99.9 L249.3 98.7 L251.4 97.7 L253.8 96.9 L256.3 96.4 L258.6 97.3 L261.2 97.8 L261.3 97.3 L259.2 95.8 L256.4 95.6 L253.8 95.0 L251.1 94.9 L248.3 95.4 L245.6 96.3 L243.1 97.8 L240.9 99.5 L239.1 101.6 L237.5 103.9 L236.2 106.4 L235.2 108.9 L234.5 111.5 L234.0 114.1Z" fill="#55A63B"/><path d="M234.4 114.0 L233.5 111.8 L232.3 109.7 L230.9 107.7 L229.2 105.8 L227.2 104.2 L224.9 102.9 L222.4 102.0 L219.8 101.6 L217.2 101.7 L214.7 102.4 L212.4 103.6 L210.6 105.3 L208.5 106.7 L207.6 108.9 L208.0 109.2 L209.8 107.6 L211.2 105.9 L213.4 105.3 L215.5 105.1 L217.6 105.2 L219.6 105.5 L221.5 106.1 L223.4 106.9 L225.1 107.8 L226.9 108.9 L228.6 110.2 L230.4 111.5 L232.1 112.9 L234.1 114.4Z" fill="#3B8730"/><path d="M234.4 114.4 L236.4 112.9 L238.1 111.5 L239.9 110.2 L241.6 108.9 L243.4 107.8 L245.1 106.9 L247.0 106.1 L248.9 105.5 L250.9 105.2 L253.0 105.1 L255.1 105.3 L257.3 105.9 L258.7 107.6 L260.5 109.2 L260.9 108.9 L260.0 106.7 L257.9 105.3 L256.1 103.6 L253.8 102.4 L251.3 101.7 L248.7 101.6 L246.1 102.0 L243.6 102.9 L241.3 104.2 L239.3 105.8 L237.6 107.7 L236.2 109.7 L235.0 111.8 L234.1 114.0Z" fill="#3B8730"/><path d="M234.4 114.0 L233.5 112.4 L232.4 110.8 L231.1 109.4 L229.6 108.2 L227.8 107.2 L225.9 106.5 L223.9 106.2 L221.8 106.2 L219.8 106.8 L218.0 107.7 L216.5 109.0 L215.4 110.6 L213.9 111.9 L213.7 113.7 L214.1 113.9 L215.4 112.6 L216.1 111.1 L217.7 110.5 L219.3 110.2 L220.8 110.1 L222.3 110.1 L223.7 110.4 L225.1 110.7 L226.5 111.2 L227.9 111.7 L229.3 112.3 L230.8 113.0 L232.4 113.7 L234.1 114.4Z" fill="#55A63B"/><path d="M234.4 114.4 L236.1 113.7 L237.7 113.0 L239.2 112.3 L240.6 111.7 L242.0 111.2 L243.4 110.7 L244.8 110.4 L246.2 110.1 L247.7 110.1 L249.2 110.2 L250.8 110.5 L252.4 111.1 L253.1 112.6 L254.4 113.9 L254.8 113.7 L254.6 111.9 L253.1 110.6 L252.0 109.0 L250.5 107.7 L248.7 106.8 L246.7 106.2 L244.6 106.2 L242.6 106.5 L240.7 107.2 L238.9 108.2 L237.4 109.4 L236.1 110.8 L235.0 112.4 L234.1 114.0Z" fill="#7CC255"/><path d="M305.1 166 L303.2 80.9 L307.2 80.9 L310.4 166Z" fill="#C9B65A"/><path d="M306.0 166 L303.9 80.9" stroke="#E3D48A" stroke-width="1"/><rect x="305.0" y="160.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="304.7" y="151.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="304.5" y="143.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="304.2" y="134.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="304.0" y="126.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="303.7" y="117.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="303.5" y="109.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="303.2" y="100.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="303.0" y="92.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M307.3 140.3 L306.9 139.1 L306.4 138.0 L305.7 136.9 L304.8 136.0 L303.8 135.1 L302.6 134.4 L301.3 134.0 L300.0 133.8 L298.6 133.8 L297.3 134.2 L296.1 134.8 L295.2 135.7 L294.0 136.2 L293.5 137.4 L293.9 137.7 L295.0 137.2 L295.6 136.3 L296.8 136.3 L297.8 136.3 L298.8 136.5 L299.7 136.8 L300.6 137.1 L301.4 137.5 L302.2 137.9 L303.1 138.4 L304.0 138.9 L304.9 139.5 L305.9 140.1 L306.9 140.6Z" fill="#CDB860"/><path d="M305.5 80.9 L306.1 78.7 L306.6 76.5 L307.0 74.4 L307.3 72.2 L307.5 70.1 L307.7 68.0 L307.8 65.8 L307.9 63.7 L308.0 61.5 L308.0 59.4 L307.9 57.2 L307.9 54.9 L308.8 52.9 L308.8 50.7 L308.3 50.5 L307.2 52.5 L307.1 54.7 L306.0 56.8 L305.2 58.9 L304.5 61.0 L304.0 63.2 L303.7 65.4 L303.4 67.6 L303.4 69.8 L303.4 72.1 L303.6 74.3 L303.9 76.5 L304.4 78.7 L305.0 80.9Z" fill="#3B8730"/><path d="M305.5 80.9 L305.7 78.2 L305.6 75.5 L305.4 72.9 L304.9 70.2 L304.2 67.6 L303.2 65.1 L301.9 62.7 L300.3 60.4 L298.5 58.3 L296.4 56.5 L294.1 55.1 L291.7 54.0 L289.6 52.3 L287.0 51.9 L286.8 52.4 L288.9 53.9 L291.3 54.7 L293.0 56.6 L294.6 58.6 L295.9 60.7 L297.2 62.7 L298.3 64.9 L299.3 67.0 L300.3 69.2 L301.2 71.5 L302.1 73.8 L303.0 76.1 L303.9 78.5 L305.0 80.9Z" fill="#55A63B"/><path d="M305.5 80.9 L306.6 78.5 L307.5 76.1 L308.4 73.8 L309.3 71.5 L310.2 69.2 L311.2 67.0 L312.2 64.9 L313.3 62.7 L314.6 60.7 L315.9 58.6 L317.5 56.6 L319.2 54.7 L321.6 53.9 L323.7 52.4 L323.5 51.9 L320.9 52.3 L318.8 54.0 L316.4 55.1 L314.1 56.5 L312.0 58.3 L310.2 60.4 L308.6 62.7 L307.3 65.1 L306.3 67.6 L305.6 70.2 L305.1 72.9 L304.9 75.5 L304.8 78.2 L305.0 80.9Z" fill="#7CC255"/><path d="M305.5 80.8 L305.0 78.2 L304.3 75.6 L303.3 73.1 L302.0 70.6 L300.4 68.3 L298.6 66.2 L296.4 64.5 L293.9 63.0 L291.2 62.1 L288.4 61.6 L285.7 61.7 L283.1 62.3 L280.3 62.5 L278.2 64.0 L278.3 64.5 L280.9 64.0 L283.2 63.1 L285.7 63.6 L288.1 64.4 L290.2 65.4 L292.2 66.6 L294.1 68.0 L295.8 69.5 L297.4 71.2 L299.0 73.0 L300.5 74.9 L301.9 76.9 L303.4 78.9 L305.0 81.0Z" fill="#7CC255"/><path d="M305.5 81.0 L307.1 78.9 L308.6 76.9 L310.0 74.9 L311.5 73.0 L313.1 71.2 L314.7 69.5 L316.4 68.0 L318.3 66.6 L320.3 65.4 L322.4 64.4 L324.8 63.6 L327.3 63.1 L329.6 64.0 L332.2 64.5 L332.3 64.0 L330.2 62.5 L327.4 62.3 L324.8 61.7 L322.1 61.6 L319.3 62.1 L316.6 63.0 L314.1 64.5 L311.9 66.2 L310.1 68.3 L308.5 70.6 L307.2 73.1 L306.2 75.6 L305.5 78.2 L305.0 80.8Z" fill="#55A63B"/><path d="M305.4 80.7 L304.5 78.5 L303.3 76.4 L301.9 74.4 L300.2 72.5 L298.2 70.9 L295.9 69.6 L293.4 68.7 L290.8 68.3 L288.2 68.4 L285.7 69.1 L283.4 70.3 L281.6 72.0 L279.5 73.4 L278.6 75.6 L279.0 75.9 L280.8 74.3 L282.2 72.6 L284.4 72.0 L286.5 71.8 L288.6 71.9 L290.6 72.2 L292.5 72.8 L294.4 73.6 L296.1 74.5 L297.9 75.6 L299.6 76.9 L301.4 78.2 L303.1 79.6 L305.1 81.1Z" fill="#3B8730"/><path d="M305.4 81.1 L307.4 79.6 L309.1 78.2 L310.9 76.9 L312.6 75.6 L314.4 74.5 L316.1 73.6 L318.0 72.8 L319.9 72.2 L321.9 71.9 L324.0 71.8 L326.1 72.0 L328.3 72.6 L329.7 74.3 L331.5 75.9 L331.9 75.6 L331.0 73.4 L328.9 72.0 L327.1 70.3 L324.8 69.1 L322.3 68.4 L319.7 68.3 L317.1 68.7 L314.6 69.6 L312.3 70.9 L310.3 72.5 L308.6 74.4 L307.2 76.4 L306.0 78.5 L305.1 80.7Z" fill="#3B8730"/><path d="M305.4 80.7 L304.5 79.1 L303.4 77.5 L302.1 76.1 L300.6 74.9 L298.8 73.9 L296.9 73.2 L294.9 72.9 L292.8 72.9 L290.8 73.5 L289.0 74.4 L287.5 75.7 L286.4 77.3 L284.9 78.6 L284.7 80.4 L285.1 80.6 L286.4 79.3 L287.1 77.8 L288.7 77.2 L290.3 76.9 L291.8 76.8 L293.3 76.8 L294.7 77.1 L296.1 77.4 L297.5 77.9 L298.9 78.4 L300.3 79.0 L301.8 79.7 L303.4 80.4 L305.1 81.1Z" fill="#55A63B"/><path d="M305.4 81.1 L307.1 80.4 L308.7 79.7 L310.2 79.0 L311.6 78.4 L313.0 77.9 L314.4 77.4 L315.8 77.1 L317.2 76.8 L318.7 76.8 L320.2 76.9 L321.8 77.2 L323.4 77.8 L324.1 79.3 L325.4 80.6 L325.8 80.4 L325.6 78.6 L324.1 77.3 L323.0 75.7 L321.5 74.4 L319.7 73.5 L317.7 72.9 L315.6 72.9 L313.6 73.2 L311.7 73.9 L309.9 74.9 L308.4 76.1 L307.1 77.5 L306.0 79.1 L305.1 80.7Z" fill="#7CC255"/><path d="M323.1 166 L326.2 82.8 L330.2 82.8 L328.4 166Z" fill="#C9B65A"/><path d="M324.0 166 L326.9 82.8" stroke="#E3D48A" stroke-width="1"/><rect x="323.3" y="160.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="323.6" y="151.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="323.8" y="143.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="324.1" y="134.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="324.4" y="126.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="324.6" y="117.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="324.9" y="109.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="325.1" y="100.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="325.4" y="92.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M326.6 141.2 L327.6 140.6 L328.6 140.0 L329.5 139.5 L330.4 139.0 L331.3 138.5 L332.1 138.1 L332.9 137.7 L333.8 137.3 L334.7 137.1 L335.7 136.9 L336.7 136.8 L337.9 136.9 L338.5 137.7 L339.6 138.3 L340.0 137.9 L339.5 136.8 L338.3 136.3 L337.4 135.4 L336.2 134.8 L334.9 134.4 L333.5 134.3 L332.2 134.5 L330.9 135.0 L329.7 135.7 L328.7 136.5 L327.8 137.5 L327.1 138.6 L326.6 139.7 L326.2 140.9Z" fill="#CDB860"/><path d="M328.5 82.8 L329.1 80.6 L329.6 78.4 L330.0 76.2 L330.3 74.1 L330.5 72.0 L330.7 69.8 L330.8 67.7 L330.9 65.5 L331.0 63.4 L331.0 61.2 L330.9 59.0 L330.9 56.8 L331.8 54.8 L331.8 52.5 L331.3 52.4 L330.2 54.3 L330.1 56.6 L329.0 58.6 L328.2 60.7 L327.5 62.9 L327.0 65.0 L326.7 67.2 L326.4 69.5 L326.4 71.7 L326.4 73.9 L326.6 76.1 L326.9 78.4 L327.4 80.6 L328.0 82.8Z" fill="#3B8730"/><path d="M328.5 82.7 L328.7 80.0 L328.6 77.4 L328.4 74.7 L327.9 72.1 L327.2 69.5 L326.2 66.9 L324.9 64.5 L323.3 62.2 L321.5 60.2 L319.4 58.4 L317.1 56.9 L314.7 55.8 L312.6 54.2 L310.0 53.7 L309.8 54.2 L311.9 55.7 L314.3 56.6 L316.0 58.5 L317.6 60.5 L318.9 62.5 L320.2 64.6 L321.3 66.7 L322.3 68.9 L323.3 71.1 L324.2 73.3 L325.1 75.6 L326.0 78.0 L326.9 80.4 L328.0 82.8Z" fill="#55A63B"/><path d="M328.5 82.8 L329.6 80.4 L330.5 78.0 L331.4 75.6 L332.3 73.3 L333.2 71.1 L334.2 68.9 L335.2 66.7 L336.3 64.6 L337.6 62.5 L338.9 60.5 L340.5 58.5 L342.2 56.6 L344.6 55.7 L346.7 54.2 L346.5 53.7 L343.9 54.2 L341.8 55.8 L339.4 56.9 L337.1 58.4 L335.0 60.2 L333.2 62.2 L331.6 64.5 L330.3 66.9 L329.3 69.5 L328.6 72.1 L328.1 74.7 L327.9 77.4 L327.8 80.0 L328.0 82.7Z" fill="#7CC255"/><path d="M328.5 82.6 L328.0 80.0 L327.3 77.4 L326.3 74.9 L325.0 72.5 L323.4 70.2 L321.6 68.1 L319.4 66.3 L316.9 64.9 L314.2 63.9 L311.4 63.5 L308.7 63.5 L306.1 64.2 L303.3 64.4 L301.2 65.9 L301.3 66.4 L303.9 65.9 L306.2 65.0 L308.7 65.5 L311.1 66.2 L313.2 67.2 L315.2 68.5 L317.1 69.8 L318.8 71.4 L320.4 73.0 L322.0 74.8 L323.5 76.7 L324.9 78.7 L326.4 80.8 L328.0 82.9Z" fill="#7CC255"/><path d="M328.5 82.9 L330.1 80.8 L331.6 78.7 L333.0 76.7 L334.5 74.8 L336.1 73.0 L337.7 71.4 L339.4 69.8 L341.3 68.5 L343.3 67.2 L345.4 66.2 L347.8 65.5 L350.3 65.0 L352.6 65.9 L355.2 66.4 L355.3 65.9 L353.2 64.4 L350.4 64.2 L347.8 63.5 L345.1 63.5 L342.3 63.9 L339.6 64.9 L337.1 66.3 L334.9 68.1 L333.1 70.2 L331.5 72.5 L330.2 74.9 L329.2 77.4 L328.5 80.0 L328.0 82.6Z" fill="#55A63B"/><path d="M328.4 82.6 L327.5 80.4 L326.3 78.2 L324.9 76.2 L323.2 74.4 L321.2 72.7 L318.9 71.4 L316.4 70.6 L313.8 70.2 L311.2 70.3 L308.7 71.0 L306.4 72.2 L304.6 73.8 L302.5 75.2 L301.6 77.4 L302.0 77.7 L303.8 76.2 L305.2 74.5 L307.4 73.8 L309.5 73.6 L311.6 73.7 L313.6 74.1 L315.5 74.7 L317.4 75.5 L319.1 76.4 L320.9 77.5 L322.6 78.7 L324.4 80.1 L326.1 81.5 L328.1 82.9Z" fill="#3B8730"/><path d="M328.4 82.9 L330.4 81.5 L332.1 80.1 L333.9 78.7 L335.6 77.5 L337.4 76.4 L339.1 75.5 L341.0 74.7 L342.9 74.1 L344.9 73.7 L347.0 73.6 L349.1 73.8 L351.3 74.5 L352.7 76.2 L354.5 77.7 L354.9 77.4 L354.0 75.2 L351.9 73.8 L350.1 72.2 L347.8 71.0 L345.3 70.3 L342.7 70.2 L340.1 70.6 L337.6 71.4 L335.3 72.7 L333.3 74.4 L331.6 76.2 L330.2 78.2 L329.0 80.4 L328.1 82.6Z" fill="#3B8730"/><path d="M328.4 82.6 L327.5 80.9 L326.4 79.4 L325.1 78.0 L323.6 76.7 L321.8 75.7 L319.9 75.0 L317.9 74.7 L315.8 74.8 L313.8 75.3 L312.0 76.2 L310.5 77.6 L309.4 79.2 L307.9 80.4 L307.7 82.3 L308.1 82.5 L309.4 81.1 L310.1 79.7 L311.7 79.0 L313.3 78.7 L314.8 78.6 L316.3 78.7 L317.7 78.9 L319.1 79.3 L320.5 79.7 L321.9 80.2 L323.3 80.8 L324.8 81.5 L326.4 82.3 L328.1 82.9Z" fill="#55A63B"/><path d="M328.4 82.9 L330.1 82.3 L331.7 81.5 L333.2 80.8 L334.6 80.2 L336.0 79.7 L337.4 79.3 L338.8 78.9 L340.2 78.7 L341.7 78.6 L343.2 78.7 L344.8 79.0 L346.4 79.7 L347.1 81.1 L348.4 82.5 L348.8 82.3 L348.6 80.4 L347.1 79.2 L346.0 77.6 L344.5 76.2 L342.7 75.3 L340.7 74.8 L338.6 74.7 L336.6 75.0 L334.7 75.7 L332.9 76.7 L331.4 78.0 L330.1 79.4 L329.0 80.9 L328.1 82.6Z" fill="#7CC255"/><path d="M310.1 166 L309.8 71.7 L313.8 71.7 L315.4 166Z" fill="#C9B65A"/><path d="M311.0 166 L310.4 71.7" stroke="#E3D48A" stroke-width="1"/><rect x="310.1" y="160.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="310.0" y="151.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.9" y="143.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.8" y="134.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.7" y="126.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.6" y="117.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.5" y="109.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.5" y="100.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.4" y="92.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="309.3" y="83.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M312.0 71.7 L312.6 69.5 L313.1 67.3 L313.5 65.1 L313.8 63.0 L314.0 60.9 L314.2 58.7 L314.3 56.6 L314.4 54.4 L314.5 52.3 L314.5 50.1 L314.4 47.9 L314.4 45.7 L315.3 43.7 L315.3 41.4 L314.8 41.3 L313.7 43.2 L313.6 45.5 L312.5 47.5 L311.7 49.6 L311.0 51.8 L310.5 53.9 L310.2 56.1 L309.9 58.4 L309.9 60.6 L309.9 62.8 L310.1 65.0 L310.4 67.3 L310.9 69.5 L311.5 71.7Z" fill="#3B8730"/><path d="M312.0 71.6 L312.2 68.9 L312.1 66.3 L311.9 63.6 L311.4 61.0 L310.7 58.4 L309.7 55.8 L308.4 53.4 L306.8 51.1 L305.0 49.1 L302.9 47.3 L300.6 45.8 L298.2 44.7 L296.1 43.1 L293.5 42.6 L293.3 43.1 L295.4 44.6 L297.8 45.5 L299.5 47.4 L301.1 49.4 L302.4 51.4 L303.7 53.5 L304.8 55.6 L305.8 57.8 L306.8 60.0 L307.7 62.2 L308.6 64.5 L309.5 66.9 L310.4 69.3 L311.5 71.7Z" fill="#55A63B"/><path d="M312.0 71.7 L313.1 69.3 L314.0 66.9 L314.9 64.5 L315.8 62.2 L316.7 60.0 L317.7 57.8 L318.7 55.6 L319.8 53.5 L321.1 51.4 L322.4 49.4 L324.0 47.4 L325.7 45.5 L328.1 44.6 L330.2 43.1 L330.0 42.6 L327.4 43.1 L325.3 44.7 L322.9 45.8 L320.6 47.3 L318.5 49.1 L316.7 51.1 L315.1 53.4 L313.8 55.8 L312.8 58.4 L312.1 61.0 L311.6 63.6 L311.4 66.3 L311.3 68.9 L311.5 71.6Z" fill="#7CC255"/><path d="M312.0 71.5 L311.5 68.9 L310.8 66.3 L309.8 63.8 L308.5 61.4 L306.9 59.1 L305.1 57.0 L302.9 55.2 L300.4 53.8 L297.7 52.8 L294.9 52.4 L292.2 52.4 L289.6 53.1 L286.8 53.3 L284.7 54.8 L284.8 55.3 L287.4 54.8 L289.7 53.9 L292.2 54.4 L294.6 55.1 L296.7 56.1 L298.7 57.4 L300.6 58.7 L302.3 60.3 L303.9 61.9 L305.5 63.7 L307.0 65.6 L308.4 67.6 L309.9 69.7 L311.5 71.8Z" fill="#7CC255"/><path d="M312.0 71.8 L313.6 69.7 L315.1 67.6 L316.5 65.6 L318.0 63.7 L319.6 61.9 L321.2 60.3 L322.9 58.7 L324.8 57.4 L326.8 56.1 L328.9 55.1 L331.3 54.4 L333.8 53.9 L336.1 54.8 L338.7 55.3 L338.8 54.8 L336.7 53.3 L333.9 53.1 L331.3 52.4 L328.6 52.4 L325.8 52.8 L323.1 53.8 L320.6 55.2 L318.4 57.0 L316.6 59.1 L315.0 61.4 L313.7 63.8 L312.7 66.3 L312.0 68.9 L311.5 71.5Z" fill="#55A63B"/><path d="M311.9 71.5 L311.0 69.3 L309.8 67.1 L308.4 65.1 L306.7 63.3 L304.7 61.6 L302.4 60.3 L299.9 59.5 L297.3 59.1 L294.7 59.2 L292.2 59.9 L289.9 61.1 L288.1 62.7 L286.0 64.1 L285.1 66.3 L285.5 66.6 L287.3 65.1 L288.7 63.4 L290.9 62.7 L293.0 62.5 L295.1 62.6 L297.1 63.0 L299.0 63.6 L300.9 64.4 L302.6 65.3 L304.4 66.4 L306.1 67.6 L307.9 69.0 L309.6 70.4 L311.6 71.8Z" fill="#3B8730"/><path d="M311.9 71.8 L313.9 70.4 L315.6 69.0 L317.4 67.6 L319.1 66.4 L320.9 65.3 L322.6 64.4 L324.5 63.6 L326.4 63.0 L328.4 62.6 L330.5 62.5 L332.6 62.7 L334.8 63.4 L336.2 65.1 L338.0 66.6 L338.4 66.3 L337.5 64.1 L335.4 62.7 L333.6 61.1 L331.3 59.9 L328.8 59.2 L326.2 59.1 L323.6 59.5 L321.1 60.3 L318.8 61.6 L316.8 63.3 L315.1 65.1 L313.7 67.1 L312.5 69.3 L311.6 71.5Z" fill="#3B8730"/><path d="M311.9 71.5 L311.0 69.8 L309.9 68.3 L308.6 66.9 L307.1 65.6 L305.3 64.6 L303.4 63.9 L301.4 63.6 L299.3 63.7 L297.3 64.2 L295.5 65.1 L294.0 66.5 L292.9 68.1 L291.4 69.3 L291.2 71.2 L291.6 71.4 L292.9 70.0 L293.6 68.6 L295.2 67.9 L296.8 67.6 L298.3 67.5 L299.8 67.6 L301.2 67.8 L302.6 68.2 L304.0 68.6 L305.4 69.1 L306.8 69.7 L308.3 70.4 L309.9 71.2 L311.6 71.8Z" fill="#55A63B"/><path d="M311.9 71.8 L313.6 71.2 L315.2 70.4 L316.7 69.7 L318.1 69.1 L319.5 68.6 L320.9 68.2 L322.3 67.8 L323.7 67.6 L325.2 67.5 L326.7 67.6 L328.3 67.9 L329.9 68.6 L330.6 70.0 L331.9 71.4 L332.3 71.2 L332.1 69.3 L330.6 68.1 L329.5 66.5 L328.0 65.1 L326.2 64.2 L324.2 63.7 L322.1 63.6 L320.1 63.9 L318.2 64.6 L316.4 65.6 L314.9 66.9 L313.6 68.3 L312.5 69.8 L311.6 71.5Z" fill="#7CC255"/><path d="M318.1 166 L319.8 75.3 L323.8 75.3 L323.4 166Z" fill="#C9B65A"/><path d="M319.0 166 L320.4 75.3" stroke="#E3D48A" stroke-width="1"/><rect x="318.2" y="160.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="318.3" y="151.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="318.4" y="143.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="318.5" y="134.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="318.6" y="126.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="318.7" y="117.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="318.8" y="109.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="318.9" y="100.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="319.0" y="92.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="319.1" y="83.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M322.0 75.3 L322.6 73.2 L323.1 71.0 L323.5 68.8 L323.8 66.7 L324.0 64.6 L324.2 62.4 L324.3 60.3 L324.4 58.1 L324.5 56.0 L324.5 53.8 L324.4 51.6 L324.4 49.4 L325.3 47.4 L325.3 45.1 L324.8 45.0 L323.7 46.9 L323.6 49.2 L322.5 51.2 L321.7 53.3 L321.0 55.5 L320.5 57.6 L320.2 59.8 L319.9 62.1 L319.9 64.3 L319.9 66.5 L320.1 68.7 L320.4 71.0 L320.9 73.2 L321.5 75.3Z" fill="#3B8730"/><path d="M322.0 75.3 L322.2 72.6 L322.1 70.0 L321.9 67.3 L321.4 64.7 L320.7 62.1 L319.7 59.5 L318.4 57.1 L316.8 54.8 L315.0 52.8 L312.9 51.0 L310.6 49.5 L308.2 48.4 L306.1 46.8 L303.5 46.3 L303.3 46.8 L305.4 48.3 L307.8 49.2 L309.5 51.1 L311.1 53.1 L312.4 55.1 L313.7 57.2 L314.8 59.3 L315.8 61.5 L316.8 63.7 L317.7 65.9 L318.6 68.2 L319.5 70.6 L320.4 73.0 L321.5 75.4Z" fill="#55A63B"/><path d="M322.0 75.4 L323.1 73.0 L324.0 70.6 L324.9 68.2 L325.8 65.9 L326.7 63.7 L327.7 61.5 L328.7 59.3 L329.8 57.2 L331.1 55.1 L332.4 53.1 L334.0 51.1 L335.7 49.2 L338.1 48.3 L340.2 46.8 L340.0 46.3 L337.4 46.8 L335.3 48.4 L332.9 49.5 L330.6 51.0 L328.5 52.8 L326.7 54.8 L325.1 57.1 L323.8 59.5 L322.8 62.1 L322.1 64.7 L321.6 67.3 L321.4 70.0 L321.3 72.6 L321.5 75.3Z" fill="#7CC255"/><path d="M322.0 75.2 L321.5 72.6 L320.8 70.0 L319.8 67.5 L318.5 65.1 L316.9 62.8 L315.1 60.7 L312.9 58.9 L310.4 57.5 L307.7 56.5 L304.9 56.1 L302.2 56.1 L299.6 56.8 L296.8 57.0 L294.7 58.5 L294.8 59.0 L297.4 58.5 L299.7 57.6 L302.2 58.1 L304.6 58.8 L306.7 59.8 L308.7 61.1 L310.6 62.4 L312.3 64.0 L313.9 65.6 L315.5 67.4 L317.0 69.3 L318.4 71.3 L319.9 73.4 L321.5 75.5Z" fill="#7CC255"/><path d="M322.0 75.5 L323.6 73.4 L325.1 71.3 L326.5 69.3 L328.0 67.4 L329.6 65.6 L331.2 64.0 L332.9 62.4 L334.8 61.1 L336.8 59.8 L338.9 58.8 L341.3 58.1 L343.8 57.6 L346.1 58.5 L348.7 59.0 L348.8 58.5 L346.7 57.0 L343.9 56.8 L341.3 56.1 L338.6 56.1 L335.8 56.5 L333.1 57.5 L330.6 58.9 L328.4 60.7 L326.6 62.8 L325.0 65.1 L323.7 67.5 L322.7 70.0 L322.0 72.6 L321.5 75.2Z" fill="#55A63B"/><path d="M321.9 75.2 L321.0 73.0 L319.8 70.8 L318.4 68.8 L316.7 67.0 L314.7 65.3 L312.4 64.0 L309.9 63.2 L307.3 62.8 L304.7 62.9 L302.2 63.6 L299.9 64.8 L298.1 66.4 L296.0 67.8 L295.1 70.0 L295.5 70.3 L297.3 68.8 L298.7 67.1 L300.9 66.4 L303.0 66.2 L305.1 66.3 L307.1 66.7 L309.0 67.3 L310.9 68.1 L312.6 69.0 L314.4 70.1 L316.1 71.3 L317.9 72.7 L319.6 74.1 L321.6 75.5Z" fill="#3B8730"/><path d="M321.9 75.5 L323.9 74.1 L325.6 72.7 L327.4 71.3 L329.1 70.1 L330.9 69.0 L332.6 68.1 L334.5 67.3 L336.4 66.7 L338.4 66.3 L340.5 66.2 L342.6 66.4 L344.8 67.1 L346.2 68.8 L348.0 70.3 L348.4 70.0 L347.5 67.8 L345.4 66.4 L343.6 64.8 L341.3 63.6 L338.8 62.9 L336.2 62.8 L333.6 63.2 L331.1 64.0 L328.8 65.3 L326.8 67.0 L325.1 68.8 L323.7 70.8 L322.5 73.0 L321.6 75.2Z" fill="#3B8730"/><path d="M321.9 75.2 L321.0 73.5 L319.9 72.0 L318.6 70.6 L317.1 69.3 L315.3 68.3 L313.4 67.6 L311.4 67.3 L309.3 67.4 L307.3 67.9 L305.5 68.8 L304.0 70.2 L302.9 71.8 L301.4 73.0 L301.2 74.9 L301.6 75.1 L302.9 73.7 L303.6 72.3 L305.2 71.6 L306.8 71.3 L308.3 71.2 L309.8 71.3 L311.2 71.5 L312.6 71.9 L314.0 72.3 L315.4 72.8 L316.8 73.4 L318.3 74.1 L319.9 74.9 L321.6 75.5Z" fill="#55A63B"/><path d="M321.9 75.5 L323.6 74.9 L325.2 74.1 L326.7 73.4 L328.1 72.8 L329.5 72.3 L330.9 71.9 L332.3 71.5 L333.7 71.3 L335.2 71.2 L336.7 71.3 L338.3 71.6 L339.9 72.3 L340.6 73.7 L341.9 75.1 L342.3 74.9 L342.1 73.0 L340.6 71.8 L339.5 70.2 L338.0 68.8 L336.2 67.9 L334.2 67.4 L332.1 67.3 L330.1 67.6 L328.2 68.3 L326.4 69.3 L324.9 70.6 L323.6 72.0 L322.5 73.5 L321.6 75.2Z" fill="#7CC255"/><path d="M314.1 166 L314.8 68.0 L318.8 68.0 L319.4 166Z" fill="#C9B65A"/><path d="M315.0 166 L315.4 68.0" stroke="#E3D48A" stroke-width="1"/><rect x="314.1" y="160.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="151.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="143.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="134.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="126.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="117.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="109.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="100.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="92.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="83.5" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><rect x="314.1" y="75.0" width="5.2" height="1.5" rx=".7" fill="#8E7A2A"/><path d="M317.0 68.0 L317.6 65.8 L318.1 63.6 L318.5 61.4 L318.8 59.3 L319.0 57.2 L319.2 55.0 L319.3 52.9 L319.4 50.7 L319.5 48.6 L319.5 46.4 L319.4 44.2 L319.4 42.0 L320.3 40.0 L320.3 37.7 L319.8 37.6 L318.7 39.5 L318.6 41.8 L317.5 43.8 L316.7 45.9 L316.0 48.1 L315.5 50.2 L315.2 52.4 L314.9 54.7 L314.9 56.9 L314.9 59.1 L315.1 61.3 L315.4 63.6 L315.9 65.8 L316.5 68.0Z" fill="#3B8730"/><path d="M317.0 67.9 L317.2 65.2 L317.1 62.6 L316.9 59.9 L316.4 57.3 L315.7 54.7 L314.7 52.1 L313.4 49.7 L311.8 47.4 L310.0 45.4 L307.9 43.6 L305.6 42.1 L303.2 41.0 L301.1 39.4 L298.5 38.9 L298.3 39.4 L300.4 40.9 L302.8 41.8 L304.5 43.7 L306.1 45.7 L307.4 47.7 L308.7 49.8 L309.8 51.9 L310.8 54.1 L311.8 56.3 L312.7 58.5 L313.6 60.8 L314.5 63.2 L315.4 65.6 L316.5 68.0Z" fill="#55A63B"/><path d="M317.0 68.0 L318.1 65.6 L319.0 63.2 L319.9 60.8 L320.8 58.5 L321.7 56.3 L322.7 54.1 L323.7 51.9 L324.8 49.8 L326.1 47.7 L327.4 45.7 L329.0 43.7 L330.7 41.8 L333.1 40.9 L335.2 39.4 L335.0 38.9 L332.4 39.4 L330.3 41.0 L327.9 42.1 L325.6 43.6 L323.5 45.4 L321.7 47.4 L320.1 49.7 L318.8 52.1 L317.8 54.7 L317.1 57.3 L316.6 59.9 L316.4 62.6 L316.3 65.2 L316.5 67.9Z" fill="#7CC255"/><path d="M317.0 67.8 L316.5 65.2 L315.8 62.6 L314.8 60.1 L313.5 57.7 L311.9 55.4 L310.1 53.3 L307.9 51.5 L305.4 50.1 L302.7 49.1 L299.9 48.7 L297.2 48.7 L294.6 49.4 L291.8 49.6 L289.7 51.1 L289.8 51.6 L292.4 51.1 L294.7 50.2 L297.2 50.7 L299.6 51.4 L301.7 52.4 L303.7 53.7 L305.6 55.0 L307.3 56.6 L308.9 58.2 L310.5 60.0 L312.0 61.9 L313.4 63.9 L314.9 66.0 L316.5 68.1Z" fill="#7CC255"/><path d="M317.0 68.1 L318.6 66.0 L320.1 63.9 L321.5 61.9 L323.0 60.0 L324.6 58.2 L326.2 56.6 L327.9 55.0 L329.8 53.7 L331.8 52.4 L333.9 51.4 L336.3 50.7 L338.8 50.2 L341.1 51.1 L343.7 51.6 L343.8 51.1 L341.7 49.6 L338.9 49.4 L336.3 48.7 L333.6 48.7 L330.8 49.1 L328.1 50.1 L325.6 51.5 L323.4 53.3 L321.6 55.4 L320.0 57.7 L318.7 60.1 L317.7 62.6 L317.0 65.2 L316.5 67.8Z" fill="#55A63B"/><path d="M316.9 67.8 L316.0 65.6 L314.8 63.4 L313.4 61.4 L311.7 59.6 L309.7 57.9 L307.4 56.6 L304.9 55.8 L302.3 55.4 L299.7 55.5 L297.2 56.2 L294.9 57.4 L293.1 59.0 L291.0 60.4 L290.1 62.6 L290.5 62.9 L292.3 61.4 L293.7 59.7 L295.9 59.0 L298.0 58.8 L300.1 58.9 L302.1 59.3 L304.0 59.9 L305.9 60.7 L307.6 61.6 L309.4 62.7 L311.1 63.9 L312.9 65.3 L314.6 66.7 L316.6 68.1Z" fill="#3B8730"/><path d="M316.9 68.1 L318.9 66.7 L320.6 65.3 L322.4 63.9 L324.1 62.7 L325.9 61.6 L327.6 60.7 L329.5 59.9 L331.4 59.3 L333.4 58.9 L335.5 58.8 L337.6 59.0 L339.8 59.7 L341.2 61.4 L343.0 62.9 L343.4 62.6 L342.5 60.4 L340.4 59.0 L338.6 57.4 L336.3 56.2 L333.8 55.5 L331.2 55.4 L328.6 55.8 L326.1 56.6 L323.8 57.9 L321.8 59.6 L320.1 61.4 L318.7 63.4 L317.5 65.6 L316.6 67.8Z" fill="#3B8730"/><path d="M316.9 67.8 L316.0 66.1 L314.9 64.6 L313.6 63.2 L312.1 61.9 L310.3 60.9 L308.4 60.2 L306.4 59.9 L304.3 60.0 L302.3 60.5 L300.5 61.4 L299.0 62.8 L297.9 64.4 L296.4 65.6 L296.2 67.5 L296.6 67.7 L297.9 66.3 L298.6 64.9 L300.2 64.2 L301.8 63.9 L303.3 63.8 L304.8 63.9 L306.2 64.1 L307.6 64.5 L309.0 64.9 L310.4 65.4 L311.8 66.0 L313.3 66.7 L314.9 67.5 L316.6 68.1Z" fill="#55A63B"/><path d="M316.9 68.1 L318.6 67.5 L320.2 66.7 L321.7 66.0 L323.1 65.4 L324.5 64.9 L325.9 64.5 L327.3 64.1 L328.7 63.9 L330.2 63.8 L331.7 63.9 L333.3 64.2 L334.9 64.9 L335.6 66.3 L336.9 67.7 L337.3 67.5 L337.1 65.6 L335.6 64.4 L334.5 62.8 L333.0 61.4 L331.2 60.5 L329.2 60.0 L327.1 59.9 L325.1 60.2 L323.2 60.9 L321.4 61.9 L319.9 63.2 L318.6 64.6 L317.5 66.1 L316.6 67.8Z" fill="#7CC255"/></svg>';
    const FL_STAGE = [[1, 'เริ่มพ้นดิน', 'g', 'รถเข้าได้'], [2, '0.5–1 ม.', 'g', 'ช่วงงานรถ'], [3, '1–3 ม.', 'o', 'ต้นช่วง'], [4, '2.5–4 ม.', 'r', 'รถเข้าไม่ได้']]; // [ระยะใน FL_PH, สูง, สี, รถ]
    function flStageHtml(gd) {
      return `<div class="fl-stage">${FL_STAGE_SVG}<div class="fl-stg">${FL_STAGE.map(x => `<button type="button" onclick="${gd ? 'gdGo' : 'flStageGo'}(${x[0]})"><b>${FL_PH[x[0]][1].replace('ระยะ', '')}</b><span>${x[0] === 4 ? '8–14 เดือน' : FL_PH[x[0]][2]}</span><em>สูง ${x[1]}</em><i class="${x[2]}">${x[3]}</i></button>`).join('')}</div>
        <div class="fl-stn">ความสูงถึงปลายใบโดยประมาณ ขึ้นกับพันธุ์ น้ำ ปุ๋ย · แตะช่อง = ดูงานของระยะนั้น</div></div>`;
    }
    // งานทั้งฤดูแบบแถบ (14 พ.ย. 69 ผู้ใช้ชอบรูปตัวอย่าง: ป้ายชนิดงานสี | แถบเวลา | ชื่องาน | ช่วงวัน) ดึงจากผังจริง ขั้นละแถว ไม่รวมงาน
    const FL_CAT = { r: ['งานรถ', '#C98A1E'], w: ['น้ำ', '#2F7FD8'], s: ['ฉีดยา', '#D0453F'], p: ['คนงาน', '#3E9A45'], c: ['ตัดอ้อย', '#8B6544'] };
    function flCatOf(s) {
      const g = s.g || [];
      if (g.includes('ขึ้นน้ำ') || /น้ำ/.test(s.n)) return 'w';
      if (g.includes('ฉีดยา')) return 's';
      if (g.length === 1 && g[0] === 'ตัดอ้อย') return 'c';
      if (g.includes('รถไถเตรียมดิน/บำรุง') || g.includes('ตัดอ้อย') || /รถ/.test(s.tool || '')) return 'r';
      return 'p';
    }
    const flJx = d => Math.log(1 + Math.max(0, Math.min(420, d)) / 10) / Math.log(43) * 100; // แกนเวลาแบบล็อก: ช่วงแรกที่งานเยอะกว้างกว่า
    function flJobsHtml(steps) {
      const rows = [], prep = steps.filter(s => s.sq === 1 || (s.t < 0 && s.k !== 'note'));
      if (prep.length) rows.push({ i: steps.indexOf(prep[0]), c: 'r', n: flKey === 'อ้อยใหม่' ? 'เตรียมดิน (ก่อนปลูก)' : prep[0].n, a: -1, b: -1, txt: 'ก่อนปลูก' });
      steps.forEach((s, i) => {
        if (prep.includes(s) || (s.w && s.w.a && rows.some(r => r.wa === s.w.a))) return;
        if (s.k === 'ask' && steps.some(x => x.w && x.w.a === s.id)) return; // คำถามที่มีทางแยก: โชว์แถวของทางแยกแทน
        let a = s.f, b = s.t;
        if (s.af) { const q = steps.find(x => x.id === s.af), ad = Array.isArray(s.ad) ? s.ad : [0, 7]; if (q) { a = q.f + (+ad[0] || 0); b = q.f + (+ad[1] || 0); } }
        const n = s.w && s.w.a ? (steps.find(x => x.id === s.w.a) || s).n : s.k === 'ask' && !(s.g || []).includes('ตัดอ้อย') ? s.n + ' (ถ้าทำ)' : s.n;
        const txt = a >= 120 ? `${flMon(a)}–${flMon(b)} เดือน` : a === b ? `วันที่ ${a}` : `${a}–${b} วัน`;
        rows.push({ i, c: flCatOf(s), n, a, b, txt, wa: s.w && s.w.a });
      });
      return `<div class="fl-jobs"><div class="fl-jh">งานทั้งฤดู · ${flKey}</div><div class="fl-jhr"><span>หมวด</span><span>ช่วงเวลา</span><span>งาน</span><span>วันหลัง${flBase()}</span></div>${rows.map(r => {
        const C = FL_CAT[r.c], x1 = r.a < 0 ? 0 : flJx(r.a), x2 = r.a < 0 ? 4 : flJx(r.b), w = Math.max(8, x2 - x1);
        return `<button type="button" class="fl-jr" onclick="flJobGo(${r.i})"><span class="fl-jc" style="color:${C[1]}">${C[0]}</span>
          <span class="fl-jt"><i style="left:${Math.min(x1, 100 - w).toFixed(1)}%;width:${w.toFixed(1)}%;background:${C[1]}"></i></span>
          <span class="fl-jn">${esc(r.n)}</span><span class="fl-jd">${r.txt}</span></button>`;
      }).join('')}
        <div class="fl-jl">${Object.values(FL_CAT).map(c => `<span><i style="background:${c[1]}"></i>${c[0]}</span>`).join('')}</div>
        <div class="fl-stn">แถบ = ช่วงวันหลัง${flBase()}ที่ควรทำงานนั้น (ซ้าย = หลัง${flBase()}ใหม่ ๆ ขวา = ใกล้ตัด · ช่วงแรกขยายให้กว้าง) · แตะแถว = ไปที่ขั้นนั้น</div></div>`;
    }
    // ระยะ (กลุ่มที่แสดงในผัง) ของขั้นที่ i — ต้องคิดแบบเดียวกับ flRender: ระยะเดินหน้าอย่างเดียว ขั้นที่วันน้อยกว่าขั้นก่อนอยู่กลุ่มเดิม
    function flSegPh(steps, i) {
      let ph = -1, seen = false;
      for (let k = 0; k <= i; k++) { const s = steps[k]; if (s.k === 'note' && !s.f && !s.t) continue; const p2 = flPhase(s.f); if (p2 > ph || !seen) { ph = Math.max(ph, p2); seen = true; } }
      return Math.max(0, ph);
    }
    // เลื่อนในกล่องผังเอง (14 พ.ย. 69: scrollIntoView บน iPhone เลื่อนไม่ตรง) · รอวาดเสร็จ 2 เฟรม
    function flScrollTo(el) {
      const mb = el && el.closest('.modal-body'); if (!mb) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const y = el.getBoundingClientRect().top - mb.getBoundingClientRect().top + mb.scrollTop - 12;
        mb.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }));
    }
    function flJobGo(i) {
      const steps = flGet(flKey), s = steps[i]; if (!s) return;
      flPhTog[flKey + flSegPh(steps, i)] = true; flOpen = i; flEdit = -1; flRender();
      flScrollTo(document.querySelector('#flow-body .fl-step.open'));
    }
    function flStageGo(ph) {
      Object.keys(flPhTog).forEach(k => { if (k.startsWith(flKey)) flPhTog[k] = false; });
      flPhTog[flKey + ph] = true; flRender();
      flScrollTo(document.querySelector(`#flow-body [data-ph="${ph}"]`));
    }
    const flPhase = age => { let i = 0; FL_PH.forEach((p, j) => { if (age >= p[0]) i = j; }); return i; };
    // ===== แกนคิดสถานะขั้นตอน 📋 — โค้ดชุดเดียวกันทั้ง gas/Flow.gs และ index.html (แก้ต้องก๊อปไปทั้งสองที่) =====
    // ขั้น { id, n ชื่อ, k ชนิด, f–t วันนับจากวันปลูก/วันตัด (ติดลบ = ก่อนปลูก), g กลุ่มบันทึกที่นับ, m คำในบันทึก คั่น , , tool, note,
    //   w {a: id ขั้นถาม, v: คำตอบ} = ทำเฉพาะแปลงที่ตอบแบบนี้ }
    // k: once ทำครั้งเดียว · repeat ทำซ้ำได้ {max, cond, gap} ครั้งที่ 2+ ขึ้นคิวเมื่อผู้ใช้กด "ต้องทำซ้ำ" เท่านั้น
    //    branch มีกิ่ง {b: {c ถ้า, n งาน, w ภายในกี่วัน, g, m, cm คำในบันทึกที่แปลว่าเข้าเงื่อนไข}} เตือนเมื่อตอบ/บันทึกว่าเข้าเงื่อนไข
    //    ask มีคำถาม {q, o: [{v, l, go: do|skip|next|ratoon|replant, m คำในบันทึกที่เดาคำตอบได้}]} · note ข้อควรจำ
    // ctx { acts: [{g, d, age}], age: อายุวันนี้, ans: {id: {v, age}}, p0: วันเริ่มเตรียมดิน, pre: ยังไม่ปลูก } (age = วันนับจากวันเริ่มรอบ)
    // sq 1 = ขั้นเตรียมดินแบบต่อกัน (ไม่ผูกวัน) · sq 2 = ขั้นปลูก (ปลูกแล้ว = ผ่าน)
    // ช่วงที่ไร่ไม่ได้จดงานในแอป (ผู้ใช้ยืนยัน 23 พ.ย. 69) → ขั้นที่ช่วงวันตกในนี้แล้วไม่มีบันทึก = "ไม่ได้จด" ไม่ใช่ "ขาด"
    const FL_NOLOG = [['2026-06-01', '2026-10-31']], FL_NOLOG_TXT = 'ไม่ได้จด (มิ.ย.–ต.ค. 69)';
    function flowNorm_(a) {
      a.forEach(s => {
        s.k = s.k || 'once';
        if (s.k === 'repeat' && !s.max) s.k = 'note'; // ขั้นเดิม "ขึ้นน้ำวนรอบ" (ทำซ้ำทั้งฤดู) = ข้อควรจำ
        s.id = s.id || 'x:' + s.n;
        s.g = Array.isArray(s.g) ? s.g : []; s.m = s.m || ''; s.f = +s.f || 0; s.t = +s.t || 0;
        if (!Array.isArray(s.o)) s.o = [];
      });
      return a;
    }
    function flowHit_(acts, g, m, from, to, x) {
      const kw = String(m || '').split(',').map(x => x.trim()).filter(Boolean), gs = (g || []).includes('ขึ้นน้ำ') ? g.concat('ฝนตก') : (g || []);
      if (!gs.length && !kw.length) return [];
      const xw = String(x || '').split(',').map(w => w.trim()).filter(Boolean); // x = คำที่ถ้ามีในบันทึก ไม่นับเป็นขั้นนี้
      // E2 (15 พ.ย. 69): ฉีดหญ้ารอบไร่/ขอบแปลง ไม่ใช่รอบยาคุม → ขั้นที่นับ 'ฉีดยา' ไม่นับงานนี้ เว้นแต่คำของขั้นระบุเอง (ผังที่ผู้ใช้แก้อยู่ในชีต จึงตั้งกติกากลางที่นี่)
      if (gs.includes('ฉีดยา')) ['รอบไร่', 'ขอบแปลง'].forEach(w => { if (!kw.some(k => k.includes(w)) && !xw.includes(w)) xw.push(w); });
      return acts.filter(a => (!gs.length || gs.includes(a.g)) && (!kw.length || kw.some(w => a.d.includes(w))) && !xw.some(w => a.d.includes(w)) && a.age >= from && a.age <= to).sort((a, b) => a.age - b.age);
    }
    // คำตอบของขั้นถาม: ผู้ใช้ตอบในฤดูนี้ก่อน · ไม่มี = เดาจากบันทึก (คำของแต่ละตัวเลือก)
    function flowAns_(s, ctx) {
      const a = ctx.ans[s.id], cut = s.g.length === 1 && s.g[0] === 'ตัดอ้อย';
      if (a && a.v && a.age >= (cut ? 0 : s.f - 60)) return { v: a.v, by: 'user', age: a.age }; // คำตอบใช้เฉพาะฤดูนี้ (แต่ละปีอาจทำไม่เหมือนกัน)
      for (const o of s.o || []) { const h = o.m ? flowHit_(ctx.acts, [], o.m, s.f - 20, s.t + 45) : []; if (h.length) return { v: o.v, by: 'log', age: h[0].age }; }
      return null;
    }
    function flowBr_(s, ctx) {
      const b = s.b || {}, a = ctx.ans[s.id];
      let T = a && a.v === 'yes' && a.age >= s.f - 20 ? a.age : null;
      if (T === null && b.cm) { const h = flowHit_(ctx.acts, [], b.cm, s.f - 5, s.t + 60); if (h.length) T = h[0].age; }
      if (T === null) return null;
      const h = flowHit_(ctx.acts, b.g, b.m, T, T + 120);
      if (h.length) return { st: 'done', at: h[0].age, T };
      return ctx.age <= T + (+b.w || 7) ? { st: 'due', T } : { st: 'none', T };
    }
    // สถานะขั้นของแปลง: done ทำแล้ว (at) · due ถึงคิว · wait ยังไม่ถึง (d วัน) · none เลยช่วงไม่มีบันทึก · skip ไม่ต้องทำ
    //   hold รอคำตอบขั้นถามก่อนหน้า · ask รอตอบคำถาม · ans ตอบแล้ว (ไม่มีงานในขั้นนี้) · note (n = วันที่บันทึกฤดูนี้)
    // บันทึกหนึ่งนับให้ขั้นเดียว: ถ้าตรงหลายขั้น (เช่น ฝังปุ๋ย ตรงทั้งปุ๋ยครั้งที่ 1 และ 2) ให้ขั้นที่ช่วงวันใกล้บันทึกที่สุด เสมอกัน = ขั้นที่มาก่อน
    // ผู้ใช้ย้ายบันทึกได้: ans['h:'+id] not = บันทึกถึงวันนั้นไม่ใช่ขั้นนี้ · done = นับว่าทำขั้นนี้วันนั้น
    function flowHits_(steps, ctx) {
      if (ctx._h) return ctx._h;
      const H = ctx._h = {}, best = new Map();
      steps.forEach(s => {
        H[s.id] = [];
        if (s.k === 'note' || s.sq) return;
        if (s.w && s.w.a) { const q = steps.find(x => x.id === s.w.a), a = q ? flowAns_(q, ctx) : null; if (a && !String(s.w.v).split(',').includes(a.v)) return; }
        let h = flowHit_(ctx.acts, s.g, s.m, s.f - 20, s.t + 45, s.x);
        const ov = ctx.ans['h:' + s.id];
        if (ov && ov.v === 'not') h = h.filter(a => a.age > ov.age);
        h.forEach(a => { const d = a.age < s.f ? s.f - a.age : a.age > s.t ? a.age - s.t : 0, b = best.get(a); if (!b || d < b.d) best.set(a, { d, id: s.id }); });
        if (ov && ov.v === 'done') H[s.id].push({ age: ov.age, d: '' });
      });
      best.forEach((b, a) => H[b.id].push(a));
      Object.keys(H).forEach(k => H[k].sort((x, y) => x.age - y.age));
      return H;
    }
    // เตรียมดินแบบต่อกัน: บันทึกนับตามลำดับขั้น (บันทึกหนึ่งนับขั้นเดียว) · บันทึกขั้นเดียวกันห่างไม่เกิน 2 วัน = งานเดียวกัน (ไถหลายวัน)
    //   ขั้นแรกที่ยังไม่ทำต่อจากขั้นล่าสุดที่ทำ = ถึงคิว (เฉพาะตอนยังไม่ปลูก) · ข้ามไปทำขั้นหลังแล้ว = ขั้นก่อนหน้า none
    function flowSeq_(steps, ctx) {
      if (ctx._q) return ctx._q;
      const R = ctx._q = {}, Q = steps.filter(s => s.sq && s.k !== 'note'), live = ctx.pre || ctx.age < 0, end = ctx.pre ? ctx.age : 0;
      let from = ctx.p0 == null ? -150 : ctx.p0, last = -1;
  const used = new Set();
      Q.forEach((s, i) => {
        const ov = ctx.ans['h:' + s.id];
        const own = String(s.m || '').split(','), uq = Q.slice(i + 1).flatMap(t => String(t.m || '').split(',')).map(w => w.trim()).filter(w => w && !own.includes(w)); // คำเฉพาะของขั้นถัดไป (เช่น ไถแปร) ไม่นับเป็นขั้นนี้
    let h = flowHit_(ctx.acts, s.g, s.m, from, end, s.x).filter(a => !used.has(a) && !uq.some(w => a.d.includes(w))), at = null;
        if (ov && ov.v === 'not') h = h.filter(a => a.age > ov.age);
        if (ov && ov.v === 'done') at = ov.age;
        else if (h.length) { at = h[0].age; h.forEach(a => { if (a.age <= at + 2) { at = a.age; used.add(a); } }); }
        else if (+s.sq === 2 && !ctx.pre && ctx.age >= 0) at = 0;
        if (at === null) return;
        R[s.id] = { st: 'done', at }; from = at; last = i; // ขั้นถัดไปทำวันเดียวกันได้ (ล็อกเล็ก: ไถแปร + ชักร่อง วันเดียว) · บันทึกที่นับแล้วไม่นับซ้ำ
      });
      Q.forEach((s, i) => {
        if (R[s.id]) return;
        const pv = Q[i - 1], pr = pv && R[pv.id];
        R[s.id] = i < last || !live ? { st: 'none' } : i === last + 1 ? { st: 'due', af: pv ? pv.n : '', pa: pr ? pr.at : null } : { st: 'wait', af: pv.n };
      });
      return R;
    }
    function flowStat_(s, ctx, steps) {
      const age = ctx.age, k = s.k;
      if (ctx.pre && !s.sq) return k === 'note' ? { st: 'note', n: 0 } : { st: 'wait', pre: true }; // ยังไม่ปลูก: ขั้นหลังปลูกรอไว้ก่อน
      if (s.sq) return flowSeq_(steps, ctx)[s.id] || { st: 'none' };
      if (s.w && s.w.a) {
        const q = steps.find(x => x.id === s.w.a), a = q ? flowAns_(q, ctx) : null;
        if (!a) return { st: 'hold', q: q ? q.q || q.n : '' };
        if (!String(s.w.v).split(',').includes(a.v)) return { st: 'skip' };
      }
      if (k === 'note') { const h = s.g.length ? flowHit_(ctx.acts, s.g, s.m, 0, age) : []; return { st: 'note', n: new Set(h.map(x => x.age)).size }; }
      let hits = flowHits_(steps, ctx)[s.id] || [];
      // af = ทำต่อจากขั้นก่อน: ช่วงวัน = วันที่ขั้นนั้นเสร็จ (บันทึกแรก ต่อวันกันนับเป็นงานเดียว) + ad[0]–ad[1] · ขั้นก่อนยังไม่ทำ = รอ
      let F = s.f, T = s.t, after = null;
      if (s.af) {
        const q = steps.find(x => x.id === s.af), H = q ? flowHits_(steps, ctx)[q.id] || [] : [];
        let A = H.length ? H[0].age : null; H.forEach(h => { if (A !== null && h.age <= A + 2 && h.age > A) A = h.age; });
        const ad = Array.isArray(s.ad) ? s.ad : [0, 7];
        if (A !== null) { F = A + (+ad[0] || 0); T = A + (+ad[1] || 0); after = { af: q.n, pa: A }; }
        else if (q) after = { af: q.n, pend: true };
      }
      if (s.af) hits = hits.filter(h => after && !after.pend && h.age >= after.pa); // บันทึกก่อนขั้นก่อนหน้าเสร็จ ไม่นับ
      const gap = (a, b) => (ctx.gaps || []).some(g => a <= g[1] && b >= g[0]); // ช่วงวันของขั้นซ้อนช่วงที่ไม่ได้จด
      const none = (a, b) => gap(a, b) ? { st: 'nolog' } : { st: 'none' };
      const base = () => after && after.pend ? (age > s.t + 30 ? none(s.f, s.t) : { st: 'wait', af: after.af })
        : Object.assign(age < F ? { st: 'wait', d: F - age } : age <= T ? { st: 'due' } : none(F, T), after || {});
      if (k === 'ask') {
        const a = flowAns_(s, ctx), o = a && s.o.find(x => x.v === a.v), cut = s.g.length === 1 && s.g[0] === 'ตัดอ้อย';
        if (cut) {
          if (o && o.go !== 'do') return { st: o.go === 'skip' ? 'skip' : 'ans', a, o };
          const hasCut = hits.length > 0 || ctx.acts.some(x => x.g === 'ตัดอ้อย' && x.age >= 0 && age - x.age <= 60);
          if (hasCut) return { st: 'ask' };
          return base();
        }
        if (hits.length) return { st: 'done', at: hits[hits.length - 1].age, a, o };
        if (o && o.go !== 'do') return { st: o.go === 'skip' ? 'skip' : 'ans', a, o };
        if (!o) { const r = base(); return r.st === 'due' ? { st: 'ask' } : r; }
        return Object.assign(base(), { a, o });
      }
      if (k === 'repeat' && hits.length) {
        const T = [];
        hits.forEach(h => { if (!T.length || h.age - T[T.length - 1].last > 7) T.push({ first: h.age, last: h.age }); else T[T.length - 1].last = h.age; });
        const n = T.length, mx = +s.max || 2, last = T[n - 1].last, a = ctx.ans[s.id];
        if (n < mx && a && a.v === 'again' && a.age >= last - 1) return { st: 'due', n, again: true, at: last };
        return { st: 'done', at: last, n, more: n < mx && age <= last + (+s.gap || 14) ? last + (+s.gap || 14) : null };
      }
      let e1 = hits.length ? hits[0].age : 0; hits.forEach(h => { if (h.age <= e1 + 2) e1 = h.age; }); // งานครั้งเดียว: เสร็จ = วันสุดท้ายของชุดแรก (บันทึกรายวันต่อกัน) ไม่ใช่บันทึกหลังสุด
  const r = hits.length ? { st: 'done', at: e1, n: 1 } : base();
      if (k === 'branch') r.br = flowBr_(s, ctx);
      return r;
    }
    // งานถึงคิวของแปลง (ไม่เตือนงานตัดอ้อย แล้วแต่คิวโรงงาน) + คำถามที่รอตอบ
    function flowDueList_(steps, ctx) {
      const out = [];
      steps.forEach(s => {
        const r = flowStat_(s, ctx, steps), cut = s.g.length === 1 && s.g[0] === 'ตัดอ้อย';
        if (r.st === 'due' && !cut) out.push({ s, n: r.again ? `${s.n} ครั้งที่ ${r.n + 1}` : s.n, g: s.g });
        if (r.br && r.br.st === 'due') out.push({ s, n: (s.b && s.b.n) || s.n, g: (s.b && s.b.g) || [], br: true });
        if (r.st === 'ask') out.push({ s, n: s.q || s.n, g: [], ask: true });
      });
      return out;
    }
    const flDef = k => JSON.parse(JSON.stringify(((gData && gData.flowDef) || {})[k] || [])); // ร่างเริ่มต้นอยู่ที่ gas/Flow.gs FLOW_DEF_ ที่เดียว
    let flPhOpen = -1, flKey = 'อ้อยใหม่', flOpen = -1, flEdit = -1, flDraft = null; const flSteps = {};
    const flRow = key => (gData.flows || []).find(x => x.key === key);
    function flGet(key) {
      if (flSteps[key]) return flSteps[key];
      const r = flRow(key); let a = null;
      try { a = JSON.parse((r && r.data) || 'null'); } catch (e) {}
      if (!Array.isArray(a) || !a.length) a = flDef(key);
      flowNorm_(a);
      return a.length ? (flSteps[key] = a) : a; // ข้อมูลเก่าในเครื่องยังไม่มี flowDef → ไม่จำค่าว่าง
    }
    function flAnsRaw(pid) { const r = flRow('ans:' + pid); try { return JSON.parse((r && r.data) || '{}') || {}; } catch (e) { return {}; } }
    // ชนิด + วันเริ่มนับของแปลง: ตัดอ้อยเสร็จหลังวันปลูก = เริ่มรอบอ้อยตอจากวันตัด · ตอบขั้นตัดว่า "รื้อตอ" = รอปลูกใหม่
    // กติกาเดียวกับ gas/Flow.gs (flowInfo_/flowCtx_ ที่ใช้ใน LINE เช้า) แก้ต้องแก้คู่กัน
    let flC = { a: null, f: null, m: {} };
    function flCache() { if (flC.a !== gData.activities || flC.f !== gData.flows) flC = { a: gData.activities, f: gData.flows, m: {} }; return flC.m; }
    const flDd = (st, t) => Math.round((Date.parse(t) - Date.parse(st)) / 864e5);
    const flAt = (st, age) => new Date(Date.parse(st) + age * 864e5).toISOString().slice(0, 10);
    function flInfo(p) {
      const m = flCache(), k = 'i' + p.plot_id;
      if (k in m) return m[k];
      const t0 = todayISO(), pl = beToISO(p.plant_date);
      const cut = (gData.activities || []).filter(a => a.plot_id === p.plot_id && a.activity_group === 'ตัดอ้อย' && !String(a.remark || '').includes('กำลังทำ'))
        .map(a => beToISO(String(a.timestamp || '').split(' ')[0])).filter(t => t && t <= t0).sort().pop();
      let r = null;
      if (cut && (!pl || cut > pl)) {
        const a = flAnsRaw(p.plot_id).cut;
        if (a && a.v === 'new' && a.d && flDd(cut, a.d) >= -200) { // รื้อตอ: เตรียมดินต่อกันจากวันตัด · บันทึกทอย/ปลูกแล้ว = เริ่มนับอายุอ้อยใหม่
          const t = (gData.activities || []).filter(x => x.plot_id === p.plot_id && /ทอย|ปลูก/.test(x.activity_detail || '') && !/ซ่อม|ชักร่อง/.test(x.activity_detail || ''))
            .map(x => beToISO(String(x.timestamp || '').split(' ')[0])).filter(x => x && x > cut && x <= t0).sort()[0];
          r = t ? { type: 'อ้อยใหม่', start: t, p0: cut } : { type: 'อ้อยใหม่', start: cut, p0: cut, pre: true, replant: true };
        } else r = { type: 'อ้อยตอ', start: cut };
      } else if (pl) r = { type: p.cane_type, start: pl, p0: cut && cut < pl ? cut : null };
      return (m[k] = r);
    }
    function flCtx(p) {
      const m = flCache(), k = 'c' + p.plot_id;
      if (k in m) return m[k];
      const i = flInfo(p); if (!i || !i.start) return (m[k] = null);
      const acts = (gData.activities || []).filter(a => a.plot_id === p.plot_id).map(a => ({ g: a.activity_group, d: (a.activity_detail || '') + ' ' + (a.activity_group === FL_RT ? tracKind(a.activity_detail, i.type) : ''), t: beToISO(String(a.timestamp || '').split(' ')[0]) }))
        .filter(x => x.t).map(x => ({ g: x.g, d: x.d, age: flDd(i.start, x.t) }));
      const raw = flAnsRaw(p.plot_id), ans = {};
      Object.keys(raw).forEach(id => { if (raw[id] && raw[id].d) ans[id] = { v: raw[id].v, age: flDd(i.start, raw[id].d) }; });
      return (m[k] = { i, steps: flGet(i.type), ctx: { acts, age: flDd(i.start, todayISO()), ans, pre: !!i.pre, p0: i.p0 ? flDd(i.start, i.p0) : null, gaps: FL_NOLOG.map(g => [flDd(i.start, g[0]), flDd(i.start, g[1])]) } });
    }
    const flPlots = key => gData.plots.filter(p => { const c = flCtx(p); return c && c.i.type === key; });
    function flStat(s, p) {
      const c = flCtx(p); if (!c) return { st: 'none', txt: '' };
      const r = flowStat_(s, c.ctx, c.steps), d = a => thDate(flAt(c.i.start, a));
      const lbl = v => { const o = (s.o || []).find(x => x.v === v); return o ? o.l : v; };
      let t = { done: '✓ ' + (r.at != null ? d(r.at) : ''), due: 'ถึงคิว', wait: r.pre ? 'หลังปลูก' : r.af ? `รอ ${r.af}` : `อีก ${r.d} วัน`, none: 'ไม่มีบันทึก', nolog: FL_NOLOG_TXT, skip: 'ไม่ต้องทำ', hold: `รอตอบ "${r.q}"`, ask: '❓ รอตอบ', ans: '', note: r.n ? `บันทึก ${r.n} วัน` : '' }[r.st];
      if (r.a && (r.st === 'ans' || r.st === 'done' || r.st === 'due' || r.st === 'wait')) t = `${lbl(r.a.v)}${r.a.by === 'log' ? ' (จากบันทึก)' : ''}${r.st === 'ans' ? '' : ' · ' + t}`;
      if (r.st === 'skip' && r.o) t = `${r.o.l} · ไม่ต้องทำ`;
      if ((s.sq || s.af) && r.st === 'due' && r.af) t = `ถึงคิว · ${r.af} ✓ ${r.pa != null ? d(r.pa) : ''}`;
      if (s.k === 'repeat' && r.n) t = r.again ? `ครั้งที่ ${r.n + 1} ถึงคิว` : `ครั้งที่ ${r.n} ✓ ${d(r.at)}${r.more != null ? ` · ครั้งที่ ${r.n + 1} ถ้าจำเป็น ภายใน ${d(r.more)}` : ''}`;
      if (r.br) t += r.br.st === 'due' ? ` · ${s.b.n} ถึงคิว` : r.br.st === 'done' ? ` · ${s.b.n} ✓ ${d(r.br.at)}` : ` · ${s.b.c} (${d(r.br.T)})`;
      if (r.st === 'note') { // ข้อควรจำ: บอกว่าแปลงนี้อยู่ช่วงนั้นหรือยัง + ขึ้นน้ำล่าสุด
        const age = c.ctx.age, w = calcDays(p.last_water_date), x = [];
        if ((s.f || s.t) && !s.g.length) { x.push(age < s.f ? `อีก ${s.f - age} วันถึงช่วงนี้` : age <= s.t ? 'ตอนนี้อยู่ช่วงนี้' : 'เลยช่วงนี้แล้ว'); r.now = age >= s.f && age <= s.t; }
        if (s.g.length) x.push(`ฤดูนี้ ${r.n} วัน`);
        if (s.g.includes('ขึ้นน้ำ') && w !== null) x.push(`ล่าสุด ${w} วันก่อน`);
        t = x.join(' · ');
      }
      r.txt = t; return r;
    }
    // งานถึงคิวของแปลง (การ์ดหน้าแรก / ป้ายแปลง / แชต) → [{n, g, s}] ไม่รวมคำถาม · คำถามรอตอบ = flAsks
    function flDue(p) { const c = flCtx(p); return c ? flowDueList_(c.steps, c.ctx).filter(x => !x.ask) : []; }
    function flAsks(p) { const c = flCtx(p); return c ? flowDueList_(c.steps, c.ctx).filter(x => x.ask) : []; }
    const flCutOnly = s => s.g.length === 1 && s.g[0] === 'ตัดอ้อย';
    const flSprayDue = p => { try { return flDue(p).some(s => s.g.includes('ฉีดยา')); } catch (e) { return false; } };
    function flDueCount() { let n = 0, q = 0; gData.plots.forEach(p => { try { n += flDue(p).length; q += flAsks(p).length; } catch (e) {} }); return { n, q }; }
    // ระยะของแปลงตอนนี้ (การ์ดแปลง)
    function flPhaseOf(p) {
      const i = flInfo(p); if (!i) return null;
      if (i.pre) { const d = flDue(p)[0]; return { t: 'เตรียมดินปลูกใหม่' + (d ? ' · ถึงคิว ' + d.n : '') }; }
      const age = flDd(i.start, todayISO()); if (age < 0) return { t: 'เตรียมดิน · อีก ' + -age + ' วันปลูก' };
      return { t: `${FL_PH[flPhase(age)][1]} · อายุ ${age} วัน`, age };
    }
    // ตอบคำถาม / กดต้องทำซ้ำ / เข้าเงื่อนไขกิ่ง — จำในเครื่องทันที แล้วส่งเข้าชีต
    function flAnswer(pid, id, v, d) {
      const key = 'ans:' + pid, m = flAnsRaw(pid); d = d || todayISO();
      if (v) m[id] = { v, d }; else delete m[id];
      const rows = (gData.flows || []).filter(x => x.key !== key); rows.push({ key, data: JSON.stringify(m) }); gData.flows = rows;
      saveCache(gData); flRender(); render();
      call('saveFlowAns', [pid, id, v, d], d => { gData.flows = d.flows; saveCache(gData); });
    }
    // วิธีจัดการใบอ้อยตอรายแปลงที่ผู้ใช้บอก (12 พ.ย. 69) = ของฤดูนี้ (แต่ละปีไม่เหมือนกัน) → ตอบลงวันเริ่มรอบตอของแปลง ฤดูหน้าแอปถามใหม่
    // seed2 แก้ seed1 ที่ลงวันที่วันนี้ (ซึ่งจะไปค้างเป็นคำตอบฤดูหน้า)
    const FL_LEAF_SEED = [[/สำนักแจง/, 'rake'], [/หนองเฝ้า/, 'burn'], [/ข้างสระ/, 'burn'], [/ยายเวียน/, 'burn'], [/หนองกระทู้/, 'burn']];
    function flSeedLeaf() {
      if (lsGet('raioy_leafseed2') || !(gData.plots || []).length || !gData.flows) return;
      lsSet('raioy_leafseed2', '1');
      const todo = [];
      gData.plots.forEach(p => {
        const r = FL_LEAF_SEED.find(x => x[0].test(p.plot_name)), i = flInfo(p), a = flAnsRaw(p.plot_id).d1;
        if (!r || !i || i.type !== 'อ้อยตอ' || !i.start) return;
        if (!a || (a.v === r[1] && a.d >= '2026-11-12')) todo.push([p.plot_id, r[1], i.start]);
      });
      todo.forEach((t, k) => setTimeout(() => flAnswer(t[0], 'd1', t[1], t[2]), k * 700));
    }
    function openFlow(key) { if (key) flKey = key; flOpen = -1; flEdit = -1; showM('flowModal'); flRender(); }
    const flBase = () => flKey === 'อ้อยใหม่' ? 'ปลูก' : 'ตัด';
    // ช่วงวันแบบอ่านง่าย (12 พ.ย. 69 ผู้ใช้: "60–30 วันก่อนปลูก" อ่านยาก) → ก่อนปลูก 1–2 เดือน / อายุ 1.5–2.5 เดือน
    function flDur(d) {
      if (d >= 30 && d % 15 === 0) { const m = d / 30; return `${m % 1 ? m.toFixed(1) : m} เดือน`; }
      if (d >= 7 && d % 7 === 0) return `${d / 7} สัปดาห์`;
      return `${d} วัน`;
    }
    function flRng(a, b) { // a ≤ b (วัน) → "1–2 เดือน" ถ้าหน่วยเดียวกัน
      const A = flDur(a), B = flDur(b), ua = A.split(' ')[1], ub = B.split(' ')[1];
      return a === b ? A : ua === ub ? `${A.split(' ')[0]}–${B}` : `${A} – ${B}`;
    }
    const flMon = d => { const m = Math.round(d / 15) / 2; return m % 1 ? m.toFixed(1) : String(m); }; // ปัดครึ่งเดือน
    function flWin(s) {
      if (s.k === 'note') return '';
      if (+s.sq === 2) return 'ทำต่อจากขั้นก่อน · วันนี้ = วันปลูก';
      if (s.sq) { const Q = flGet(flKey).filter(x => x.sq), i = Q.indexOf(s); return i > 0 ? `ทำต่อจาก ${esc(Q[i - 1].n)}` : 'เริ่มเมื่อตอบรื้อตอ / ก่อนวันปลูก'; }
      if (s.af) { const q = flGet(flKey).find(x => x.id === s.af), ad = Array.isArray(s.ad) ? s.ad : [0, 7]; if (q) return `หลัง${esc(q.n)} ${ad[0] ? ad[0] + '–' : 'ภายใน '}${ad[1]} วัน`; }
      const b = flBase(), base = 'หลัง' + b;
      if (s.f === 0 && s.t === 0) return 'วัน' + b;
      if (s.t <= 0) return `ก่อน${b} ${flRng(-s.t || 1, -s.f)}`;
      if (s.f <= 0) return `ภายใน ${flDur(s.t)} ${base}`;
      if (s.t < 30) return `${base} ${flRng(s.f, s.t)}`;
      const lo = s.f < 25 ? `${s.f} วัน – ` : flMon(s.f) === flMon(s.t) ? '' : flMon(s.f) + '–';
      return `${base} ${lo}${flMon(s.t)} เดือน <small>(วันที่ ${s.f}–${s.t})</small>`;
    }
    const flKTag = s => s.sq ? '<span class="fl-tag fl-tag-seq">ต่อกัน</span>' : s.k === 'once' || s.k === 'note' ? '' : `<span class="fl-tag fl-tag-${s.k}">${FL_K.find(k => k[0] === s.k)[1]}</span>`;
    // ผังแบบย่อ (12 พ.ย. 69 ผู้ใช้: ผังยาวดูยาก หน้าแก้งง): ขั้นละบรรทัดเดียว แตะแล้วกาง · ระยะที่ไม่มีแปลงและไม่มีงานพับไว้ · หน้าแก้มีแค่ที่จำเป็น ที่เหลือใน "ตั้งค่าเพิ่ม"
    const flPhTog = {}; let flAdv = false, flMv = '';
    function flMoveHit(pid, from, to, d) { flMv = ''; flAnswer(pid, 'h:' + from, 'not', d); setTimeout(() => flAnswer(pid, 'h:' + to, 'done', d), 400); }
    const flWv = s => s.w && s.w.a ? String(s.w.v || '').split(',').filter(Boolean) : [];
    function flSum(s, plots) { // สรุปสถานะรวมของขั้น → ป้ายขวา
      const R = plots.map(p => ({ p, r: flStat(s, p) }));
      const live = R.filter(x => x.r.st !== 'skip' && x.r.st !== 'hold'), done = R.filter(x => x.r.st === 'done').length;
      const due = R.filter(x => x.r.st === 'due' || (x.r.br && x.r.br.st === 'due')).length, ask = R.filter(x => x.r.st === 'ask').length;
      const wait = R.filter(x => x.r.st === 'wait' && x.r.d != null).map(x => x.r.d);
      let pill = '';
      if (s.k === 'note') pill = '';
      else if (due) pill = `<span class="fl-pill o">ถึงคิว ${due}</span>`;
      else if (ask) pill = `<span class="fl-pill p">❓ ${ask}</span>`;
      else if (live.length && done === live.length) pill = `<span class="fl-pill g">✓ ครบ</span>`;
      else if (done) pill = `<span class="fl-pill g">✓ ${done}/${live.length}</span>`;
      else if (wait.length) pill = `<span class="fl-pill">อีก ${Math.min(...wait)} วัน</span>`;
      return { R, live, done, due, ask, pill };
    }

    // ===== 📖 คู่มือ (15 พ.ย. 69 ก้อน B): อ่านอย่างเดียว ให้คนอื่นดูเข้าใจ — ทำอะไร เมื่อไร ใคร/รถอะไร เงื่อนไข · ไม่มีปุ่มแก้ ไม่มีรายแปลง =====
    let flView = 'guide', gdOpen = {}, gdExp = null;
    const GD_WHO = { r: 'รถไถ', w: 'คนขึ้นน้ำ', s: 'คนฉีดยา', p: 'คนงาน', c: 'รถตัด (จ้าง)' };
    function gdDay(steps, s) { // วันที่ทำ (นับจากวันปลูก/วันตัด) แบบเดียวกับแถบงานทั้งฤดู
      if (+s.sq === 2) return 'วันที่ 0';
      if (s.sq) return 'ก่อนปลูก';
      if (s.k === 'note' && !s.f && !s.t) return '';
      let a = s.f, b = s.t;
      if (s.af) { const q = steps.find(x => x.id === s.af), ad = Array.isArray(s.ad) ? s.ad : [0, 7]; if (q) { a = q.f + (+ad[0] || 0); b = q.f + (+ad[1] || 0); } }
      return a >= 120 ? `${flMon(a)}–${flMon(b)} เดือน` : a === b ? `วันที่ ${a}` : `วันที่ ${a}–${b}`;
    }
    function gdReal(steps, s) { // ฤดูนี้ไร่ทำจริงวันที่เท่าไร (จากบันทึก) · น้อยกว่า 2 แปลงไม่บอก
      if (s.k === 'note' || +s.sq === 2) return null;
      const A = [];
      flPlots(flKey).forEach(p => { const c = flCtx(p); if (!c || c.ctx.pre) return; try { const r = flowStat_(s, c.ctx, c.steps); if (r.st === 'done' && r.at != null) A.push(r.at); } catch (e) {} });
      if (A.length < 2) return null;
      const lo = Math.min(...A), hi = Math.max(...A);
      return { n: A.length, t: hi < 0 ? `ก่อนปลูก ${-hi === -lo ? -hi : `${-hi}–${-lo}`} วัน` : lo === hi ? `วันที่ ${lo}` : `วันที่ ${lo}–${hi}` };
    }
    function gdRows(steps) { // [{ph, items:[{s, no, day, who, cat, iff, extra, note, real}]}] ใช้ทั้งหน้าจอและภาพ
      const segs = []; let ph = -1, no = 0;
      steps.forEach(s => {
        if (!(s.k === 'note' && !s.f && !s.t)) { const p2 = flPhase(s.f); if (p2 > ph || !segs.length) { ph = Math.max(ph, p2); segs.push({ ph, items: [] }); } }
        if (!segs.length) segs.push({ ph: 0, items: [] });
        const cat = flCatOf(s), w = [];
        let iff = '';
        if (s.w && s.w.a) { const q = steps.find(x => x.id === s.w.a); iff = String(s.w.v).split(',').map(v => ((q && q.o.find(o => o.v === v)) || {}).l || v).join(' / '); }
        if (s.k === 'repeat' && s.cond) w.push(`ทำซ้ำถ้า${s.cond}`);
        if (s.k === 'branch' && s.b) w.push(`ถ้า${s.b.c} → ${s.b.n} ภายใน ${s.b.w || 7} วัน`);
        if (s.k === 'ask' && s.o.length && !flCutOnly(s)) w.push(`เลือกตามแปลง: ${s.o.map(o => o.l).join(' / ')}`);
        if (s.sq && +s.sq !== 2) { const Q = steps.filter(x => x.sq), i = Q.indexOf(s); if (i > 0) w.push(`ต่อจาก${Q[i - 1].n}`); }
        if (s.af) { const q = steps.find(x => x.id === s.af), ad = Array.isArray(s.ad) ? s.ad : [0, 7]; if (q) w.push(`หลัง${q.n} ${ad[0] ? ad[0] + '–' : 'ภายใน '}${ad[1]} วัน`); }
        segs[segs.length - 1].items.push({ s, no: s.k === 'note' ? '!' : ++no, day: gdDay(steps, s), cat, who: s.k === 'note' || (s.k === 'ask' && !s.g.length) ? '' : eqS(s.tool || GD_WHO[cat]), iff, extra: w.join(' · '), note: eqS(s.note || ''), real: gdReal(steps, s) });
      });
      return segs;
    }
    const FCX_BODY = "<div id=\"fcx\">\n  <!-- Sticky Controls (designed to sit below existing green header + tabs) -->\n  <div class=\"top-dock\">\n    <button type=\"button\" class=\"plot-trigger\" id=\"plotTriggerBtn\" aria-label=\"เลือกแปลงอ้อยตอ\">\n      <span class=\"plot-trigger-main\">\n        <span class=\"plot-trigger-dot\" id=\"plotTriggerDot\"></span>\n        <span class=\"plot-trigger-label\" id=\"plotTriggerLabel\">ผังรวม (ยังไม่เลือกแปลง)</span>\n      </span>\n      <span class=\"plot-trigger-meta\" id=\"plotTriggerMeta\">17 ขั้น</span>\n      <span class=\"plot-trigger-chev\" aria-hidden=\"true\">\n        <svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" fill=\"none\">\n          <path d=\"M5.5 7.75L10 12.25L14.5 7.75\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n        </svg>\n      </span>\n    </button>\n    <div class=\"stage-nav\" id=\"stageNav\" role=\"navigation\" aria-label=\"ข้ามไประยะอ้อย\"></div>\n  </div>\n\n  <!-- Contextual Summary or Master Legend -->\n  <div id=\"contextArea\"></div>\n\n  <!-- Auto-Rendered Flowchart Canvas -->\n  <div class=\"flow-canvas\" id=\"flowCanvas\">\n    <svg class=\"flow-svg\" id=\"flowSvg\" aria-hidden=\"true\"></svg>\n    <div class=\"flow-content\" id=\"flowContent\"></div>\n  </div>\n<!-- Shared Bottom Sheet (Plot Picker & Step Details/Answer) -->\n<div class=\"sheet-backdrop\" id=\"sheetBackdrop\" role=\"dialog\" aria-modal=\"true\" aria-hidden=\"true\">\n  <div class=\"sheet-panel\" id=\"sheetPanel\">\n    <div class=\"sheet-handle\"></div>\n    <div class=\"sheet-header\">\n      <div>\n        <div class=\"sheet-title\" id=\"sheetTitle\"></div>\n        <div class=\"sheet-subtitle\" id=\"sheetSubtitle\"></div>\n      </div>\n      <button type=\"button\" class=\"sheet-close\" id=\"sheetCloseBtn\" aria-label=\"ปิด\">✕</button>\n    </div>\n    <div class=\"sheet-body\" id=\"sheetBody\"></div>\n  </div>\n</div>\n\n<div class=\"fcx-toast\" id=\"fcxToast\"></div>\n</div>";
    // ===== 🗺️ ผังงานอ้อยตอ (24 พ.ย. 69 รอบ H) — ออกแบบโดย Gemini (ratoon-flowchart.html) Claude ย้ายเข้าแอป =====
    // วาดจากข้อมูลล้วน (ไม่มี id ขั้นตายตัว): ทางแยก w → fork · ask do/skip → ชิปในกล่อง · af → สายต่อเนื่อง · ช่วงวันซ้อน ≥35% → 2 เลน
    // เส้น = SVG วัดตำแหน่งจริงหลังวาด · ข้อมูลสด: fcData() จาก flGet/flStat (ชุดเดียวกับหน้าวันนี้) · ตอบ = flAnswer · เลือกแปลง = fcPid
    let fcPid = '', fcList = false, fcToastMsg = '', fcSheetShutAt = 0;
    // เลื่อนใน #flow-body เอง (scrollIntoView ในหน้าต่างบน iOS เลื่อนไม่ตรง) · เผื่อความสูงแถบบนที่ติดหัว (.top-dock)
    function fcScrollTo(el, where) {
      const sc = $('flow-body'); if (!el || !sc) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const dock = sc.querySelector('#fcx .top-dock'), dh = dock ? dock.offsetHeight : 0;
        const y = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
        const top = where === 'center' ? y - (sc.clientHeight - el.offsetHeight) / 2 + dh / 2 : y - dh - 10;
        sc.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }));
    }
    function fcData() {
      const steps = JSON.parse(JSON.stringify(flGet('อ้อยตอ')));
      const plots = flPlots('อ้อยตอ').slice().sort((a, b) => String(a.plot_name).localeCompare(String(b.plot_name), 'th')).map(p => {
        const c = flCtx(p), age = c ? c.ctx.age : 0;
        return { plot_id: p.plot_id, name: p.plot_name, rai: p.area_rai, age_days: age, isPre: !!(c && c.ctx.pre), stage: c && c.ctx.pre ? 'รอรื้อตอ' : FL_PH[flPhase(age)][1],
          steps: Object.fromEntries(steps.map(s => { let r = {}; try { r = flStat(s, p) || {}; } catch (e) {} return [s.id, { st: r.st, txt: r.txt, answer: r.a ? r.a.v : undefined }]; })) };
      });
      return { steps, plots };
    }
    function fcHtml() {
      setTimeout(() => { try { fcxInit(fcData(), fcPid); } catch (e) { console.error(e); } }, 0);
      return FCX_BODY + `<a href="#" class="fc-alt" onclick="event.preventDefault();fcList=true;flRender()">ดูแบบรายการเดิม</a>`;
    }
    function fcxInit(RATOON_DATA, PID) {

      // =========================================================================
      // 1. EMBEDDED DATA (ratoon-data.json — 100% verbatim)
      //    แก้ไข/เพิ่ม/ลบขั้นตอนใน RATOON_DATA.steps ได้เลย ผังจะวาดใหม่ให้อัตโนมัติ
      // =========================================================================
      // =========================================================================
      // 2. GENERIC STAGE DEFINITIONS (Pure agronomic day thresholds — no step IDs)
      // =========================================================================
      const STAGES = [
        { key: 'sprout', name: 'ระยะงอก',       label: '0–1.5 เดือน',   min: 0,   max: 45 },
        { key: 'tiller', name: 'ระยะแตกกอ',     label: '1.5–4 เดือน',   min: 46,  max: 120 },
        { key: 'elong',  name: 'ระยะย่างปล้อง', label: '4–8 เดือน',     min: 121, max: 240 },
        { key: 'mature', name: 'ระยะสุกแก่',    label: '8 เดือน – ตัด', min: 241, max: 9999 }
      ];

      const state = {
        selectedPlotId: PID || null, // null = ผังรวม (Master view)
        ast: null
      };

      // =========================================================================
      // 3. PURE DATA-DRIVEN FLOWCHART LAYOUT ENGINE (Zero hardcoded step IDs!)
      // =========================================================================
      function buildFlowAST(steps) {
        const stepMap = new Map(steps.map(s => [s.id, s]));

        // Rule 1: Identify Decision-Branch Children via `w: { a, v }`
        const childrenByAsk = new Map();
        const consumedIds = new Set();
        for (const s of steps) {
          if (s.w && s.w.a && stepMap.has(s.w.a)) {
            if (!childrenByAsk.has(s.w.a)) childrenByAsk.set(s.w.a, []);
            childrenByAsk.get(s.w.a).push(s);
            consumedIds.add(s.id);
          }
        }

        // Rule 2: Classify Ask steps (Fork vs Terminal-Fork vs Inline-Ask)
        const forkUnits = [];
        const terminalUnits = [];

        for (const s of steps) {
          if (consumedIds.has(s.id)) continue;
          if (s.k === 'ask' && Array.isArray(s.o) && s.o.length > 0) {
            const linkedChildren = childrenByAsk.get(s.id) || [];
            const hasNextBranch = linkedChildren.length > 0 || s.o.some(opt => opt.go === 'next');
            const hasTerminalGo = s.o.some(opt => opt.go && !['next', 'do', 'skip'].includes(opt.go));

            if (hasNextBranch) {
              // Map each option to its matching child step(s)
              const branches = s.o.map(opt => {
                const matched = linkedChildren.filter(c => c.w && c.w.v === opt.v).sort((a, b) => (a.f ?? 0) - (b.f ?? 0));
                return { option: opt, steps: matched };
              });
              forkUnits.push({
                type: 'fork',
                uid: 'fork_' + s.id,
                askStep: s,
                branches,
                steps: [s, ...linkedChildren],
                coreF: s.f ?? 0,
                coreT: s.t ?? s.f ?? 0,
                minF: Math.min(s.f ?? 0, ...linkedChildren.map(c => c.f ?? 0)),
                maxT: Math.max(s.t ?? s.f ?? 0, ...linkedChildren.map(c => c.t ?? c.f ?? 0)),
                mid: ((s.f ?? 0) + (s.t ?? s.f ?? 0)) / 2,
                isBarrier: true
              });
              consumedIds.add(s.id);
            } else if (hasTerminalGo) {
              terminalUnits.push({
                type: 'terminal-fork',
                uid: 'term_' + s.id,
                askStep: s,
                options: s.o,
                steps: [s],
                coreF: s.f ?? 0,
                coreT: s.t ?? s.f ?? 0,
                minF: s.f ?? 0,
                maxT: s.t ?? s.f ?? 0,
                mid: ((s.f ?? 0) + (s.t ?? s.f ?? 0)) / 2,
                isBarrier: true
              });
              consumedIds.add(s.id);
            }
          }
        }

        // Rule 3: Build Sequential Dependency Chains via `af` (after step)
        const remaining = steps.filter(s => !consumedIds.has(s.id));
        const remainingSet = new Set(remaining.map(s => s.id));
        const nextByAf = new Map();

        for (const s of remaining) {
          if (s.af && remainingSet.has(s.af)) {
            if (!nextByAf.has(s.af)) nextByAf.set(s.af, []);
            nextByAf.get(s.af).push(s);
          }
        }
        // Sort af-children chronologically
        for (const arr of nextByAf.values()) {
          arr.sort((a, b) => (a.f ?? 0) - (b.f ?? 0));
        }

        const chainClaimed = new Set();
        const actionUnits = [];

        // Chain roots: remaining steps whose `af` is absent or not in remaining
        const roots = remaining
          .filter(s => !s.af || !remainingSet.has(s.af))
          .sort((a, b) => (a.f ?? 0) - (b.f ?? 0) || (a.t ?? 0) - (b.t ?? 0));

        function buildChainFrom(root) {
          const list = [root];
          chainClaimed.add(root.id);
          let curr = root;
          while (nextByAf.has(curr.id)) {
            const kids = nextByAf.get(curr.id).filter(k => !chainClaimed.has(k.id));
            if (!kids.length) break;
            const next = kids[0];
            list.push(next);
            chainClaimed.add(next.id);
            curr = next;
          }
          return list;
        }

        for (const root of roots) {
          if (chainClaimed.has(root.id)) continue;
          const list = buildChainFrom(root);
          actionUnits.push(makeActionUnit(list));
        }

        // Catch any leftover branch-off `af` steps or cycles gracefully
        for (const s of remaining) {
          if (!chainClaimed.has(s.id)) {
            const list = buildChainFrom(s);
            actionUnits.push(makeActionUnit(list));
          }
        }

        function makeActionUnit(list) {
          const first = list[0];
          const isNote = list.length === 1 && first.k === 'note';
          return {
            type: list.length > 1 ? 'chain' : 'single',
            uid: (list.length > 1 ? 'chain_' : 'single_') + first.id,
            steps: list,
            coreF: first.f ?? 0,
            coreT: first.t ?? first.f ?? 0,
            minF: Math.min(...list.map(x => x.f ?? 0)),
            maxT: Math.max(...list.map(x => x.t ?? x.f ?? 0)),
            mid: ((first.f ?? 0) + (first.t ?? first.f ?? 0)) / 2,
            isNote,
            isBarrier: isNote
          };
        }

        // Rule 4: Assign all Units into Stages by representative midpoint `(f + t) / 2`
        const allUnits = [...forkUnits, ...actionUnits, ...terminalUnits];
        const stageBuckets = STAGES.map(st => ({ ...st, units: [], blocks: [] }));

        for (const u of allUnits) {
          const m = Math.round(u.mid);
          let bucket = stageBuckets.find(b => m >= b.min && m <= b.max);
          if (!bucket) bucket = stageBuckets[stageBuckets.length - 1];
          bucket.units.push(u);
        }

        // Rule 5: Within each stage, sort chronologically & cluster overlapping units into 2-Lane Parallel Blocks
        for (const bucket of stageBuckets) {
          bucket.units.sort((a, b) => {
            if (a.coreF !== b.coreF) return a.coreF - b.coreF;
            // Put Decision Forks ahead of general tasks starting on the same day
            if (a.type === 'fork' && b.type !== 'fork') return -1;
            if (b.type === 'fork' && a.type !== 'fork') return 1;
            return a.coreT - b.coreT;
          });

          const blocks = [];
          let cluster = [];
          let clusterF = 0;
          let clusterT = 0;

          function flushCluster() {
            if (!cluster.length) return;
            if (cluster.length === 1) {
              blocks.push(cluster[0]);
            } else {
              blocks.push(packTwoLanes(cluster));
            }
            cluster = [];
          }

          for (const u of bucket.units) {
            if (u.isBarrier) {
              flushCluster();
              blocks.push(u);
              continue;
            }
            if (!cluster.length) {
              cluster = [u];
              clusterF = u.coreF;
              clusterT = u.coreT;
            } else {
              // Overlap ratio between unit's core window and current parallel cluster core window
              const overlap = Math.min(clusterT, u.coreT) - Math.max(clusterF, u.coreF);
              const minSpan = Math.max(1, Math.min(clusterT - clusterF, u.coreT - u.coreF));
              const ratio = overlap / minSpan;
              if (overlap > 0 && ratio >= 0.35) {
                cluster.push(u);
                clusterF = Math.min(clusterF, u.coreF);
                clusterT = Math.max(clusterT, u.coreT);
              } else {
                flushCluster();
                cluster = [u];
                clusterF = u.coreF;
                clusterT = u.coreT;
              }
            }
          }
          flushCluster();
          bucket.blocks = blocks;
        }

        // Rule 6: Greedy Balanced 2-Lane Bin Packing (Chains kept intact; height balanced)
        function packTwoLanes(units) {
          const sortedByWeight = [...units].sort((a, b) => {
            const wDiff = b.steps.length - a.steps.length;
            if (wDiff !== 0) return wDiff;
            return a.coreF - b.coreF;
          });

          const laneA = { units: [], weight: 0, hasChain: false };
          const laneB = { units: [], weight: 0, hasChain: false };

          for (const u of sortedByWeight) {
            const isChain = u.type === 'chain';
            // Prefer separating a multi-step chain into Lane B (right) for clean visual reading
            if (isChain && !laneB.hasChain && laneB.weight <= laneA.weight + 1) {
              laneB.units.push(u);
              laneB.weight += u.steps.length;
              laneB.hasChain = true;
            } else if (laneA.weight <= laneB.weight) {
              laneA.units.push(u);
              laneA.weight += u.steps.length;
              if (isChain) laneA.hasChain = true;
            } else {
              laneB.units.push(u);
              laneB.weight += u.steps.length;
              if (isChain) laneB.hasChain = true;
            }
          }

          // Sort units inside each lane chronologically
          laneA.units.sort((a, b) => a.coreF - b.coreF || a.coreT - b.coreT);
          laneB.units.sort((a, b) => a.coreF - b.coreF || a.coreT - b.coreT);

          // If Lane A accidentally got the chain while Lane B has only singles, swap so chain sits cleanly on right
          let lanes = [laneA, laneB];
          if (laneA.hasChain && !laneB.hasChain) {
            lanes = [laneB, laneA];
          }

          return {
            type: 'parallel',
            uid: 'par_' + units.map(u => u.steps[0].id).join('_'),
            lanes,
            steps: units.flatMap(u => u.steps),
            minF: Math.min(...units.map(u => u.minF)),
            maxT: Math.max(...units.map(u => u.maxT))
          };
        }

        return {
          stepMap,
          stages: stageBuckets.filter(b => b.blocks.length > 0)
        };
      }

      // =========================================================================
      // 4. HELPERS (Formatting, Status Inspection, Interactive Answer Updates)
      // =========================================================================
      function getSelectedPlot() {
        if (!state.selectedPlotId) return null;
        return RATOON_DATA.plots.find(p => p.plot_id === state.selectedPlotId) || null;
      }

      function getStepStatus(plot, stepId) {
        if (!plot || !plot.steps) return null;
        return plot.steps[stepId] || null;
      }

      function formatDayRange(f, t, compact = false) {
        if (f == null && t == null) return '';
        if (f == null) f = t; if (t == null) t = f;
        if (f === t) return compact ? `${f} วัน` : `วันที่ ${f}`;
        if (f >= 120 && t >= 180) {
          const m1 = Math.round(f / 30);
          const m2 = Math.round(t / 30);
          return `${m1}–${m2} เดือน`;
        }
        if (compact) return `${f}–${t} วัน`;
        return `วันที่ ${f}–${t}`;
      }

      function formatCompactStatus(stObj) {
        if (!stObj) return { cls: 'none', text: '' };
        const st = stObj.st;
        if (st === 'nolog') return { cls: 'nolog', text: 'ไม่ได้จด' };
        if (st === 'hold')  return { cls: 'hold', text: 'รอคำตอบ' };
        if (st === 'skip')  return { cls: 'skip', text: stObj.txt || 'ไม่ต้องทำ' };
        if (st === 'ask')   return { cls: 'ask', text: 'รอตอบ' };
        if (st === 'due')   return { cls: 'due', text: stObj.txt || 'ถึงคิว' };
        if (st === 'done')  return { cls: 'done', text: stObj.txt || 'ทำแล้ว' };
        if (st === 'ans')   return { cls: 'ans', text: 'เลือก: ' + (stObj.txt || '') };
        if (st === 'wait')  return { cls: 'wait', text: stObj.txt || 'ยังไม่ถึง' };
        if (st === 'note')  return { cls: 'note', text: stObj.txt || '' };
        return { cls: 'none', text: stObj.txt || 'ไม่มีบันทึก' };
      }

      function isStepActiveOrDone(stObj) {
        if (!stObj) return false;
        return ['done', 'ans'].includes(stObj.st) || (stObj.st === 'note' && /ตอนนี้|ฤดูนี้/.test(stObj.txt || ''));
      }

      function getPlotAlertCount(plot) {
        if (!plot || !plot.steps) return 0;
        let count = 0;
        for (const s of RATOON_DATA.steps) {
          const st = plot.steps[s.id]?.st;
          if (st === 'ask' || st === 'due') count++;
        }
        return count;
      }

      function escapeHtml(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function applyPlotAnswer(plot, askStep, opt) {
        if (!plot) return;
        fcToastMsg = opt ? `บันทึกคำตอบ: ${opt.l}` : `ล้างคำตอบ "${askStep.n}" แล้ว`; // flAnswer วาดผังใหม่ทั้งก้อน → ขึ้นป้ายหลังวาดเสร็จ (fcxInit)
        flAnswer(plot.plot_id, askStep.id, opt ? opt.v : ''); // แอป: บันทึกลงชีต (saveFlowAns) แล้ว flRender วาดผังใหม่
      }

      // =========================================================================
      // 5. RENDERING UI (Top Bar, Summary, Flowchart Nodes)
      // =========================================================================
      function renderApp() {
        state.ast = buildFlowAST(RATOON_DATA.steps);
        const plot = getSelectedPlot();

        renderTopControls(plot);
        renderContextArea(plot);
        renderFlowContent(plot);

        // Measure DOM & draw pixel-perfect SVG curves after paint
        requestAnimationFrame(() => {
          drawConnections(plot);
        });
      }

      function renderTopControls(plot) {
        const dot = document.getElementById('plotTriggerDot');
        const label = document.getElementById('plotTriggerLabel');
        const meta = document.getElementById('plotTriggerMeta');

        if (!plot) {
          dot.className = 'plot-trigger-dot';
          label.textContent = 'ผังรวม (ยังไม่เลือกแปลง)';
          meta.textContent = `${RATOON_DATA.steps.length} ขั้น`;
        } else {
          const alerts = getPlotAlertCount(plot);
          dot.className = 'plot-trigger-dot' + (alerts > 0 ? ' has-alert' : '');
          label.textContent = plot.name;
          meta.textContent = `${plot.age_days} วัน`;
        }

        // Stage quick-jump nav
        const nav = document.getElementById('stageNav');
        nav.innerHTML = state.ast.stages.map(st => {
          const isCur = plot && !plot.isPre && (plot.age_days >= st.min && plot.age_days <= st.max);
          const hasAlert = plot && st.blocks.some(b => b.steps.some(s => {
            const code = plot.steps[s.id]?.st;
            return code === 'ask' || code === 'due';
          }));
          return `
            <button type="button" class="stage-chip ${isCur ? 'is-current' : ''}" data-jump-stage="${st.key}">
              ${escapeHtml(st.name.replace('ระยะ', ''))}
              ${hasAlert ? '<span class="chip-alert" aria-label="มีงานรอตอบ"></span>' : ''}
            </button>
          `;
        }).join('');

        nav.querySelectorAll('[data-jump-stage]').forEach(btn => {
          btn.addEventListener('click', () => {
            fcScrollTo(document.getElementById('stage-' + btn.dataset.jumpStage));
          });
        });
      }

      function renderContextArea(plot) {
        const area = document.getElementById('contextArea');
        if (!plot) {
          area.innerHTML = `
            <div class="legend-bar">
              <span class="legend-item"><span class="sym-diamond"></span> ทางแยก/ถาม</span>
              <span class="legend-item"><span class="sym-arrow">↓</span> ทำต่อเนื่อง</span>
              <span class="legend-item"><span class="sym-note"></span> ช่วงดูแล</span>
              <span class="legend-item">แตะกล่องดูรายละเอียด</span>
            </div>
          `;
          return;
        }

        let doneCount = 0, askCount = 0, dueCount = 0;
        let firstActionId = null;
        for (const s of RATOON_DATA.steps) {
          const st = plot.steps[s.id]?.st;
          if (st === 'done') doneCount++;
          if (st === 'ask') { askCount++; if (!firstActionId) firstActionId = s.id; }
          if (st === 'due') { dueCount++; if (!firstActionId) firstActionId = s.id; }
        }
        const hasAction = (askCount + dueCount) > 0;

        area.innerHTML = `
          <div class="plot-summary ${hasAction ? 'has-action' : ''}">
            <div class="summary-top">
              <span class="summary-title">${escapeHtml(plot.name)} · ${escapeHtml(plot.rai)} ไร่</span>
              <span class="summary-stage-pill">${escapeHtml(plot.stage)} · ${plot.age_days} วัน</span>
            </div>
            <div class="summary-stats">
              <div class="summary-counts">
                <span class="count-item"><span class="count-dot done"></span>ทำแล้ว ${doneCount}</span>
                ${dueCount ? `<span class="count-item"><span class="count-dot due"></span>ถึงคิว ${dueCount}</span>` : ''}
                ${askCount ? `<span class="count-item"><span class="count-dot ask"></span>รอตอบ ${askCount}</span>` : ''}
              </div>
              <button type="button" class="jump-btn ${hasAction ? 'is-ask' : ''}" id="jumpCurrentBtn">
                ${hasAction ? 'ไปงานรอตอบ ↓' : (plot.isPre ? 'ไปขั้นแรก ↓' : 'จุดปัจจุบัน ↓')}
              </button>
            </div>
          </div>
        `;

        document.getElementById('jumpCurrentBtn').addEventListener('click', () => {
          const target = firstActionId
            ? document.querySelector(`[data-node-id="${firstActionId}"]`)
            : document.getElementById('hereMarker');
          fcScrollTo(target, 'center');
        });
      }

      function renderFlowContent(plot) {
        const container = document.getElementById('flowContent');
        let html = '';
        let herePlaced = false;

        for (const stage of state.ast.stages) {
          const isCurrentStage = plot && !plot.isPre && (plot.age_days >= stage.min && plot.age_days <= stage.max);
          html += `
            <div class="stage-banner-wrap" id="stage-${stage.key}" data-flow-item="stage" data-stage-key="${stage.key}">
              <div class="stage-banner ${isCurrentStage ? 'is-current-stage' : ''}">
                <span>${escapeHtml(stage.name)}</span>
                <span class="stage-sub">${escapeHtml(stage.label)}</span>
              </div>
            </div>
          `;

          for (const block of stage.blocks) {
            // Place "You Are Here" marker right before the block matching plot.age_days
            // ป้าย "ตอนนี้อยู่ตรงนี้" ยึดอายุแปลงอย่างเดียว (งานค้างตอบมีปุ่ม "ไปงานรอตอบ" แยกแล้ว) · แปลงรอรื้อตอไม่มีป้าย
            if (plot && !plot.isPre && !herePlaced) {
              const blockCoversAge = plot.age_days >= block.minF && plot.age_days <= block.maxT;
              const blockIsFuture = block.minF > plot.age_days;
              const blockHasNowNote = block.steps.some(s => plot.steps[s.id]?.st === 'note' && /ตอนนี้อยู่ช่วงนี้/.test(plot.steps[s.id]?.txt || ''));
              if (blockHasNowNote || blockCoversAge || blockIsFuture) { html += hereHtml(); herePlaced = true; }
            }

            html += renderBlock(block, plot);
          }
        }

        if (plot && !plot.isPre && !herePlaced) html += hereHtml(); // อายุเลยขั้นสุดท้ายแล้ว → ป้ายท้ายผัง
        container.innerHTML = html;

        // Bind tap listeners to all interactive nodes and terminal pills
        container.querySelectorAll('[data-open-step]').forEach(el => {
          el.addEventListener('click', () => {
            if (Date.now() - fcSheetShutAt < 600) return; // คลิกหลอกของ iOS หลังปัดแผ่นล่างลง
            openStepSheet(el.dataset.openStep);
          });
        });
      }

      function hereHtml() {
        const plot = getSelectedPlot();
        return `
          <div class="here-marker" id="hereMarker">
            <span class="here-marker-line"></span>
            <span class="here-marker-pill"><span class="pulse-dot"></span>ตอนนี้อยู่ตรงนี้ · อายุ ${plot.age_days} วัน</span>
            <span class="here-marker-line"></span>
          </div>
        `;
      }

      function renderBlock(block, plot) {
        if (block.type === 'single') {
          return `
            <div class="fc-block single-wrap" data-flow-item="block" data-block-type="single" data-block-id="${block.uid}">
              ${renderNodeCard(block.steps[0], plot, { compact: false })}
            </div>
          `;
        }

        if (block.type === 'chain') {
          return `
            <div class="fc-block" data-flow-item="block" data-block-type="chain" data-block-id="${block.uid}">
              ${renderChainList(block.steps, plot)}
            </div>
          `;
        }

        if (block.type === 'fork') {
          const ask = block.askStep;
          const askSt = getStepStatus(plot, ask.id);
          const chosenVal = askSt?.answer || null;
          const colClass = block.branches.length === 2 ? 'cols-2' : (block.branches.length === 3 ? 'cols-3' : 'cols-many');
          const compactBranch = block.branches.length === 3;

          const branchesHtml = block.branches.map((br, idx) => {
            const isChosen = chosenVal && chosenVal === br.option.v;
            const isDim = chosenVal && chosenVal !== br.option.v;
            const pillCls = isChosen ? 'is-chosen' : (isDim ? 'is-dim' : '');
            const childCard = br.steps.length
              ? br.steps.map(cs => renderNodeCard(cs, plot, { compact: compactBranch, isForkChild: true, branchState: isChosen ? 'chosen' : (isDim ? 'dim' : 'normal') })).join('<div class="lane-indep-gap"></div>')
              : `<div class="fc-node st-skip"><div class="node-title">${escapeHtml(br.option.l)}</div></div>`;

            return `
              <div class="fork-col" data-fork-branch="${br.option.v}" data-branch-state="${isChosen ? 'chosen' : (isDim ? 'dim' : 'normal')}">
                <span class="edge-label-pill ${pillCls}" data-edge-pill="${block.uid}_${idx}">${escapeHtml(br.option.l)}</span>
                ${childCard}
              </div>
            `;
          }).join('');

          const mergeActive = Boolean(chosenVal);
          return `
            <div class="fc-block" data-flow-item="block" data-block-type="fork" data-block-id="${block.uid}" data-ask-id="${ask.id}">
              <div class="fork-decision-wrap">
                ${renderNodeCard(ask, plot, { compact: false, isForkHead: true })}
              </div>
              <div class="fork-branches ${colClass}">
                ${branchesHtml}
              </div>
              <div class="junction-row">
                <span class="junction-dot merge ${mergeActive ? 'is-active' : ''}" data-merge-dot="${block.uid}"></span>
              </div>
            </div>
          `;
        }

        if (block.type === 'parallel') {
          const anyDone = plot && block.steps.some(s => isStepActiveOrDone(getStepStatus(plot, s.id)));
          const lanesHtml = block.lanes.map((lane, laneIdx) => {
            const totalItems = lane.units.reduce((acc, u) => acc + u.steps.length, 0);
            let caption = '';
            if (lane.hasChain) {
              caption = `<div class="lane-caption is-chain">ทำตามลำดับ ↓</div>`;
            } else if (totalItems > 1) {
              caption = `<div class="lane-caption">ทำช่วงเดียวกัน</div>`;
            }

            const unitsHtml = lane.units.map((u, uIdx) => {
              const inner = u.type === 'chain'
                ? renderChainList(u.steps, plot, true)
                : renderNodeCard(u.steps[0], plot, { compact: true });
              const sep = uIdx < lane.units.length - 1 ? `<div class="lane-indep-gap" data-indep-gap="1"></div>` : '';
              return inner + sep;
            }).join('');

            return `
              <div class="lane-col" data-lane-index="${laneIdx}" data-lane-chain="${lane.hasChain ? '1' : '0'}">
                ${caption}
                <div class="lane-items">${unitsHtml}</div>
              </div>
            `;
          }).join('');

          return `
            <div class="fc-block" data-flow-item="block" data-block-type="parallel" data-block-id="${block.uid}">
              <div class="junction-row">
                <span class="junction-dot split ${anyDone ? 'is-active' : ''}" data-split-dot="${block.uid}"></span>
              </div>
              <div class="parallel-lanes">${lanesHtml}</div>
              <div class="junction-row">
                <span class="junction-dot merge ${anyDone ? 'is-active' : ''}" data-merge-dot="${block.uid}"></span>
              </div>
            </div>
          `;
        }

        if (block.type === 'terminal-fork') {
          const ask = block.askStep;
          const askSt = getStepStatus(plot, ask.id);
          const chosenVal = askSt?.answer || null;
          const goSubLabel = (go) => {
            if (go === 'ratoon') return 'เริ่มรอบอ้อยตอใหม่';
            if (go === 'replant') return 'ไปผังอ้อยใหม่';
            return '';
          };
          const goIcon = (go) => go === 'ratoon' ? '↻ ' : (go === 'replant' ? '🌱 ' : '');

          const endsHtml = block.options.map((opt, idx) => {
            const isChosen = chosenVal === opt.v;
            const isDim = chosenVal && chosenVal !== opt.v;
            return `
              <button type="button"
                class="term-pill-btn ${isChosen ? 'is-chosen' : (isDim ? 'is-dim' : '')}"
                data-term-end="${block.uid}_${idx}"
                data-branch-state="${isChosen ? 'chosen' : (isDim ? 'dim' : 'normal')}"
                data-open-step="${ask.id}">
                <span>${goIcon(opt.go)}${escapeHtml(opt.l)}</span>
                ${goSubLabel(opt.go) ? `<span class="term-sub">${goSubLabel(opt.go)}</span>` : ''}
              </button>
            `;
          }).join('');

          return `
            <div class="fc-block" data-flow-item="block" data-block-type="terminal-fork" data-block-id="${block.uid}" data-ask-id="${ask.id}">
              ${renderNodeCard(ask, plot, { compact: false, isForkHead: true })}
              <div class="terminal-endpoints">${endsHtml}</div>
            </div>
          `;
        }

        return '';
      }

      function renderChainList(stepsList, plot, inLane = false) {
        return stepsList.map((s, idx) => {
          const card = renderNodeCard(s, plot, { compact: inLane });
          if (idx === stepsList.length - 1) return card;
          const next = stepsList[idx + 1];
          const offsetTxt = Array.isArray(next.ad) && next.ad.length === 2
            ? `+${next.ad[0]}–${next.ad[1]} วัน`
            : 'ถัดจากขั้นนี้';
          return `
            ${card}
            <div class="chain-gap" data-chain-from="${s.id}" data-chain-to="${next.id}">
              <span class="chain-offset-pill">${offsetTxt}</span>
            </div>
          `;
        }).join('');
      }

      function renderNodeCard(step, plot, opts = {}) {
        const stObj = getStepStatus(plot, step.id);
        const stCode = stObj ? stObj.st : null;
        const isNowNote = stCode === 'note' && /ตอนนี้อยู่ช่วงนี้/.test(stObj.txt || '');

        const classes = ['fc-node'];
        if (step.k === 'ask') classes.push('type-ask');
        if (step.k === 'note') classes.push('type-note');
        if (stCode) classes.push('st-' + stCode);
        if (isNowNote) classes.push('is-now');

        // Geometric flowchart node indicator
        let iconHtml = '<span class="ico-circle"></span>';
        if (step.k === 'ask') iconHtml = '<span class="ico-diamond"></span>';
        else if (step.k === 'note') iconHtml = '<span class="ico-info">i</span>';

        const daysText = formatDayRange(step.f, step.t, opts.compact);

        // Subtle capability tags (repeat / branch) — concise so cards stay crisp
        let extraTags = '';
        if (step.k === 'repeat' && step.max) {
          extraTags += `<span class="mini-tag">↻ ทำซ้ำ</span>`;
        }
        if (step.k === 'branch' && step.b) {
          extraTags += `<span class="mini-tag is-branch">⚡ มีงานแทรก</span>`;
        }

        // Inline options for do/skip asks (non-fork ask like ฉีดยาคุมหญ้า)
        let inlineAskHtml = '';
        const isInlineAsk = step.k === 'ask' && !opts.isForkHead && Array.isArray(step.o) && step.o.length > 0;
        if (isInlineAsk) {
          const chosen = stObj?.answer || null;
          inlineAskHtml = `
            <div class="inline-opts">
              ${step.o.map(o => {
                const c = chosen === o.v ? 'is-chosen' : (o.go === 'skip' ? 'is-skip-opt' : '');
                return `<span class="inline-opt-chip ${c}">${escapeHtml(o.l)}</span>`;
              }).join('')}
            </div>
          `;
        }

        // Status display when a plot is selected
        let statusHtml = '';
        if (plot && stObj) {
          const f = formatCompactStatus(stObj);
          if (f.cls === 'none') {
            statusHtml = `<div class="node-status-row"><span class="st-none-txt">${escapeHtml(f.text)}</span></div>`;
          } else {
            statusHtml = `<div class="node-status-row"><span class="st-pill ${f.cls}">${escapeHtml(f.text)}</span></div>`;
          }
        } else if (!plot && step.k === 'ask' && opts.isForkHead && step.q) {
          statusHtml = `<div class="node-status-row"><span class="st-pill ask">${escapeHtml(step.q)}</span></div>`;
        }

        return `
          <button type="button"
            class="${classes.join(' ')}"
            data-node-id="${step.id}"
            data-open-step="${step.id}"
            data-st="${stCode || ''}">
            <div class="node-head">
              <span class="node-icon" aria-hidden="true">${iconHtml}</span>
              <span class="node-title">${escapeHtml(step.n)}</span>
            </div>
            <div class="node-meta">
              ${daysText ? `<span class="node-days">${escapeHtml(daysText)}</span>` : ''}
              ${extraTags}
            </div>
            ${inlineAskHtml}
            ${statusHtml}
          </button>
        `;
      }

      // =========================================================================
      // 6. DOM-MEASURED SVG CURVED CONNECTOR ENGINE (Pixel-perfect, 100% dynamic)
      // =========================================================================
      function drawConnections(plot) {
        const canvas = document.getElementById('flowCanvas');
        const svg = document.getElementById('flowSvg');
        if (!canvas || !svg) return;

        const cRect = canvas.getBoundingClientRect();
        if (!cRect.width || !cRect.height) return; // ยังซ่อนอยู่ → ResizeObserver วาดให้ตอนแสดง
        svg.setAttribute('width', cRect.width);
        svg.setAttribute('height', cRect.height);
        svg.setAttribute('viewBox', `0 0 ${cRect.width} ${cRect.height}`);

        const COLORS = {
          default: '#B4C4B8',
          done: '#1F5E3B',
          ask: '#7C3AED',
          skip: '#D3DCD5',
          indep: '#C5D1C8'
        };

        const paths = [];

        function relBox(el) {
          if (!el) return { left: 0, right: 0, top: 0, bottom: 0, cx: 0, cy: 0, w: 0, h: 0, missing: true };
          const r = el.getBoundingClientRect();
          return {
            left: r.left - cRect.left,
            right: r.right - cRect.left,
            top: r.top - cRect.top,
            bottom: r.bottom - cRect.top,
            cx: (r.left + r.right) / 2 - cRect.left,
            cy: (r.top + r.bottom) / 2 - cRect.top,
            w: r.width,
            h: r.height
          };
        }

        function addPath(d, tone = 'default', opts = {}) {
          const color = COLORS[tone] || COLORS.default;
          const width = opts.width || (tone === 'done' ? 2.2 : (tone === 'skip' ? 1.4 : 1.75));
          const dash = opts.dashed ? ' stroke-dasharray="4 3.5"' : '';
          const marker = opts.arrow ? ` marker-end="url(#arr-${tone})"` : '';
          const priority = tone === 'done' ? 2 : (tone === 'skip' ? 0 : 1);
          paths.push({
            priority,
            svg: `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash}${marker} />`
          });
        }

        function bezierV(x1, y1, x2, y2) {
          const midY = y1 + (y2 - y1) * 0.5;
          return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        }

        // Helper: get entry/exit anchor points for any flow item (stage banner or block)
        function getItemAnchors(itemEl) {
          const kind = itemEl.dataset.flowItem;
          if (kind === 'stage') {
            const pill = itemEl.querySelector('.stage-banner');
            const b = relBox(pill);
            return { topX: b.cx, topY: b.top, botX: b.cx, botY: b.bottom, isStage: true };
          }

          const type = itemEl.dataset.blockType;
          if (type === 'single' || type === 'chain') {
            const nodes = itemEl.querySelectorAll(':scope > .fc-node');
            if (!nodes.length) return null;
            const first = relBox(nodes[0]);
            const last = relBox(nodes[nodes.length - 1]);
            return { topX: first.cx, topY: first.top, botX: last.cx, botY: last.bottom };
          }
          if (type === 'fork') {
            const head = relBox(itemEl.querySelector('.fork-decision-wrap .fc-node'));
            const merge = relBox(itemEl.querySelector('.junction-dot.merge'));
            return { topX: head.cx, topY: head.top, botX: merge.cx, botY: merge.bottom };
          }
          if (type === 'parallel') {
            const split = relBox(itemEl.querySelector('.junction-dot.split'));
            const merge = relBox(itemEl.querySelector('.junction-dot.merge'));
            return { topX: split.cx, topY: split.top, botX: merge.cx, botY: merge.bottom };
          }
          if (type === 'terminal-fork') {
            const head = relBox(itemEl.querySelector(':scope > .fc-node'));
            return { topX: head.cx, topY: head.top, botX: null, botY: null };
          }
          return null;
        }

        // 1) Draw vertical spine connectors between consecutive flow items
        const flowItems = Array.from(document.querySelectorAll('#flowContent > [data-flow-item]'));
        for (let i = 0; i < flowItems.length - 1; i++) {
          const prev = flowItems[i];
          const next = flowItems[i + 1];
          const a = getItemAnchors(prev);
          const b = getItemAnchors(next);
          if (!a || !b || a.botY == null || b.topY == null) continue;

          // Determine tone: green if plot has completed work in/past previous block
          let tone = 'default';
          if (plot) {
            const prevDone = Array.from(prev.querySelectorAll('.fc-node')).some(n => ['done', 'ans'].includes(n.dataset.st));
            const nextDone = Array.from(next.querySelectorAll('.fc-node')).some(n => ['done', 'ans'].includes(n.dataset.st));
            if (prevDone || (a.isStage && nextDone)) tone = 'done';
          }
          const arrow = !b.isStage;
          const endY = arrow ? b.topY - 3 : b.topY;
          if (endY > a.botY + 2) {
            addPath(`M ${a.botX.toFixed(1)} ${a.botY.toFixed(1)} L ${b.topX.toFixed(1)} ${endY.toFixed(1)}`, tone, { arrow });
          }
        }

        // 2) Draw intra-block connectors for Fork, Parallel, Chain, and Terminal-Fork
        document.querySelectorAll('#flowContent > .fc-block').forEach(blockEl => {
          const type = blockEl.dataset.blockType;

          // A) Fork Block (Decision -> N Branch Cards -> Merge Dot)
          if (type === 'fork') {
            const head = relBox(blockEl.querySelector('.fork-decision-wrap .fc-node'));
            const merge = relBox(blockEl.querySelector('.junction-dot.merge'));
            const cols = Array.from(blockEl.querySelectorAll('.fork-col'));

            cols.forEach(col => {
              const brState = col.dataset.branchState; // chosen | dim | normal
              const pill = relBox(col.querySelector('.edge-label-pill'));
              const cards = Array.from(col.querySelectorAll('.fc-node')).map(relBox);
              if (!cards.length) return;
              const firstCard = cards[0];
              const lastCard = cards[cards.length - 1];

              const tone = brState === 'chosen' ? 'done' : (brState === 'dim' ? 'skip' : 'default');
              const dashed = brState === 'dim';

              // Curve from decision card bottom -> top of branch option pill
              addPath(bezierV(head.cx, head.bottom, pill.cx, pill.top - 1), tone, { dashed });
              // Short stem from pill bottom -> first branch card top
              addPath(`M ${pill.cx.toFixed(1)} ${pill.bottom.toFixed(1)} L ${firstCard.cx.toFixed(1)} ${(firstCard.top - 2).toFixed(1)}`, tone, { dashed });
              // Connect stacked cards inside the same fork branch if > 1
              for (let k = 0; k < cards.length - 1; k++) {
                addPath(`M ${cards[k].cx.toFixed(1)} ${cards[k].bottom.toFixed(1)} L ${cards[k+1].cx.toFixed(1)} ${(cards[k+1].top - 2).toFixed(1)}`, tone, { dashed, arrow: true });
              }
              // Curve from last branch card bottom -> merge dot top
              addPath(bezierV(lastCard.cx, lastCard.bottom, merge.cx, merge.top), tone, { dashed });
            });
          }

          // B) Parallel 2-Lane Block (Split Dot -> Lane A & B -> Merge Dot)
          if (type === 'parallel') {
            const split = relBox(blockEl.querySelector('.junction-dot.split'));
            const merge = relBox(blockEl.querySelector('.junction-dot.merge'));
            const lanes = Array.from(blockEl.querySelectorAll('.lane-col'));

            lanes.forEach(lane => {
              const nodes = Array.from(lane.querySelectorAll('.fc-node'));
              if (!nodes.length) return;

              const first = relBox(nodes[0]);
              const last = relBox(nodes[nodes.length - 1]);
              const laneHasDone = plot && nodes.some(n => ['done', 'ans'].includes(n.dataset.st));
              const laneTone = laneHasDone ? 'done' : 'default';

              // Entry curve from Split Dot -> first node top (or caption top if present)
              const capEl = lane.querySelector('.lane-caption');
              const entryTargetY = capEl ? relBox(capEl).top : first.top;
              addPath(bezierV(split.cx, split.bottom, first.cx, entryTargetY - 2), laneTone, { arrow: !capEl });
              if (capEl) {
                const cap = relBox(capEl);
                addPath(`M ${cap.cx.toFixed(1)} ${cap.bottom.toFixed(1)} L ${first.cx.toFixed(1)} ${(first.top - 3).toFixed(1)}`, laneTone, { arrow: true });
              }

              // Internal connections between nodes in this lane
              for (let j = 0; j < nodes.length - 1; j++) {
                const n1 = nodes[j];
                const n2 = nodes[j + 1];
                const b1 = relBox(n1);
                const b2 = relBox(n2);
                const chainGap = lane.querySelector(`.chain-gap[data-chain-from="${n1.dataset.nodeId}"][data-chain-to="${n2.dataset.nodeId}"]`);

                if (chainGap) {
                  // Strict sequential dependency (af) -> solid line + arrowhead
                  const segTone = (plot && ['done', 'ans'].includes(n1.dataset.st)) ? 'done' : 'default';
                  addPath(`M ${b1.cx.toFixed(1)} ${b1.bottom.toFixed(1)} L ${b2.cx.toFixed(1)} ${(b2.top - 3).toFixed(1)}`, segTone, { arrow: true });
                } else {
                  // Independent tasks in same parallel lane -> quiet dotted spine, NO arrowhead
                  addPath(`M ${b1.cx.toFixed(1)} ${b1.bottom.toFixed(1)} L ${b2.cx.toFixed(1)} ${b2.top.toFixed(1)}`, 'indep', { dashed: true, width: 1.5 });
                }
              }

              // Exit curve from last node bottom -> Merge Dot top
              // If this lane ends much higher than merge dot, drop straight first before curving smoothly
              const dropY = Math.max(last.bottom, merge.top - 22);
              if (dropY > last.bottom + 4) {
                addPath(`M ${last.cx.toFixed(1)} ${last.bottom.toFixed(1)} L ${last.cx.toFixed(1)} ${dropY.toFixed(1)}`, laneTone);
                addPath(bezierV(last.cx, dropY, merge.cx, merge.top), laneTone);
              } else {
                addPath(bezierV(last.cx, last.bottom, merge.cx, merge.top), laneTone);
              }
            });
          }

          // C) Standalone Chain Block
          if (type === 'chain') {
            const nodes = Array.from(blockEl.querySelectorAll(':scope > .fc-node'));
            for (let j = 0; j < nodes.length - 1; j++) {
              const b1 = relBox(nodes[j]);
              const b2 = relBox(nodes[j + 1]);
              const segTone = (plot && ['done', 'ans'].includes(nodes[j].dataset.st)) ? 'done' : 'default';
              addPath(`M ${b1.cx.toFixed(1)} ${b1.bottom.toFixed(1)} L ${b2.cx.toFixed(1)} ${(b2.top - 3).toFixed(1)}`, segTone, { arrow: true });
            }
          }

          // D) Terminal Fork Block (e.g., ตัดอ้อย -> ไว้ตอ / รื้อตอ)
          if (type === 'terminal-fork') {
            const head = relBox(blockEl.querySelector(':scope > .fc-node'));
            const ends = Array.from(blockEl.querySelectorAll('[data-term-end]'));
            ends.forEach(endEl => {
              const eb = relBox(endEl);
              const brState = endEl.dataset.branchState;
              const tone = brState === 'chosen' ? 'done' : (brState === 'dim' ? 'skip' : 'default');
              addPath(bezierV(head.cx, head.bottom, eb.cx, eb.top - 3), tone, { arrow: true, dashed: brState === 'dim' });
            });
          }
        });

        // Render SVG defs (crisp minimal arrowheads) + sorted paths (active green lines on top)
        paths.sort((a, b) => a.priority - b.priority);
        const markers = Object.entries(COLORS).map(([k, col]) => `
          <marker id="arr-${k}" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 1.5 1.5 L 8.5 5 L 1.5 8.5" fill="none" stroke="${col}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </marker>
        `).join('');

        svg.innerHTML = `<defs>${markers}</defs>${paths.map(p => p.svg).join('')}`;
      }

      // =========================================================================
      // 7. INTERACTIVE BOTTOM SHEETS (Plot Picker & Step Details/Answer)
      // =========================================================================
      const sheetBackdrop = document.getElementById('sheetBackdrop');
      const sheetTitle = document.getElementById('sheetTitle');
      const sheetSubtitle = document.getElementById('sheetSubtitle');
      const sheetBody = document.getElementById('sheetBody');

      function openSheet(title, subtitle, bodyHtml) {
        sheetTitle.textContent = title;
        sheetSubtitle.textContent = subtitle || '';
        sheetBody.innerHTML = bodyHtml;
        sheetBody.scrollTop = 0;
        sheetBackdrop.classList.add('open');
        sheetBackdrop.setAttribute('aria-hidden', 'false');
        const sc = $('flow-body'); if (sc) sc.style.overflow = 'hidden'; // พื้นหลังไม่เลื่อนตาม
      }

      function closeSheet() {
        sheetBackdrop.classList.remove('open');
        sheetBackdrop.setAttribute('aria-hidden', 'true');
        sheetPanel.style.transform = ''; sheetPanel.style.transition = '';
        const sc = $('flow-body'); if (sc) sc.style.overflow = '';
      }

      // ปัดลงที่ขีด/หัวแผ่นเพื่อปิด (ตัดสินตอน touchend · กันคลิกหลอก 600ms)
      const sheetPanel = document.getElementById('sheetPanel');
      let swY = null, swDy = 0;
      const swZone = e => e.target.closest('.sheet-handle, .sheet-header') && !e.target.closest('.sheet-close');
      sheetPanel.addEventListener('touchstart', e => {
        if (!swZone(e)) { swY = null; return; }
        swY = e.touches[0].clientY; swDy = 0; sheetPanel.style.transition = 'none';
      }, { passive: true });
      sheetPanel.addEventListener('touchmove', e => {
        if (swY == null) return;
        swDy = Math.max(0, e.touches[0].clientY - swY);
        if (swDy > 4) e.preventDefault();
        sheetPanel.style.transform = `translateY(${swDy}px)`;
      }, { passive: false });
      sheetPanel.addEventListener('touchend', e => {
        if (swY == null) return;
        swY = null; sheetPanel.style.transition = '';
        if (swDy > 70) { e.preventDefault(); fcSheetShutAt = Date.now(); closeSheet(); }
        else sheetPanel.style.transform = '';
      }, { passive: false });

      document.getElementById('sheetCloseBtn').addEventListener('click', closeSheet);
      sheetBackdrop.addEventListener('click', (e) => {
        if (e.target === sheetBackdrop) closeSheet();
      });

      function openPlotPicker() {
        const curId = state.selectedPlotId;
        const masterBtn = `
          <button type="button" class="plot-item-btn ${!curId ? 'active' : ''}" data-pick-plot="">
            <div>
              <div class="plot-item-name">ผังรวม (ยังไม่เลือกแปลง)</div>
              <div class="plot-item-sub">ดูโครงสร้างขั้นตอนอ้อยตอทั้งหมด ${RATOON_DATA.steps.length} ขั้น</div>
            </div>
            <div class="plot-item-right">
              <span class="plot-badge-age">ผังแม่แบบ</span>
            </div>
          </button>
        `;

        const plotBtns = RATOON_DATA.plots.map(p => {
          const alerts = getPlotAlertCount(p);
          const doneCnt = RATOON_DATA.steps.filter(s => p.steps[s.id]?.st === 'done').length;
          return `
            <button type="button" class="plot-item-btn ${curId === p.plot_id ? 'active' : ''}" data-pick-plot="${p.plot_id}">
              <div>
                <div class="plot-item-name">${escapeHtml(p.name)}</div>
                <div class="plot-item-sub">${escapeHtml(p.rai)} ไร่ · ${escapeHtml(p.stage)} · ทำแล้ว ${doneCnt}</div>
              </div>
              <div class="plot-item-right">
                <span class="plot-badge-age">${p.age_days} วัน</span>
                ${alerts > 0 ? `<span class="plot-badge-alert">รอตอบ ${alerts}</span>` : ''}
              </div>
            </button>
          `;
        }).join('');

        openSheet('เลือกแปลงอ้อยตอ', `ทั้งหมด ${RATOON_DATA.plots.length} แปลง · แตะเพื่อดูสถานะบนผัง`, masterBtn + plotBtns);

        sheetBody.querySelectorAll('[data-pick-plot]').forEach(btn => {
          btn.addEventListener('click', () => {
            fcPid = btn.dataset.pickPlot || '';
            closeSheet();
            flRender();
            const sc = $('flow-body'), t = document.getElementById('fcx');
            if (sc && t) requestAnimationFrame(() => { sc.scrollTop = Math.max(0, t.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 8); });
          });
        });
      }

      document.getElementById('plotTriggerBtn').addEventListener('click', openPlotPicker);

      function openStepSheet(stepId) {
        const step = state.ast.stepMap.get(stepId);
        if (!step) return;
        const plot = getSelectedPlot();
        const stObj = getStepStatus(plot, step.id);

        const kindLabel = {
          once: 'งานครั้งเดียว',
          ask: 'คำถามแยกทาง / ตัดสินใจ',
          repeat: `งานทำซ้ำได้ (สูงสุด ${step.max || '?'} ครั้ง)`,
          branch: 'งานที่มีเงื่อนไขแทรก',
          note: 'ข้อควรจำ / ช่วงดูแลต่อเนื่อง'
        }[step.k] || 'ขั้นตอนงาน';

        const subtitle = `${formatDayRange(step.f, step.t)} · ${kindLabel}`;
        let html = '';

        // 1. Selected Plot Status
        if (plot && stObj) {
          const f = formatCompactStatus(stObj);
          html += `
            <div class="detail-box">
              <div class="detail-label">สถานะแปลง ${escapeHtml(plot.name)} (อายุ ${plot.age_days} วัน)</div>
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:4px;">
                <span class="st-pill ${f.cls}">${escapeHtml(stObj.txt || f.text)}</span>
              </div>
            </div>
          `;
        }

        // 2. Interactive Question Answering (if k === 'ask')
        if (step.k === 'ask' && Array.isArray(step.o) && step.o.length > 0) {
          const chosen = stObj?.answer || null;
          if (plot) {
            html += `
              <div class="detail-box is-ask">
                <div class="detail-label" style="color:var(--ask);">คำถามรายแปลง: ${escapeHtml(step.q || step.n)}</div>
                <div class="answer-btn-list">
                  ${step.o.map(opt => {
                    const isSel = chosen === opt.v;
                    const goDesc = opt.go === 'next' ? 'เปิดทางงานย่อย'
                      : opt.go === 'do' ? 'ทำขั้นตอนนี้'
                      : opt.go === 'skip' ? 'ข้ามขั้นตอนนี้'
                      : opt.go === 'ratoon' ? 'ไว้ตอต่อรอบหน้า'
                      : opt.go === 'replant' ? 'รื้อตอปลูกอ้อยใหม่' : '';
                    return `
                      <button type="button" class="answer-opt-btn ${isSel ? 'selected' : ''}" data-ans-val="${opt.v}">
                        <span>${isSel ? '✓ ' : ''}${escapeHtml(opt.l)}</span>
                        <span class="answer-opt-sub">${goDesc}</span>
                      </button>
                    `;
                  }).join('')}
                  ${chosen ? `<button type="button" class="reset-ans-btn" id="resetAnsBtn">ล้างคำตอบ (กลับไปรอตอบ)</button>` : ''}
                </div>
              </div>
            `;
          } else {
            html += `
              <div class="detail-box is-ask">
                <div class="detail-label" style="color:var(--ask);">คำถามแยกทาง: ${escapeHtml(step.q || step.n)}</div>
                <div class="detail-chips" style="margin-top:6px;">
                  ${step.o.map(o => `<span class="detail-chip">${escapeHtml(o.l)}</span>`).join('')}
                </div>
                <div style="font-size:13px; color:var(--ink-2); margin-top:6px;">เลือกแปลงด้านบนเพื่อบันทึกคำตอบของแปลงนั้น</div>
              </div>
            `;
          }
        }

        // 3. If this step is `hold` waiting on a parent `ask`, provide direct jump to answer parent!
        if (plot && stObj?.st === 'hold' && step.w?.a && state.ast.stepMap.has(step.w.a)) {
          const parentAsk = state.ast.stepMap.get(step.w.a);
          html += `
            <button type="button" class="answer-opt-btn selected" id="jumpParentAskBtn">
              <span>ไปตอบคำถาม "${escapeHtml(parentAsk.n)}"</span>
              <span>→</span>
            </button>
          `;
        }

        // 4. Dependency (`af` + `ad`)
        if (step.af && state.ast.stepMap.has(step.af)) {
          const prevStep = state.ast.stepMap.get(step.af);
          const adTxt = Array.isArray(step.ad) ? ` (+${step.ad[0]}–${step.ad[1]} วัน)` : '';
          html += `
            <div class="detail-box">
              <div class="detail-label">ลำดับต่อเนื่อง</div>
              <div>ทำหลังเสร็จ <strong>${escapeHtml(prevStep.n)}</strong>${adTxt}</div>
            </div>
          `;
        }

        // 5. Branch condition (`b`)
        if (step.b) {
          html += `
            <div class="detail-box is-branch">
              <div class="detail-label" style="color:#92400E;">⚡ งานแทรกเมื่อเกิดเหตุ</div>
              <div>ถ้า <strong>${escapeHtml(step.b.c)}</strong> → ทำ <strong>${escapeHtml(step.b.n)}</strong>${step.b.w ? ` (ช่วง ${step.b.w} วัน)` : ''}</div>
            </div>
          `;
        }

        // 6. Repeat info
        if (step.k === 'repeat') {
          html += `
            <div class="detail-box">
              <div class="detail-label">↻ เงื่อนไขทำซ้ำ</div>
              <div>สูงสุด ${step.max || '-'} ครั้ง${step.cond ? ` · เมื่อ ${escapeHtml(step.cond)}` : ''}${step.gap ? ` · เว้นห่างประมาณ ${step.gap} วัน` : ''}</div>
            </div>
          `;
        }

        // 7. Tool & Category
        if (step.tool || (step.g && step.g.length)) {
          html += `
            <div class="detail-box">
              ${step.tool ? `<div style="margin-bottom:${step.g?.length ? '8px' : '0'}"><div class="detail-label">เครื่องมือ / รถที่ใช้</div><div>${escapeHtml(step.tool)}</div></div>` : ''}
              ${step.g?.length ? `<div><div class="detail-label">หมวดงาน</div><div class="detail-chips">${step.g.map(x => `<span class="detail-chip">${escapeHtml(x)}</span>`).join('')}</div></div>` : ''}
            </div>
          `;
        }

        // 8. Note
        if (step.note) {
          html += `
            <div class="detail-box">
              <div class="detail-label">หมายเหตุ / แนวทางไร่</div>
              <div style="line-height:1.55;">${escapeHtml(step.note)}</div>
            </div>
          `;
        }

        openSheet(step.n, subtitle, html);

        // Bind answer buttons
        if (plot && step.k === 'ask') {
          sheetBody.querySelectorAll('[data-ans-val]').forEach(btn => {
            btn.addEventListener('click', () => {
              const opt = step.o.find(o => o.v === btn.dataset.ansVal);
              applyPlotAnswer(plot, step, opt);
              closeSheet();
            });
          });
          const resetBtn = document.getElementById('resetAnsBtn');
          if (resetBtn) {
            resetBtn.addEventListener('click', () => {
              applyPlotAnswer(plot, step, null);
              closeSheet();
            });
          }
        }

        const jumpParentBtn = document.getElementById('jumpParentAskBtn');
        if (jumpParentBtn && step.w?.a) {
          jumpParentBtn.addEventListener('click', () => openStepSheet(step.w.a));
        }
      }

      let toastTimer = null;
      function showToast(msg) {
        const el = document.getElementById('fcxToast');
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove('show'), 2100);
      }

      // =========================================================================
      // 8. INIT & RESPONSIVE SVG REDRAW
      // =========================================================================
      renderApp();
      { const sc = $('flow-body'); if (sc) sc.style.overflow = ''; } // แผ่นล่างเดิมถูกวาดทับ → ปลดล็อกพื้นหลัง
      if (fcToastMsg) { const m = fcToastMsg; fcToastMsg = ''; setTimeout(() => showToast(m), 50); }

      // Redraw SVG lines cleanly when fonts finish loading or viewport resizes
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => drawConnections(getSelectedPlot()));
      }
      if (window.__fcxRO) window.__fcxRO.disconnect();
      window.__fcxRO = new ResizeObserver(() => { if (document.getElementById('flowCanvas')) drawConnections(getSelectedPlot()); });
      window.__fcxRO.observe(document.getElementById('flowCanvas'));

    }
    function gdHtml(steps) {
      const segs = gdRows(steps);
      let h = `<div class="gd-top">ลำดับงาน${flKey}ทั้งฤดู · <b>วันที่ = นับจากวัน${flBase()}</b>${flKey === 'อ้อยใหม่' ? ' (วันทอยอ้อย = วันที่ 0)' : ' (วันตัดเสร็จ = วันที่ 0)'} · แตะข้อ = อ่านเต็ม</div>${flStageHtml(1)}`;
      segs.forEach(sg => {
        const P = FL_PH[sg.ph];
        h += `<div class="gd-ph" data-gph="${sg.ph}"><b>${P[1]}</b><span>${P[2]}</span><div>${P[3]}</div></div>`;
        sg.items.forEach(it => {
          const s = it.s, C = FL_CAT[it.cat], k = flKey + s.id, full = gdOpen[k];
          h += `<div class="gd-st${s.k === 'note' ? ' note' : ''}${s.k === 'ask' ? ' ask' : ''}${full ? ' full' : ''}" onclick="gdOpen['${qa(k)}']=!gdOpen['${qa(k)}'];flRender()"><div class="gd-no">${it.no}</div><div class="gd-b">
            <div class="gd-h"><div class="gd-n">${it.iff ? `<span class="gd-if">ถ้า${esc(it.iff)}</span>` : ''}${esc(s.n)}</div>${it.day ? `<div class="gd-d">${it.day}</div>` : ''}</div>
            ${it.who || it.extra ? `<div class="gd-w">${it.who ? `<i style="color:${C[1]}">${esc(it.who)}</i>` : ''}${it.who && it.extra ? '· ' : ''}${esc(it.extra)}</div>` : ''}
            ${it.note ? `<div class="gd-nt">${esc(it.note)}</div>` : ''}
            ${it.real ? `<div class="gd-re">✓ ฤดูนี้ไร่ทำจริง ${it.real.t} · ${it.real.n} แปลง</div>` : ''}</div></div>`;
        });
      });
      if (gdExp === 'load') h += `<div class="fl-jobs mt-3"><b>กำลังทำภาพ…</b></div>`;
      else if (gdExp && gdExp.url) h += `<div class="fl-jobs mt-3" id="gdExpBox"><img src="${gdExp.url}" alt="คู่มือ" style="width:100%;border-radius:10px;border:1px solid #E3E8E5;display:block">
        <div class="srow-s my-2">กด แชร์ แล้วเลือก LINE ได้เลย · หรือกดค้างที่รูปเพื่อบันทึก</div>
        <div class="d-flex gap-2"><button type="button" class="btn btn-outline-secondary" onclick="gdExp=null;flRender()">ปิด</button><button type="button" class="btn btn-success fw-bold flex-fill" onclick="gdShare()">แชร์ภาพ</button></div></div>`;
      else h += `<div class="gd-act"><button type="button" class="btn btn-success fw-bold flex-fill" onclick="gdExport()">📤 ส่งให้คนอื่น (รูป)</button></div>`;
      h += `<details class="gd-src"><summary>ที่มา</summary>ร่างจากวิธีที่ไร่ทำจริง (สมุดจดงานปี 68–69) + เล่มทางการ (สอน., กรมส่งเสริมการเกษตร, กรมวิชาการเกษตร 2568) · ระยะอ้อย: ทรูปลูกปัญญา, กรมส่งเสริมการเกษตร 2564, KBS · ความสูงเป็นค่าประมาณ</details>`;
      return h;
    }
    function gdGo(ph) { // แตะรูประยะ → เลื่อนไปกลุ่มนั้น (ระยะงอกรวมกับกลุ่มแรกที่มี)
      const all = [...document.querySelectorAll('#flow-body [data-gph]')], el = all.find(e => +e.dataset.gph >= ph) || all[all.length - 1];
      if (el) flScrollTo(el);
    }
    // ภาพยาวของคู่มือ (แบบ wpExport) แชร์ LINE ได้ ไม่ต้องมีรหัสแอป
    async function gdExport() {
      gdExp = 'load'; flRender();
      try {
        const steps = flGet(flKey), segs = gdRows(steps), W = 1080, M = 40, font = (wt, px) => `${wt} ${px}px "IBM Plex Sans Thai", "Sukhumvit Set", "Thonburi", sans-serif`;
        try { await document.fonts.ready; } catch (e) {}
        const svg = FL_STAGE_SVG.replace('width="100%"', 'width="1000" height="514"'), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('โหลดรูปอ้อยไม่ได้')); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
        const IH = Math.round((W - 2 * M) * 184 / 358);
        const draw = (x, on) => {
          let y = 0;
          const T = (t, px, wt, col, xx, yy, al) => { if (!on) return; x.font = font(wt, px); x.fillStyle = col; x.textAlign = al || 'left'; x.fillText(t, xx, yy); x.textAlign = 'left'; };
          const wrap = (t, px, wt, mw) => { x.font = font(wt, px); return wpWrap(x, t, mw); };
          if (on) { x.fillStyle = '#F4F5F1'; x.fillRect(0, 0, W, x.canvas.height); x.fillStyle = '#1F5E3B'; x.fillRect(0, 0, W, 130); }
          T(`📋 ขั้นตอน${flKey} ทั้งฤดู`, 44, 700, '#fff', M, 66); T(`วันที่ = นับจากวัน${flBase()} ${flKey === 'อ้อยใหม่' ? '(วันทอยอ้อย = วันที่ 0)' : '(วันตัดเสร็จ = วันที่ 0)'}`, 26, 500, '#DCEBE1', M, 108);
          y = 150;
          if (on) { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(M - 10, y - 10, W - 2 * M + 20, IH + 175, 24); x.fill(); x.drawImage(im, M, y, W - 2 * M, IH); }
          const cw = (W - 2 * M) / 358;
          FL_STAGE.forEach((s, k) => { const cx = M + (31 + 82.5 * k + 38) * cw, yy = y + IH + 34; T(FL_PH[s[0]][1].replace('ระยะ', ''), 30, 700, '#1F2A24', cx, yy, 'center'); T(s[0] === 4 ? '8–14 เดือน' : FL_PH[s[0]][2], 24, 500, '#4A524D', cx, yy + 34, 'center'); T('สูง ' + s[1], 24, 700, '#1F5E3B', cx, yy + 66, 'center'); T(s[3], 22, 700, s[2] === 'r' ? '#9A2B1E' : s[2] === 'o' ? '#8A4A06' : '#1F5E3B', cx, yy + 96, 'center'); });
          y += IH + 190;
          segs.forEach(sg => {
            const P = FL_PH[sg.ph], d = wrap(P[3], 24, 500, W - 2 * M - 40);
            const hh = 64 + d.length * 34;
            if (on) { x.fillStyle = '#1F5E3B'; x.beginPath(); x.roundRect(M - 10, y, W - 2 * M + 20, hh, 18); x.fill(); }
            T(`${P[1]}  ·  ${P[2]}`, 32, 700, '#fff', M + 10, y + 44); d.forEach((t, k) => T(t, 24, 500, '#DCEBE1', M + 10, y + 82 + k * 34));
            y += hh + 14;
            sg.items.forEach(it => {
              const s = it.s, C = FL_CAT[it.cat], tw = W - 2 * M - 90, nm = wrap((it.iff ? `(ถ้า${it.iff}) ` : '') + s.n, 30, 700, tw - 200);
              const wo = it.who ? wrap(it.who, 26, 600, tw) : [], wl = it.extra ? wrap(it.extra, 26, 500, tw) : [], nl = it.note ? wrap(it.note, 24, 400, tw) : [];
              const hh = 26 + nm.length * 42 + (wo.length + wl.length) * 36 + nl.length * 34 + (it.real ? 36 : 0) + 16;
              if (on) {
                x.fillStyle = s.k === 'note' ? '#FBFAF5' : '#fff'; x.strokeStyle = '#E1E6E2'; x.lineWidth = 2; x.beginPath(); x.roundRect(M - 10, y, W - 2 * M + 20, hh, 18); x.fill(); x.stroke();
                x.fillStyle = s.k === 'note' ? '#B4630B' : s.k === 'ask' ? '#6B2E86' : '#1F5E3B'; x.beginPath(); x.arc(M + 28, y + 44, 22, 0, Math.PI * 2); x.fill();
              }
              T(String(it.no), 24, 700, '#fff', M + 28, y + 53, 'center');
              let yy = y + 56; nm.forEach(t => { T(t, 30, 700, '#1F2A24', M + 70, yy); yy += 42; });
              if (it.day) T(it.day, 26, 700, '#1F5E3B', W - M - 6, y + 56, 'right');
              wo.forEach(t => { T(t, 26, 600, C[1], M + 70, yy - 4); yy += 36; }); wl.forEach(t => { T(t, 26, 500, '#1F2A24', M + 70, yy - 4); yy += 36; });
              nl.forEach(t => { T(t, 24, 400, '#5B635E', M + 70, yy - 6); yy += 34; });
              if (it.real) T(`✓ ฤดูนี้ไร่ทำจริง ${it.real.t} · ${it.real.n} แปลง`, 24, 600, '#1F5E3B', M + 70, yy - 6);
              y += hh + 10;
            });
            y += 10;
          });
          T(`แอปไร่อ้อย · ${thDate(todayISO())} · ความสูงอ้อยเป็นค่าประมาณ · ระยะอ้อย: กรมส่งเสริมการเกษตร 2564`, 20, 400, '#8A928D', M, y + 30);
          return y + 60;
        };
        const tmp = document.createElement('canvas').getContext('2d'), H = draw(tmp, false);
        const c = document.createElement('canvas'); c.width = W; c.height = H; draw(c.getContext('2d'), true);
        const url = c.toDataURL('image/jpeg', 0.9), bin = atob(url.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const name = `ขั้นตอน${flKey}.jpg`;
        gdExp = { url, name, file: new File([u8], name, { type: 'image/jpeg' }) };
      } catch (er) { gdExp = null; alert('ทำภาพไม่สำเร็จ: ' + er.message); }
      flRender(); flScrollTo($('gdExpBox'));
    }
    function gdShare() {
      const E = gdExp; if (!E || !E.file) return;
      if (navigator.canShare && navigator.canShare({ files: [E.file] })) return navigator.share({ files: [E.file], text: 'ขั้นตอน' + flKey }).catch(() => {});
      const a = document.createElement('a'); a.href = E.url; a.download = E.name; a.click();
    }
    function flRender() {
      const B = $('flow-body'); if (!B) return;
      const steps = flGet(flKey), plots = flPlots(flKey);
      let h = `<div class="sat-seg mt-0">${['อ้อยใหม่', 'อ้อยตอ'].map(k => `<button type="button" class="${k === flKey ? 'on' : ''}" onclick="flKey='${k}';flOpen=-1;flEdit=-1;gdExp=null;flRender()">${k}</button>`).join('')}</div>
        <div class="fl-vw">${[['guide', flKey === 'อ้อยตอ' && !fcList ? 'ผังงาน' : 'คู่มือ'], ['plots', 'แปลงของเรา']].map(v => `<button type="button" class="${flView === v[0] ? 'on' : ''}" onclick="flView='${v[0]}';gdExp=null;flRender();$('flow-body').scrollTop=0">${v[1]}</button>`).join('')}</div>`;
      if (flView === 'guide') { B.innerHTML = h + (flKey === 'อ้อยตอ' && !fcList ? fcHtml(steps) : gdHtml(steps) + (flKey === 'อ้อยตอ' ? `<a href="#" class="fc-alt" onclick="event.preventDefault();fcList=false;flRender()">ดูแบบผังงาน</a>` : '')); return; }
      h += `${flStageHtml()}${flJobsHtml(steps)}<div class="srow-s mb-2">${plots.length} แปลง · นับวันจากวัน${flKey === 'อ้อยใหม่' ? 'ปลูก' : 'ตัด'} · แตะขั้น = ดูรายแปลง / ตอบ / แก้ · แตะแถบระยะ = พับ/กาง</div>`;
      let skip = []; try { skip = JSON.parse(lsGet('raioy_flskip') || '[]'); } catch (e) {}
      const miss = flRow(flKey) ? flDef(flKey).filter(d => { const s = steps.find(x => x.id === d.id); return (!s || (d.rev || 0) > (s.rev || 0)) && !skip.includes(flKey + d.id + (d.rev || '')); }) : [];
      if (miss.length) h += `<div class="fl-old"><b>${steps.some(s => /^d\d+$/.test(s.id)) ? 'ร่างมีขั้นใหม่/แก้แล้ว ที่ผังของคุณยังไม่มี' : 'ผังนี้เป็นแบบเดิมที่แก้ไว้'}</b><div class="srow-s">${miss.slice(0, 4).map(d => esc(d.n)).join(', ')}${miss.length > 4 ? ` และอีก ${miss.length - 4} ขั้น` : ''} · ผังเดิมยังใช้ได้ตามปกติ</div>
        <div class="d-flex gap-2 mt-2"><button type="button" class="btn btn-sm btn-success fw-bold" onclick="flReset()">ใช้ผังใหม่ตามร่าง</button><button type="button" class="btn btn-sm btn-outline-secondary" onclick="flSkipNew()">ไม่เอา</button></div></div>`;
      // แบ่งเป็นช่วงตามระยะ: ขั้นข้อควรจำที่ไม่มีวันอยู่ระยะเดิม · ขั้นที่ขึ้นกับคำตอบเดียวกันติดกัน = ทางแยก
      const segs = []; let ph = -1;
      for (let i = 0; i < steps.length;) {
        const s = steps[i];
        if (!(s.k === 'note' && !s.f && !s.t)) { const p2 = flPhase(s.f); if (p2 > ph || !segs.length) { ph = Math.max(ph, p2); segs.push({ ph, items: [] }); } }
        if (!segs.length) segs.push({ ph: 0, items: [] });
        if (s.w && s.w.a) { let j = i; while (j < steps.length && steps[j].w && steps[j].w.a === s.w.a) j++; segs[segs.length - 1].items.push([i, j]); i = j; }
        else { segs[segs.length - 1].items.push([i]); i++; }
      }
      const agePh = p => flCtx(p).ctx.pre ? 0 : flPhase(flCtx(p).ctx.age);
      let no = 0;
      segs.forEach(sg => {
        const P = FL_PH[sg.ph], inPh = plots.filter(p => agePh(p) === sg.ph).sort((a, b) => flCtx(b).ctx.age - flCtx(a).ctx.age);
        const idx = []; sg.items.forEach(it => { for (let k = it[0]; k < (it[1] || it[0] + 1); k++) idx.push(k); });
        const S = idx.map(k => flSum(steps[k], plots)), hot = S.some(x => x.due || x.ask);
        const key = flKey + sg.ph, open = key in flPhTog ? flPhTog[key] : (inPh.length > 0 || hot || idx.includes(flEdit) || idx.includes(flOpen));
        h += `<div class="fl-ph${open ? '' : ' shut'}" data-ph="${sg.ph}" onclick="flPhTog['${qa(key)}']=${!open};flRender()"><div><b>${P[1]}</b> <span>${P[2]}</span><em>${inPh.length ? `ตอนนี้ ${inPh.length} แปลง` : ''}${hot ? `${inPh.length ? ' · ' : ''}<i>มีงาน</i>` : ''} ${open ? '▴' : '▾'}</em></div>
          ${open ? `<div class="fl-ph-d">${P[3]}</div>${inPh.length ? `<div class="fl-ph-p">${inPh.map(p => { const c = flCtx(p).ctx, a = c.age; return `<div class="fl-ph-r"><span>${esc(p.plot_name)}</span><span>${c.pre ? `<b>รื้อตอ</b> <small>(ตัดมา ${a} วัน)</small>` : a < 0 ? `<b>อีก ${-a} วันปลูก</b>` : a < 30 ? `<b>${a} วัน</b>` : `<b>${Math.floor(a / 30)} เดือน ${a % 30} วัน</b> <small>(${a} วัน)</small>`}</span></div>`; }).join('')}</div>` : ''}` : `<div class="fl-ph-d">${idx.length} ขั้น · แตะดู</div>`}</div>`;
        sg.items.forEach(it => {
          if (it.length === 2) { if (open) h += flLanesHtml(steps, it[0], it[1], plots); return; }
          const i = it[0], s = steps[i]; if (s.k !== 'note') no++;
          if (!open) return;
          h += flEdit === i ? flEditHtml() : flStepHtml(s, i, s.k === 'note' ? '!' : no, plots);
        });
      });
      if (flEdit === steps.length) h += flEditHtml();
      h += `${flEdit < 0 ? `<button type="button" class="btn btn-outline-success w-100 mt-3 fw-bold" onclick="flStartEdit(${steps.length})">＋ เพิ่มขั้นตอน</button>` : ''}
        <div class="srow-s mt-3">ร่างจากวิธีที่คุณเล่า + เล่มทางการ (สอน., กรมส่งเสริมฯ) แก้ได้ทุกขั้น · ระยะอ้อย: ทรูปลูกปัญญา, กรมส่งเสริมการเกษตร 2564, KBS · <a href="#" onclick="event.preventDefault();flReset()">กลับไปใช้ร่างเริ่มต้น</a></div>`;
      B.innerHTML = h;
    }
    function flSkipNew() { let s = []; try { s = JSON.parse(lsGet('raioy_flskip') || '[]'); } catch (e) {} flDef(flKey).forEach(d => { const k = flKey + d.id + (d.rev || ''); if (!s.includes(k)) s.push(k); }); lsSet('raioy_flskip', JSON.stringify(s)); flRender(); }
    function flLanesHtml(steps, i, j, plots) {
      const q = steps.find(x => x.id === steps[i].w.a), opts = q ? q.o : [], run = [];
      for (let k = i; k < j; k++) run.push(k);
      const vs = opts.map(o => o.v).filter(v => run.some(k => flWv(steps[k]).includes(v)));
      run.forEach(k => flWv(steps[k]).forEach(v => { if (!vs.includes(v)) vs.push(v); }));
      const cols = vs.map(v => `<div class="fl-lane"><div class="fl-lp">${esc((opts.find(o => o.v === v) || {}).l || v)}</div>${run.filter(k => flWv(steps[k]).includes(v)).map(k => {
        const s = steps[k], X = flSum(s, plots.filter(p => { const a = q && flowAns_(q, flCtx(p).ctx); return a && a.v === v; })); // นับเฉพาะแปลงที่ตอบทางนี้
        return `<div class="fl-mini${X.due ? ' due' : ''}${flOpen === k || flEdit === k ? ' on' : ''}" onclick="flOpen=flOpen===${k}?-1:${k};flEdit=-1;flRender()"><div class="fl-mn">${esc(s.n)}</div><div class="fl-w">${flWin(s)}</div>${X.pill ? `<div class="mt-1">${X.pill}</div>` : ''}</div>`;
      }).join('')}</div>`).join('');
      let h = `<div class="fl-lanes">${cols}</div><div class="fl-merge">รวมกลับเส้นเดียว ↓</div>`;
      const k = run.includes(flEdit) ? flEdit : run.includes(flOpen) ? flOpen : -1;
      if (k >= 0) h += flEdit === k ? flEditHtml() : flStepHtml(steps[k], k, '↳', plots);
      return h;
    }
    // อุ้มร่อง: ค้างกี่ไร่ ≈ กี่วันรถ (14 พ.ย. 69 จากประวัติ: รถไถเล็กอุ้มร่องได้ ~12 ไร่/วัน)
    const FL_RIDE = 12;
    function flRideHtml(s, X) {
      if (!/อุ้มร่อง/.test(s.n) || !X.due) return '';
      const P = X.R.filter(x => x.r.st === 'due').map(x => x.p), rai = P.reduce((a, p) => a + num(p.area_rai), 0);
      if (!rai) return '';
      const d = Math.ceil(rai / FL_RIDE), late = Math.min(...P.map(p => Math.max(0, s.t - flCtx(p).ctx.age)));
      return `<div class="fl-ride">ค้าง ${P.length} แปลง ${baht(rai)} ไร่ ≈ <b>${d} วันรถ</b> <small>(วันละ ${FL_RIDE} ไร่)</small>${late < d ? ` · <b class="o">เหลือเวลา ${late} วัน ไม่ทันถ้าไม่เริ่ม</b>` : ''}</div>`;
    }
    function flStepHtml(s, i, badge, plots) {
      const X = flSum(s, plots), R = X.R, open = flOpen === i;
      const cls = `fl-step${s.k === 'note' ? ' note' : ''}${s.k === 'ask' ? ' ask' : ''}${X.due ? ' due' : ''}${open ? ' open' : ''}`;
      const head = `<div class="fl-num">${badge}</div><div class="fl-rh"><div class="fl-n">${esc(s.n)}${flKTag(s)}</div>${flWin(s) ? `<div class="fl-w">${flWin(s)}</div>` : ''}${flRideHtml(s, X)}</div>${X.pill}`;
      if (!open) return `<div class="${cls}" onclick="flOpen=${i};flEdit=-1;flRender()">${head}</div>`;
      const brDue = R.filter(x => x.r.br && x.r.br.st === 'due');
      let extra = '';
      if (s.tool) extra += `<div class="fl-w">🔧 ${esc(s.tool)}</div>`;
      if ((s.g || []).includes('ฉีดยา')) extra += flChemHtml(s, R);
      if (s.k === 'repeat') extra += `<div class="fl-w">ซ้ำได้ ${s.max || 2} ครั้ง${s.cond ? ' · ซ้ำเมื่อ' + esc(s.cond) : ''}</div>`;
      if (s.k === 'ask') extra += `<div class="fl-q">❓ ${esc(s.q || s.n)}</div><div class="fl-w">${s.o.map(o => o.go === 'next' ? esc(o.l) : `${esc(o.l)} → ${FL_GO[o.go] || o.go}`).join(' · ')}</div>`;
      if (s.k === 'branch' && s.b) extra += `<div class="fl-br">ถ้า <b>${esc(s.b.c)}</b> → ${esc(s.b.n)} ภายใน ${s.b.w || 7} วัน แล้วกลับเส้นหลัก${brDue.length ? `<br><b style="color:#B4630B">ถึงคิว: ${brDue.map(x => esc(x.p.plot_name)).join(', ')}</b>` : ''}</div>`;
      if (s.k === 'note' && s.g.length) { const tot = R.reduce((a, x) => a + x.r.n, 0); extra += `<div class="fl-prog">ฤดูนี้รวม <b>${tot} วัน</b> ที่บันทึก · เฉลี่ย ${plots.length ? (tot / plots.length).toFixed(1) : 0} วัน/แปลง</div>`; }
      const col = { done: '#1F7A45', due: '#B4630B', wait: '#6B736E', none: '#9AA19C', nolog: '#8A7A55', skip: '#9AA19C', hold: '#9AA19C', ask: '#6B2E86', ans: '#1F2A24', note: '#1F2A24' };
      const btn = (pid, v, l, on) => `<button type="button" class="fl-ab${on ? ' on' : ''}" onclick="flAnswer('${qa(pid)}','${qa(s.id)}','${qa(v)}')">${esc(l)}</button>`;
      const acts = x => {
        const r = x.r, pid = x.p.plot_id, raw = flAnsRaw(pid)[s.id];
        if (s.k === 'ask' && r.st !== 'hold' && r.st !== 'skip' || s.k === 'ask' && r.o) return s.o.map(o => btn(pid, r.a && r.a.v === o.v ? '' : o.v, o.l, r.a && r.a.v === o.v)).join('');
        if (s.k === 'repeat' && r.n && r.n < (s.max || 2)) return r.again ? btn(pid, '', 'ไม่ต้องแล้ว') : btn(pid, 'again', `ต้องทำครั้งที่ ${r.n + 1}`);
        if (s.k === 'branch' && s.b && r.st !== 'skip' && r.st !== 'hold' && r.st !== 'wait') return raw && raw.v === 'yes' ? btn(pid, '', 'ยกเลิก: ' + s.b.c, true) : r.br ? '' : btn(pid, 'yes', s.b.c);
        return '';
      };
      // บันทึกที่แอปจับผิดขั้น → ย้ายไปนับเป็นขั้นอื่น (เช่น "ฝังปุ๋ย" 25 เม.ย. ที่จริงคือ ล้มหลังร่อง)
      const mv = x => {
        const r = x.r, pid = x.p.plot_id, ov = flAnsRaw(pid)['h:' + s.id], c = flCtx(x.p);
        if (ov && ov.v === 'not') return `<button type="button" class="fl-ab" onclick="flAnswer('${qa(pid)}','h:${qa(s.id)}','')">นับบันทึกเดิมกลับเป็นขั้นนี้</button>`;
        if (r.st !== 'done' || r.at == null || !c) return '';
        const d = flAt(c.i.start, r.at);
        if (flMv !== pid + '|' + s.id) return `<button type="button" class="fl-ab fl-ab-q" onclick="flMv='${qa(pid + '|' + s.id)}';flRender()">ไม่ใช่งานนี้?</button>`;
        return `<div class="srow-s w-100 text-end">บันทึก ${thDate(d)} คืองานขั้นไหน</div>${flGet(flKey).filter(t => t.k !== 'note' && t.id !== s.id).map(t => `<button type="button" class="fl-ab" onclick="flMoveHit('${qa(pid)}','${qa(s.id)}','${qa(t.id)}','${d}')">${esc(t.n)}</button>`).join('')}<button type="button" class="fl-ab fl-ab-q" onclick="flMv='';flRender()">ยกเลิก</button>`;
      };
      return `<div class="${cls}"><div class="fl-hd" onclick="flOpen=-1;flRender()">${head}</div>
        <div class="fl-body">${extra}${s.note ? `<div class="fl-note">${esc(s.note)}</div>` : ''}
        ${R.map(x => { const a = acts(x) + mv(x); return `<div class="fl-pl"><span>${esc(x.p.plot_name)}</span><span style="color:${col[x.r.st]};font-weight:${x.r.st === 'due' || x.r.st === 'ask' || x.r.now ? 700 : 500};text-align:right">${esc(x.r.txt)}</span></div>${a ? `<div class="fl-abs">${a}</div>` : ''}`; }).join('')}
        <div class="d-flex gap-2 mt-2"><button type="button" class="btn btn-sm btn-success fw-bold flex-fill" onclick="flStartEdit(${i})">แก้ขั้นนี้</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" ${i ? '' : 'disabled'} onclick="flMove(${i},-1)">↑</button>
          <button type="button" class="btn btn-sm btn-outline-secondary" ${i < flGet(flKey).length - 1 ? '' : 'disabled'} onclick="flMove(${i},1)">↓</button>
          <button type="button" class="btn btn-sm btn-outline-danger" onclick="flDel(${i})">ลบ</button></div></div></div>`;
    }
    // ขั้นฉีดยา → สูตรของไร่จาก chems.json + ปุ่มคลังยา / บันทึกฉีดยาแปลงที่ถึงคิว
    function flChemId(s) { return flKey === 'อ้อยตอ' ? 'ratoon' : /รอบ\s*2/.test(s.n) ? 'new2' : 'new1'; }
    function flChemHtml(s, R) {
      if (!chemLib) { chemLoad(flRender); return ''; }
      const fid = flChemId(s), f = chemFmList().find(x => x.id === fid); if (!f) return '';
      const due = R.filter(x => x.r.st === 'due').map(x => x.p.plot_id);
      const rows = chemFmItems(f).map(c => { const it = chemInv(c), pt = it ? num(it.per_tank) : 0; return `<div class="fl-chem-r"><span>${esc(c.name)}</span><b>${pt ? `${baht(pt)} ${esc(it.unit)}` : '<span class="chem-miss">ยังไม่ใส่อัตรา</span>'}</b></div>`; }).join('');
      return `<div class="fl-chem"><div class="fl-chem-t">🧪 สูตรของไร่ · ต่อถัง ${chemLib.tankL} ลิตร</div><div class="fl-chem-n">${esc(f.t)}</div>${rows}
        <div class="fl-chem-b"><button type="button" onclick="openChemLib('${fid}')">ดูคลังยา</button>${due.length ? `<button type="button" class="p" onclick="flChemAct('${fid}','${due.map(qa).join(',')}')">บันทึกฉีดยา ${due.length} แปลงถึงคิว</button>` : ''}</div></div>`;
    }
    function flChemAct(fid, ids) {
      const a = ids.split(',').filter(Boolean), names = a.map(id => (gData.plots.find(p => p.plot_id === id) || {}).plot_name || id);
      openAct(a.join(','), a.length > 1 ? `${a.length} แปลง (${names.join(', ')})` : names[0], 'new'); selGrp('ฉีดยา'); chemPick(fid);
    }
    function flStartEdit(i) {
      const s = flGet(flKey)[i];
      flDraft = s ? JSON.parse(JSON.stringify(s)) : { n: '', k: 'once', f: 0, t: 14, g: [], m: '', tool: '', note: '', o: [] };
      flDraft.b = flDraft.b || { c: '', n: '', w: 7, g: [], m: '', cm: '' };
      if (!flDraft.o.length) flDraft.o = [{ v: 'yes', l: 'ใช่', go: 'do' }, { v: 'no', l: 'ไม่', go: 'skip' }];
      flEdit = i; flOpen = -1; flAdv = false; flRender();
    }
    // ประโยคสรุปขั้นที่กำลังแก้ ให้อ่านแล้วเข้าใจว่าแอปจะทำอะไร
    function flSentence(d) {
      const b = flBase(), w = n => num(n) < 0 ? `${-num(n)} วันก่อน${b}` : `วันที่ ${num(n)} หลัง${b}`;
      const when = num(d.f) === num(d.t) ? w(d.f) : `${w(d.f)} ถึง ${w(d.t)}`;
      if (d.k === 'note') return 'ข้อความเตือนความจำในผัง ไม่ขึ้นถึงคิว';
      let t = `ขึ้น "ถึงคิว" ${when} ถ้ายังไม่มีบันทึกงานนี้`;
      if (d.k === 'repeat') t += ` · ทำแล้วถ้า${d.cond || 'จำเป็น'} กด "ต้องทำซ้ำ" ที่แปลงนั้น (ได้ถึง ${d.max || 2} ครั้ง)`;
      if (d.k === 'branch') t += ` · ถ้า${d.b.c || '…'} ขึ้นงาน "${d.b.n || '…'}" ภายใน ${d.b.w || 7} วัน`;
      if (d.k === 'ask') t = `${when} แอปถาม "${d.q || '…'}" ในหน้าแรก · ${d.o.map(o => `ตอบ ${o.l || '…'} = ${FL_GO[o.go] || o.go}`).join(' · ')}`;
      return t;
    }
    function flEditHtml() {
      const d = flDraft, b = flBase(), steps = flGet(flKey);
      const row = (lb, path, ph, ty) => `<label class="fl-row"><span>${lb}</span><input ${ty ? `type="${ty}" inputmode="numeric"` : ''} placeholder="${esc(ph || '')}" value="${esc(path.split('.').reduce((o, k) => o == null ? '' : o[k], d) ?? '')}" oninput="flSet('${path}',this.value)"></label>`;
      const chips = (path, sel) => `<div class="ch-chips mb-2">${FL_G.map(g => `<button type="button" class="ch-chip${sel.includes(g[0]) ? ' on' : ''}" onclick="flTogG('${path}','${g[0]}')">${g[1]}</button>`).join('')}</div>`;
      const asks = steps.filter((s, k) => s.k === 'ask' && k !== flEdit && s.o.length);
      const sec = t => `<div class="fl-sec">${t}</div>`;
      let h = `<div class="fl-step edit" onclick="event.stopPropagation()">
        <div class="fw-bold mb-2" style="font-size:17px">${steps[flEdit] ? 'แก้ขั้น: ' + esc(steps[flEdit].n) : 'ขั้นตอนใหม่'}</div>
        <div class="fl-sum" id="fl-sum">${esc(flSentence(d))}</div>
        <div class="fl-rows">${row('ชื่อขั้น', 'n', 'เช่น ถากหญ้า')}${d.k !== 'note' ? `<div class="fl-row"><span>ช่วงวัน (หลัง${b})</span><span class="fl-rng"><input type="number" inputmode="numeric" value="${esc(d.f)}" oninput="flSet('f',this.value)">ถึง<input type="number" inputmode="numeric" value="${esc(d.t)}" oninput="flSet('t',this.value)"></span></div>` : ''}</div>
        ${d.k !== 'note' ? `<div class="srow-s mt-1">ติดลบ = ก่อน${b} เช่น -14 ถึง -1</div>` : ''}
        ${sec('ชนิดขั้น')}<div class="fl-kseg">${FL_K.map(k => `<button type="button" class="${d.k === k[0] ? 'on' : ''}" onclick="flDraft.k='${k[0]}';flRender()">${k[1]}</button>`).join('')}</div>
        <div class="srow-s mb-2">${FL_K.find(k => k[0] === d.k)[2]}</div>`;
      if (d.k === 'repeat') h += `<div class="fl-rows mb-2">${row('ทำได้สูงสุด (ครั้ง)', 'max', '2', 'number')}${row('ทำซ้ำเมื่อ', 'cond', 'เช่น ช่องว่างเกิน 75 ซม.')}</div>`;
      if (d.k === 'branch') h += `<div class="fl-rows fl-rows-br mb-2">${row('ถ้า', 'b.c', 'เช่น ฝนหนัก น้ำขัง')}${row('ทำงาน', 'b.n', 'เช่น ขุดร่องระบายน้ำ')}${row('ภายใน (วัน)', 'b.w', '7', 'number')}</div>`;
      if (d.k === 'ask') {
        const gos = flCutOnly(d) ? ['ratoon', 'replant'] : ['do', 'skip', 'next'];
        h += `<div class="fl-rows fl-rows-ask mb-2">${row('คำถาม', 'q', 'เช่น ดินแข็งแน่นไหม?')}</div>
          ${d.o.map((o, k) => `<div class="fl-rows fl-rows-ask mb-1">${row(`ตอบได้ ${k + 1}`, `o.${k}.l`, 'เช่น แข็ง')}</div>
          <div class="ch-chips mb-2"><span class="srow-s" style="align-self:center">แล้ว</span>${gos.map(g => `<button type="button" class="ch-chip${o.go === g ? ' on' : ''}" onclick="flDraft.o[${k}].go='${g}';flRender()">${FL_GO[g]}</button>`).join('')}</div>`).join('')}
          ${!flCutOnly(d) ? `<button type="button" class="btn btn-sm btn-outline-secondary mb-2" onclick="flDraft.o.push({v:'o'+Date.now().toString(36),l:'',go:'next'});flRender()">+ คำตอบ</button>` : ''}`;
      }
      h += `<div class="fl-rows mb-2">${row('หมายเหตุ', 'note', 'เช่น ถ้าดินแข็งแน่น')}</div>
        <button type="button" class="fl-advb" onclick="flAdv=!flAdv;flRender()">ตั้งค่าเพิ่ม (แอปดูจากบันทึกยังไง) ${flAdv ? '▴' : '▾'}</button>`;
      if (flAdv) {
        if (d.k !== 'note') h += `${sec('นับว่าทำแล้ว เมื่อมีบันทึกกลุ่ม')}${chips('g', d.g)}<div class="fl-rows mb-1">${row('ที่มีคำว่า', 'm', 'คั่นด้วย , ว่าง = ทุกงานในกลุ่ม')}</div>
          <div class="srow-s mb-2">ไม่เลือกกลุ่มแต่ใส่คำ = ดูทุกกลุ่ม (เช่น งานรถจ้าง)</div>`;
        if (d.k === 'repeat') h += `<div class="fl-rows mb-2">${row('ห่างจากครั้งก่อนไม่เกิน (วัน)', 'gap', '14', 'number')}</div>`;
        if (d.k === 'branch') h += `${sec('งานกิ่ง นับจากบันทึก')}${chips('b.g', d.b.g || [])}<div class="fl-rows mb-2">${row('ที่มีคำว่า', 'b.m', 'เช่น ระบาย,ขุดร่อง')}${row('บันทึกมีคำนี้ = เข้าเงื่อนไขเอง', 'b.cm', 'เช่น น้ำขัง')}</div>`;
        if (d.k === 'ask') h += `${sec('เดาคำตอบจากบันทึก')}<div class="fl-rows mb-2">${d.o.map((o, k) => row(`"${esc(o.l || 'ตอบ ' + (k + 1))}" ถ้าบันทึกมีคำ`, `o.${k}.m`, 'ไม่ใส่ก็ได้')).join('')}</div>`;
        if (asks.length && d.k !== 'ask') {
          const cur = d.w && d.w.a ? d.w.a : '', cv = flWv(d);
          h += `${sec('ทำเฉพาะแปลงที่ตอบ')}<div class="ch-chips mb-2"><button type="button" class="ch-chip${cur ? '' : ' on'}" onclick="flDraft.w=null;flRender()">ทุกแปลง</button>${asks.map(s => s.o.map(o => `<button type="button" class="ch-chip${cur === s.id && cv.includes(o.v) ? ' on' : ''}" onclick="flTogW('${qa(s.id)}','${qa(o.v)}')">${esc((s.q || s.n).replace(/[?？]$/, ''))}: ${esc(o.l)}</button>`).join('')).join('')}</div>`;
        }
        h += `<div class="fl-rows mb-2">${row('เครื่องมือ / รถ', 'tool', 'เช่น ริปเปอร์ 2 ขา, รถจ้าง')}</div>`;
      }
      h += `<div class="d-flex gap-2 mt-2"><button type="button" class="btn btn-outline-secondary flex-fill" onclick="flEdit=-1;flRender()">ยกเลิก</button><button type="button" class="btn btn-success fw-bold flex-fill" onclick="flSaveEdit()">บันทึก</button></div></div>`;
      return h;
    }
    function flTogW(a, v) { const d = flDraft, cv = d.w && d.w.a === a ? flWv(d) : [], n = cv.includes(v) ? cv.filter(x => x !== v) : cv.concat(v); d.w = n.length ? { a, v: n.join(',') } : null; flRender(); }
    function flSet(path, v) { const ks = path.split('.'); let o = flDraft; ks.slice(0, -1).forEach(k => { o = o[k]; }); o[ks[ks.length - 1]] = v; const e = $('fl-sum'); if (e) e.textContent = flSentence(flDraft); }
    function flTogG(path, g) { const ks = path.split('.'); let o = flDraft; ks.slice(0, -1).forEach(k => { o = o[k]; }); const k = ks[ks.length - 1], a = o[k] || []; o[k] = a.includes(g) ? a.filter(x => x !== g) : a.concat(g); flRender(); }
    function flSaveEdit() {
      const d = flDraft; d.n = String(d.n || '').trim(); if (!d.n) return alert('ใส่ชื่อขั้นตอน');
      d.f = Math.round(num(d.f)); d.t = Math.round(num(d.t)); if (d.k !== 'note' && d.t < d.f) [d.f, d.t] = [d.t, d.f];
      ['m', 'tool', 'note', 'q', 'cond'].forEach(k => { d[k] = String(d[k] || '').trim(); });
      if (d.k === 'repeat') { d.max = Math.max(2, Math.round(num(d.max)) || 2); d.gap = Math.round(num(d.gap)) || 14; } else { delete d.max; delete d.gap; delete d.cond; }
      if (d.k === 'branch') { ['c', 'n', 'm', 'cm'].forEach(k => { d.b[k] = String(d.b[k] || '').trim(); }); d.b.w = Math.round(num(d.b.w)) || 7; if (!d.b.c || !d.b.n) return alert('ใส่เงื่อนไข "ถ้า" และงานของกิ่ง'); } else delete d.b;
      if (d.k === 'ask') { if (!d.q) return alert('ใส่คำถาม'); d.o.forEach((o, k) => { o.l = String(o.l || '').trim() || 'ตัวเลือก ' + (k + 1); o.m = String(o.m || '').trim(); o.v = o.v || 'o' + k; }); } else d.o = [];
      if (d.k === 'ask' || (d.w && !d.w.a)) delete d.w;
      if (!d.id) d.id = 'u' + Date.now().toString(36);
      const a = flGet(flKey); a[flEdit] = d; flOpen = flEdit; flEdit = -1; flPersist();
    }
    function flMove(i, dir) { const a = flGet(flKey), j = i + dir; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; flOpen = j; flPersist(); }
    function flDel(i) { const a = flGet(flKey); if (!confirm(`ลบขั้น "${a[i].n}"?`)) return; a.splice(i, 1); flOpen = -1; flPersist(); }
    function flReset() { if (!confirm(`ใช้ร่างเริ่มต้นของ${flKey}แทนที่แก้ไว้?`)) return; flSteps[flKey] = null; flSteps[flKey] = flowNorm_(flDef(flKey)); flOpen = -1; flPersist(); }
    function flPersist() {
      const key = flKey, js = JSON.stringify(flGet(key));
      gData.flows = (gData.flows || []).filter(x => x.key !== key).concat({ key, data: js }); flSteps[key] = null; flGet(key);
      flRender();
      call('saveFlow', [key, js], d => { gData.flows = d.flows; flSteps[key] = null; saveCache(gData); if (curTab === 'all') render(); });
    }
    // การ์ดหน้าแรก: คำถามรายแปลงที่รอตอบ (การ์ดเดียว จัดกลุ่มตามคำถาม)
    // คำตอบฤดูก่อน (หมดอายุแล้ว) ไว้ให้ดูตอนถามใหม่
    function flPrevAns(p, s) { const a = flAnsRaw(p.plot_id)[s.id], o = a && (s.o || []).find(x => x.v === a.v); return o ? `<br><small style="color:#6B736E">ครั้งก่อน: ${esc(o.l)}</small>` : ''; }
    function flAskHtml() {
      const G = {};
      gData.plots.forEach(p => { let q = []; try { q = flAsks(p); } catch (e) {} q.forEach(x => { const k = flCtx(p).i.type + '|' + x.s.id; (G[k] = G[k] || { s: x.s, type: flCtx(p).i.type, ps: [] }).ps.push(p); }); });
      const L = Object.values(G); if (!L.length) return '';
      return L.map(g => `<div class="td-card"><div class="td-4l"><div class="td-4l-k">ถามรายแปลง · ใช้เลือกขั้นตอนต่อไป</div>
        <div class="td-4l-h" style="color:var(--td-purple)">${esc(g.s.q || g.s.n)}</div><div class="td-4l-n">${esc(g.s.n)} · ${esc(g.type)} · ตอบแล้วแก้ได้ในเมนูแปลง › ขั้นตอน</div></div>
        ${g.ps.map(p => `<div class="td-ask-row"><span class="td-ask-name">${esc(p.plot_name)}${flPrevAns(p, g.s)}</span><span class="td-ask-btns">${g.s.o.map(o => `<button type="button" class="td-btn-pill" onclick="flAnswer('${qa(p.plot_id)}','${qa(g.s.id)}','${qa(o.v)}')">${esc(o.l)}</button>`).join('')}</span></div>`).join('')}</div>`).join(''); // แบบ A (Gemini)
    }
    // ================= ราคาน้ำตาลโลก → คาดราคาอ้อยขั้นต้น =================
    // จุดแต่ละฤดู อ่านจากกราฟที่ผู้ใช้ส่งมา (2 พ.ย. 69) [ฤดู, น้ำตาล ¢/ปอนด์, ราคาอ้อยขั้นต้น บาท/ตัน] — แก้เป็นตัวเลขจริงได้ที่นี่
    const SUGAR_SEASONS = [['61/62', 12.55, 700], ['62/63', 13.25, 750], ['63/64', 16.0, 920], ['64/65', 20.05, 1070],
      ['65/66', 20.15, 1080], ['66/67', 27.35, 1420], ['67/68', 21.8, 1160], ['68/69', 15.2, 890], ['69/70', 20.47, 1100]];
    const CANE_ANNOUNCED = { season: '69/70', date: '3 ธ.ค. 69', base: 1100, ccsStep: 66, estNation: 1222.54, estZone4: 1176.82, ccsAvg: 12.61, zone4Ccs: 11.43 };
    const caneByCcs = c => Math.round((CANE_ANNOUNCED.base + (num(c) - 10) * CANE_ANNOUNCED.ccsStep) * 100) / 100;
    const SUGAR_TTL = 60 * 60000;
    let sugar = null, sugarLoading = false, sugarErr = '', sugarErrAt = 0, caneCcsVal = 12;
    try { sugar = JSON.parse(lsGet('raioy_sugar') || 'null'); } catch (e) { sugar = null; }
    // เส้นตรง least squares: อ้อย = a × น้ำตาล + b
    const sugarFit = (() => {
      const n = SUGAR_SEASONS.length, xs = SUGAR_SEASONS.map(r => r[1]), ys = SUGAR_SEASONS.map(r => r[2]);
      const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
      let sxy = 0, sxx = 0, syy = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; });
      const a = sxy / sxx; return { a, b: my - a * mx, r2: sxy * sxy / (sxx * syy) };
    })();
    const canePrice = c => Math.round((sugarFit.a * c + sugarFit.b) / 10) * 10;

    function sugarLoad(force) {
      if (sugarLoading || (!force && sugar && Date.now() - sugar.got < SUGAR_TTL) || (!force && sugarErr && Date.now() - sugarErrAt < 120000)) return;
      sugarLoading = true; sugarErr = '';
      callApi('getSugar', [!!force]).then(d => {
        if (!d || !d.price) throw new Error('ไม่มีราคา');
        sugar = Object.assign(d, { got: Date.now() }); lsSet('raioy_sugar', JSON.stringify(sugar));
      }).catch(e => { sugarErr = e.message || 'โหลดไม่ได้'; sugarErrAt = Date.now(); })
        .finally(() => { sugarLoading = false; if (curTab === 'urgent') render(); if ($('wxModal').classList.contains('show') && wxTop === 'sugar') sugarRender(); });
    }

    const SUGAR_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg>';
    function sugarStripHtml() {
      sugarLoad();
      const annLine = `ราคาอ้อยขั้นต้น ${CANE_ANNOUNCED.season}: ${CANE_ANNOUNCED.base.toLocaleString()} บ./ตัน (10 CCS · ขึ้น/ลง ±${CANE_ANNOUNCED.ccsStep} บ./CCS)`;
      if (!sugar) {
        const body = sgInline ? `<div class="td-wx-detail"><div class="td-4l" style="padding:0"><div class="td-4l-k">ประกาศ กอน. (${CANE_ANNOUNCED.date})</div>
          <div class="td-4l-b"><b>${annLine}</b></div><div class="td-4l-n">${sugarErr ? 'ยังโหลดราคาน้ำตาลโลกไม่ได้' : 'กำลังโหลดราคาน้ำตาลโลก…'}</div></div>
          <button type="button" class="td-btn-out td-wx-more" onclick="openSugar()">คำนวณ CCS · กราฟ ›</button></div>` : '';
        return tdaStrip('sgInline=!sgInline;render()', TDA_IC.sugar, 'ราคาน้ำตาลโลก · คาดอ้อย', sugarErr ? `โหลดไม่ได้ · ${annLine}` : annLine, '', body);
      }
      const up = sugar.chg >= 0, cp = canePrice(sugar.price).toLocaleString();
      const body = sgInline ? `<div class="td-wx-detail"><div class="td-4l" style="padding:0"><div class="td-4l-k">ICE Sugar No.11 (ตลาดโลก)</div>
        <div class="td-4l-h ${up ? 'ok' : 'warn'}">${sugar.price} ¢/ปอนด์ (${up ? '+' : ''}${num(sugar.chg).toFixed(2)} · ${up ? '+' : ''}${sugar.pct}%)</div>
        <div class="td-4l-b">คาดราคาอ้อยขั้นต้น <b>≈ ${cp} บาท/ตัน</b></div>
        <div class="td-4l-b"><b>${annLine}</b></div>
        <div class="td-4l-n">คิดจากราคาน้ำตาลวันนี้ · ราคาจริงใช้ราคาช่วงกำหนดราคา (ค่าประมาณ)</div></div>
        <button type="button" class="td-btn-out td-wx-more" onclick="openSugar()">กราฟ · ย้อนหลัง ›</button></div>` : '';
      return tdaStrip('sgInline=!sgInline;render()', TDA_IC.sugar, 'ราคาน้ำตาลโลก · คาดอ้อย', `${sugar.price} ¢/lb · คาด ≈ ${cp} บ./ตัน`, `<span class="${up ? 'sg-up' : 'sg-dn'}">${up ? '+' : ''}${num(sugar.chg).toFixed(2)}</span>`, body);
    }
    // ก้อน 13: อากาศ + น้ำตาล อยู่หน้าเดียว (wxModal) สลับด้วยแถบบน
    var wxTop = 'wx';
    function wxTopSet(t) {
      wxTop = t; $('wxTitle').innerText = t === 'wx' ? 'พยากรณ์อากาศ' : 'ราคาน้ำตาล → อ้อย';
      $('wxTopSeg').innerHTML = [['wx', 'พยากรณ์อากาศ'], ['sugar', 'ราคาน้ำตาล → อ้อย']].map(([k, l]) => `<button type="button" class="seg-btn${wxTop === k ? ' active' : ''}" onclick="${k === 'wx' ? "wxTop='wx';wxRender()" : 'openSugar(1)'};$('wx-body').scrollTop=0">${l}</button>`).join('');
      $('wx-in').style.display = t === 'wx' ? '' : 'none'; $('sugar-body').style.display = t === 'sugar' ? '' : 'none';
    }
    function openSugar(inPage) { wxTopSet('sugar'); sugarRender(); if (!inPage) showM('wxModal'); sugarLoad(); if (!wxData && wxLocs().length) try { wxRender(); wxLoad(); } catch (e) {} }

    // กราฟจุด: แกน x = น้ำตาล ¢/ปอนด์, แกน y = ราคาอ้อย บาท/ตัน, เส้นแนวโน้ม + จุด "ตอนนี้"
    function sugarScatterSvg(now) {
      const W = 358, H = 250, L = 44, R = 10, T = 12, B = 34;
      const xMin = 10, xMax = 30, yMin = 600, yMax = 1500;
      const X = v => L + (v - xMin) / (xMax - xMin) * (W - L - R), Y = v => T + (yMax - v) / (yMax - yMin) * (H - T - B);
      let g = '';
      for (let x = 10; x <= 30; x += 5) g += `<line x1="${X(x)}" y1="${T}" x2="${X(x)}" y2="${H - B}" stroke="#EEF1EF"/><text x="${X(x)}" y="${H - B + 14}" font-size="10.5" fill="#5B635E" text-anchor="middle">${x}</text>`;
      for (let y = 600; y <= 1500; y += 300) g += `<line x1="${L}" y1="${Y(y)}" x2="${W - R}" y2="${Y(y)}" stroke="#EEF1EF"/><text x="${L - 5}" y="${Y(y) + 3.5}" font-size="10.5" fill="#5B635E" text-anchor="end">${y.toLocaleString()}</text>`;
      const f = sugarFit;
      g += `<line x1="${X(11)}" y1="${Y(f.a * 11 + f.b)}" x2="${X(29.5)}" y2="${Y(f.a * 29.5 + f.b)}" stroke="#C0392B" stroke-width="1.5" stroke-dasharray="5 4"/>`;
      // จุดที่อยู่ใกล้กันเลื่อนป้ายออกข้าง ไม่ให้ทับ
      const off = { '61/62': [-7, 4, 'end'], '62/63': [-7, -4, 'end'], '64/65': [-10, 22, 'end'], '65/66': [8, -6, 'start'], '68/69': [-7, -4, 'end'], '69/70': [-8, -10, 'end'] };
      SUGAR_SEASONS.forEach(([n, x, y]) => {
        const [dx, dy, an] = off[n] || [0, -9, 'middle'];
        g += `<circle cx="${X(x)}" cy="${Y(y)}" r="5" fill="#3B82C4"/><text x="${X(x) + dx}" y="${Y(y) + dy}" font-size="10.5" fill="#3E4742" text-anchor="${an}">${n}</text>`;
      });
      if (now) {
        const cy = canePrice(now);
        g += `<line x1="${X(now)}" y1="${H - B}" x2="${X(now)}" y2="${Y(cy)}" stroke="#E07B00" stroke-width="2"/><line x1="${L}" y1="${Y(cy)}" x2="${X(now)}" y2="${Y(cy)}" stroke="#E07B00" stroke-width="2"/>
          <circle cx="${X(now)}" cy="${Y(cy)}" r="7" fill="#E07B00" stroke="#fff" stroke-width="2"/>
          <text x="${X(now) + 10}" y="${Y(cy) + 22}" font-size="12" font-weight="700" fill="#A35400">ตอนนี้ ${now} ¢ → ~${cy.toLocaleString()}</text>`;
      }
      g += `<text x="${(L + W - R) / 2}" y="${H - 3}" font-size="11" fill="#3E4742" text-anchor="middle">ราคาน้ำตาลโลก (¢/ปอนด์)</text>`;
      return `<svg class="sg-chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="ราคาอ้อยขั้นต้นเทียบราคาน้ำตาลโลกแต่ละฤดู">${g}</svg>`;
    }
    // กราฟเส้นราคาน้ำตาล 1 ปี
    function sugarLineSvg(series) {
      if (!series || series.length < 2) return '';
      const W = 358, H = 150, L = 34, R = 8, T = 10, B = 22;
      const vs = series.map(p => p[1]), lo = Math.floor(Math.min(...vs)), hi = Math.ceil(Math.max(...vs));
      const X = i => L + i / (series.length - 1) * (W - L - R), Y = v => T + (hi - v) / Math.max(1, hi - lo) * (H - T - B);
      let g = '';
      for (let k = 0; k <= 3; k++) { const v = lo + (hi - lo) * k / 3; g += `<line x1="${L}" y1="${Y(v)}" x2="${W - R}" y2="${Y(v)}" stroke="#EEF1EF"/><text x="${L - 4}" y="${Y(v) + 3.5}" font-size="10" fill="#5B635E" text-anchor="end">${v.toFixed(1)}</text>`; }
      [0, Math.floor(series.length / 2), series.length - 1].forEach(i => { const [y, m] = series[i][0].split('-'); g += `<text x="${X(i)}" y="${H - 6}" font-size="10" fill="#5B635E" text-anchor="${i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}">${TH_MON[+m - 1]} ${String(+y + 543).slice(2)}</text>`; });
      g += `<polyline points="${series.map((p, i) => X(i).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="#1F5E3B" stroke-width="2" stroke-linejoin="round"/>`;
      const li = series.length - 1;
      g += `<circle cx="${X(li)}" cy="${Y(series[li][1])}" r="4" fill="#E07B00"/>`;
      return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="ราคาน้ำตาลโลกย้อนหลัง 1 ปี">${g}</svg>`;
    }
    function caneCcsUpdate(val) {
      caneCcsVal = num(val);
      const out = $('cane-ccs-out');
      if (out) out.textContent = String(val == null ? '' : val).trim() === '' ? '–' : caneByCcs(caneCcsVal).toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' บ./ตัน';
    }
    function sugarRender() {
      const B = $('sugar-body');
      const ccsList = [10, 11, 11.5, 12, 12.61, 13, 14];
      const annCard = `
        <div class="card-sec">
          <h6>ราคาอ้อยขั้นต้น ฤดู ${CANE_ANNOUNCED.season} (มติ กอน. ${CANE_ANNOUNCED.date} · รอ ครม.)</h6>
          <div class="d-flex justify-content-between align-items-baseline flex-wrap gap-2 mb-2">
            <div><span class="srow-s">ฐาน 10 CCS = </span><b style="font-size:20px;color:#1F5E3B">${CANE_ANNOUNCED.base.toLocaleString()} บ./ตัน</b></div>
            <div class="srow-s">ขึ้น/ลง <b style="color:#A35400">±${CANE_ANNOUNCED.ccsStep} บ./ตัน ต่อ 1 CCS</b></div>
          </div>
          <div class="d-flex align-items-center gap-2 mb-2">
            <input id="cane-ccs-in" type="text" inputmode="decimal" class="form-control" style="font-size:16px;min-height:44px;max-width:120px" value="${caneCcsVal}" aria-label="ค่า CCS" oninput="caneCcsUpdate(this.value)">
            <button type="button" class="btn btn-success" style="min-height:44px;white-space:nowrap" onclick="caneCcsUpdate($('cane-ccs-in').value)">คำนวณ</button>
            <div class="ms-auto text-end"><div class="srow-s">ราคาหน้าลาน</div><b id="cane-ccs-out" class="tabular" style="font-size:18px;color:#1F5E3B">${caneByCcs(caneCcsVal).toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} บ./ตัน</b></div>
          </div>
          <div class="d-flex flex-wrap gap-1 mb-2">${ccsList.map(c => `<button type="button" class="btn btn-sm btn-outline-secondary tabular" style="min-height:44px;min-width:44px" onclick="$('cane-ccs-in').value='${c}';caneCcsUpdate(${c})">${c}</button>`).join('')}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;margin-bottom:8px">${ccsList.map(c => `<div class="tabular" style="background:#F6F8F7;border-radius:8px;padding:6px 8px;font-size:13px"><div class="srow-s">${c} CCS</div><b>${caneByCcs(c).toLocaleString('th-TH', { maximumFractionDigits: 2 })} บ.</b></div>`).join('')}</div>
          <div class="srow-s">ประมาณการเขต 4 (สุพรรณบุรี) ${CANE_ANNOUNCED.estZone4.toLocaleString()} บ. (CCS ${CANE_ANNOUNCED.zone4Ccs}) · ทั่วประเทศ ${CANE_ANNOUNCED.estNation.toLocaleString()} บ. (CCS ${CANE_ANNOUNCED.ccsAvg})</div>
        </div>`;
      if (!sugar) {
        B.innerHTML = annCard + `<div class="card-sec"><div class="msub">${sugarErr ? 'โหลดราคาตลาดโลกไม่ได้ (' + esc(sugarErr) + ')' : 'กำลังโหลดราคาน้ำตาลโลก…'}</div>${sugarErr ? '<button class="btn btn-success w-100" onclick="sugarLoad(true)">ลองใหม่</button>' : ''}</div>`;
        return;
      }
      const up = sugar.chg >= 0, f = sugarFit, vs = (sugar.series || []).map(p => p[1]);
      B.innerHTML = annCard + `
        <div class="card-sec">
          <div class="d-flex justify-content-between align-items-start">
            <div><div class="srow-s">น้ำตาลโลก Sugar No.11 (สัญญาใกล้สุด)</div>
              <div class="sg-big">${sugar.price} <span style="font-size:15px;font-weight:600">¢/ปอนด์</span></div>
              <div class="${up ? 'sg-up' : 'sg-dn'}">${up ? '+' : ''}${sugar.chg} (${up ? '+' : ''}${sugar.pct}%)</div></div>
            <div class="text-end"><div class="srow-s">คาดราคาอ้อยขั้นต้น</div><div class="sg-big" style="color:#A35400">~${canePrice(sugar.price).toLocaleString()}</div><div class="srow-s">บาท/ตัน</div></div>
          </div>
          <div class="srow-s mt-1">ราคาตลาด ${esc(sugar.time)} น. · <button type="button" class="grp-all" onclick="sugarLoad(true)">${sugarLoading ? 'กำลังโหลด…' : 'รีเฟรช'}</button></div>
        </div>
        <div class="card-sec">
          <h6>ราคาอ้อยขั้นต้นแต่ละฤดู เทียบราคาน้ำตาล</h6>
          ${sugarScatterSvg(sugar.price)}
          <div class="srow-s">เส้นประ: อ้อย ≈ ${f.a.toFixed(1)} × น้ำตาล + ${Math.round(f.b)} บาท (R² ${f.r2.toFixed(2)}) · ทุก 1 ¢ ≈ ${Math.round(f.a)} บาท/ตัน</div>
        </div>
        ${vs.length ? `<div class="card-sec">
          <h6>ราคาน้ำตาล 1 ปีที่ผ่านมา</h6>
          ${sugarLineSvg(sugar.series)}
          <div class="srow-s">ต่ำสุด ${Math.min(...vs)} · สูงสุด ${Math.max(...vs)} ¢ → อ้อย ~${canePrice(Math.min(...vs)).toLocaleString()}–${canePrice(Math.max(...vs)).toLocaleString()} บาท/ตัน</div>
        </div>` : ''}
        <a class="btn btn-outline-success w-100 mb-2" href="https://www.tradingview.com/symbols/ICEUS-SB1!/" target="_blank" rel="noopener">เปิดกราฟใน TradingView</a>
        <div class="msub">เป็นการคาดคร่าว ๆ จากเส้นแนวโน้ม · ราคาอ้อยขั้นต้นจริงคิดจากราคาน้ำตาลเฉลี่ยทั้งฤดู ค่าเงินบาท และค่าความหวาน · จุดแต่ละฤดูอ่านจากกราฟที่ส่งมา (ปรับเป็นตัวเลขจริงได้)</div>`;
    }

    // หน้าฝนตก: จัดกลุ่มตามสถานที่ เหมือนหน้าเลือกแปลงในแท็บบันทึกงาน
    function rainListHtml() {
      const groups = [], idx = {};
      gData.plots.forEach(p => { const l = plotLoc(p.plot_name); if (!(l in idx)) { idx[l] = groups.length; groups.push({ l, ps: [] }); } groups[idx[l]].ps.push(p); });
      return groups.map((g, gi) => `<div class="srow-h d-flex justify-content-between align-items-baseline"><span>${esc(g.l)}</span>
          <button type="button" class="grp-all" onclick="rainGrp(${gi})">เลือกทั้งกลุ่ม</button></div>
        <div class="srow-box" data-rg="${gi}">${g.ps.map(p => `<label class="pk-row"><input type="checkbox" class="p-chk" value="${p.plot_id}" onchange="rainSync()">
          <span class="srow-l" style="flex:1"><span class="srow-n">${esc(p.plot_name)}</span>
          <span class="srow-s">${esc(p.area_rai)} ไร่ · ${esc(p.cane_type)}</span></span></label>`).join('')}</div>`).join('');
    }
    function rainSync() {
      const all = [...document.querySelectorAll('.p-chk')], n = all.filter(c => c.checked).length;
      all.forEach(c => c.closest('.pk-row').classList.toggle('on', c.checked));
      $('selAll').checked = n && n === all.length; $('rain_all_row').classList.toggle('on', $('selAll').checked);
      $('btnRain').innerText = n ? `บันทึกฝนตก ${n} แปลง` : 'บันทึกฝนตก';
    }
    function rainAll(on) { document.querySelectorAll('.p-chk').forEach(c => c.checked = on); rainSync(); }
    function rainGrp(gi) {
      const cs = [...document.querySelectorAll(`[data-rg="${gi}"] .p-chk`)], on = !cs.every(c => c.checked);
      cs.forEach(c => c.checked = on); rainSync();
    }

    // เปิดหน้าฝนตก (ids = ติ๊กแปลงให้ก่อน, iso = วันที่ฝนตก เช่น เมื่อวาน จากพยากรณ์)
    function openRain(ids, iso, note) {
      rainAll(false);
      (ids || []).forEach(id => { const c = document.querySelector(`.p-chk[value="${id}"]`); if (c) c.checked = true; });
      rainSync();
      $('rain_date').value = iso || todayISO(); setDateMax();
      rainNote = note || '';
      showM('rainModal');
    }
    let rainNote = '';
    function submitRain() {
      let ids = []; document.querySelectorAll('.p-chk:checked').forEach(c => ids.push(c.value));
      if (!ids.length) return alert('เลือกอย่างน้อย 1 แปลง');
      const iso = $('rain_date').value || todayISO();
      if (!checkDate(iso)) return;
      if (!confirm(`ลงฝนตก${iso === todayISO() ? 'วันนี้' : ' ' + isoToBE(iso)} ${ids.length} แปลง?`)) return;
      call('saveActivities', [{ plotIds: ids, activity_group: 'ฝนตก', activity_detail: 'น้ำฝนธรรมชาติ', operator: 'ธรรมชาติ', is_ongoing: false,
        custom_date: isoToBE(iso), remark: rainNote }],
        d => { hideModal('rainModal'); init(d); }, $('btnRain'));
    }
  
    // 23 พ.ย. 69: แตะช่องกรอกครึ่งล่างของหน้าต่าง → เลื่อนช่องขึ้นมากลางจอ ไม่ให้คีย์บอร์ดบัง (ไม่ยุ่งแถบแชต/ความสูงหน้าต่าง กฎ iOS 26)
    document.addEventListener('focusin', e => { const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.closest('.modal')) setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) {} }, 300); });
