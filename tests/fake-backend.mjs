// หลังบ้านจำลองสำหรับเทสต์ (แทน Apps Script + Google Sheet) — ไม่แตะข้อมูลไร่จริง
// เก็บข้อมูลในหน่วยความจำ และจดทุกคำขอไว้ใน calls ให้เทสต์ตรวจ
// พฤติกรรม saveActivities เลียนแบบ gas/Code.gs: ลงแถวละแปลง · ข้อมูลเดิมเป๊ะภายใน 10 นาที = ไม่ลงซ้ำ (saDup)

const pad = (n) => String(n).padStart(2, '0');
// วันที่แบบ พ.ศ. ตามเวลาไทยเสมอ (Apps Script จริงตั้งเขต Asia/Bangkok · เครื่อง GitHub ใช้ UTC ตี 0–7 ไทยวันจะเพี้ยน)
export const beDate = (ms = Date.now()) => {
  const d = new Date(ms + 7 * 3600e3);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear() + 543}`;
};
const daysAgo = (n) => beDate(Date.now() - n * 86400e3);
const PNG1_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='; // รูป 1×1 แทนรูปใน Drive

export function seedData() {
  return {
    version: 'test',
    today: beDate(),
    plots: [
      { plot_id: 'P01', plot_name: 'ทดสอบ หน้าบ้าน', area_rai: '12', cane_type: 'อ้อยตอ 1', cane_variety: 'ขอนแก่น 3', plant_date: daysAgo(200), last_water_date: daysAgo(10), status_note: '-', tags: '' },
      { plot_id: 'P02', plot_name: 'ทดสอบ หลังโรงเรือน', area_rai: '8', cane_type: 'อ้อยใหม่', cane_variety: 'LK92-11', plant_date: daysAgo(60), last_water_date: daysAgo(3), status_note: '-', tags: '' },
    ],
    activities: [],
    options: {
      ActivityGroup: ['ขึ้นน้ำ', 'ฉีดยา', 'ใส่ปุ๋ย', 'รถไถเตรียมดิน/บำรุง', 'ตัดอ้อย', 'อื่นๆ'],
      Worker: ['สมชาย', 'สมหญิง'],
      Tractor: ['รถไถ 1'],
      Pump: ['พญานาค หมายเลข 1'],
      Truck: ['สิบล้อคันที่ 1'],
      Chemical: ['Becano'],
    },
    assets: [{ asset_id: 'A1', category: 'Tractor', name: 'รถไถ 1', status: 'พร้อมใช้', issue_detail: '', parts_needed: '', battery_info: '', battery_date: '', updated_at: daysAgo(5) }],
    // บิลซ่อมรถไถ (log_id B..._A# = แถวประวัติรถที่มาจากบิล)
    assetLogs: [{ log_id: 'B100_A0', timestamp: daysAgo(5), asset_name: 'รถไถ 1', category: 'Tractor', event_type: '🔧 ซ่อม/อะไหล่', detail: 'ไส้กรองน้ำมัน', parts_or_battery: '', ref_plot: '' }],
    expenses: [{ bill_id: 'B100', timestamp: daysAgo(5), shop: 'ร้านทดสอบอะไหล่', photo_id: '', note: '', pay: '', item: 'ไส้กรองน้ำมัน', qty: '1', category: 'อะไหล่', amount: '350', stock_item: '', asset: 'รถไถ 1' }],
    inventory: [
      { item_id: 'CH_1', category: 'Chemical', name: 'Becano', note: 'บีคาโน', unit: 'ml', pack_size: '100', pack_name: 'ขวด', per_tank: '20', stock: '1000', reorder_point: '0', updated_at: beDate() },
    ],
    stockLogs: [], watches: [], rockPoints: [], rockLogs: [],
    lands: [], damages: [], pins: [], guards: [], reminders: [], notes: [], soilChecks: [], waterPlans: [],
    flows: [], flowDef: [], plotPhotos: [], yields: [], rainLog: [], pendNotes: [],
    settings: { hasToken: false },
  };
}

// setup(state) = ปรับข้อมูลตั้งต้นเฉพาะเคส (เช่น มีงานเดิมให้แก้)
export function createBackend(setup) {
  const state = seedData();
  if (setup) setup(state);
  const calls = [];
  const seen = new Map(); // กันลงซ้ำ: payload เดิม → เวลา
  let seq = 0;

  const r3 = (n) => Math.round(n * 1000) / 1000;
  // ตัดสต็อก = gas applyUsage_: ลดยอด Inventory + ลง StockLogs (ref = log_id แถวแรก)
  const applyUsage = (usage, ref, plotId, date, note) => {
    (usage || []).filter((u) => u && u.name && Number(u.qty) > 0).forEach((u, k) => {
      const it = state.inventory.find((x) => x.name === u.name);
      if (it) it.stock = String(r3((Number(it.stock) || 0) - Number(u.qty)));
      state.stockLogs.unshift({ log_id: `S${Date.now()}${seq++}_${k}`, timestamp: date, item_name: u.name, change_qty: String(-r3(Number(u.qty))), unit: it ? it.unit : '', ref_log_id: ref, plot_id: plotId || '-', note: note || '' });
    });
  };
  // คืนสต็อกของงานที่แก้/ลบ = gas reverseUsage_
  const reverseUsage = (ref) => {
    state.stockLogs.filter((l) => l.ref_log_id === String(ref)).forEach((l) => {
      const it = state.inventory.find((x) => x.name === l.item_name);
      if (it) it.stock = String(r3((Number(it.stock) || 0) - Number(l.change_qty)));
    });
    state.stockLogs = state.stockLogs.filter((l) => l.ref_log_id !== String(ref));
  };
  const rmkOf = (p) => (p.is_ongoing ? '[⏳กำลังทำ] ' : '[✅เสร็จสิ้น] ') + (p.remark || '');

  const numIn = (v) => { const m = /\d+(?:\.\d+)?/.exec(String(v || '').replace(/,/g, '')); return m ? Number(m[0]) : 0; };
  // ปรับยาที่ตัดของงานชุดนี้ × k = gas scaleUsage_ (gas/Chat.gs)
  const scaleUsage = (ids, k) => {
    if (!(k > 0)) return;
    state.stockLogs.filter((l) => ids.has(l.ref_log_id) && Number(l.change_qty) < 0).forEach((l) => {
      const q = Number(l.change_qty), nq = r3(q * k);
      l.change_qty = String(nq);
      const it = state.inventory.find((x) => x.name === l.item_name);
      if (it) it.stock = String(r3((Number(it.stock) || 0) + (nq - q)));
    });
  };

  // เลียนแบบ gas/Code.gs saveActivities (ยกเว้น splitUsage_ ของงานหลายแปลงชุดเดียว · syncPlots_ · ฝากดู)
  const handlers = {
    getInitialData: () => state,
    // = gas startNewSeason
    startNewSeason: ([p]) => {
      const pl = state.plots.find((x) => x.plot_id === p.plot_id);
      if (!pl) throw new Error('ไม่พบแปลง ' + p.plot_id);
      const [y, m, d] = String(p.plant_date).split('-');
      Object.assign(pl, { cane_type: p.cane_type === 'อ้อยใหม่' ? 'อ้อยใหม่' : 'อ้อยตอ', plant_date: `${pad(+d)}/${pad(+m)}/${+y + 543}`, status_note: '-' });
      return state;
    },
    saveActivities: ([p]) => {
      const date = p.custom_date || beDate(), pid0 = p.plotIds[0];
      if (p.edit_log_id) { // แก้แถวเดิม → คืนสต็อกเก่า → ตัดใหม่
        const row = state.activities.find((a) => a.log_id === String(p.edit_log_id));
        if (!row) throw new Error('ไม่พบงานที่จะแก้ (อาจถูกลบไปแล้ว) — ดึงข้อมูลใหม่แล้วลองอีกครั้ง');
        if (/^L\d+_[1-9]/.test(row.log_id)) throw new Error('fake-backend ยังไม่จำลอง splitUsage_ (แก้แปลงที่ 2+ ของชุด)');
        Object.assign(row, { timestamp: date, plot_id: pid0, activity_group: p.activity_group, activity_detail: p.activity_detail || '-', equipment: p.equipment || '-', quantity: p.quantity || '-', operator: p.operator || '-', remark: rmkOf(p) });
        reverseUsage(p.edit_log_id);
        applyUsage(p.usage, p.edit_log_id, pid0, date, p.activity_group);
        return state;
      }
      const key = JSON.stringify(p);
      if (seen.has(key) && Date.now() - seen.get(key) < 600000) return { ...state, saDup: true };
      const base = Date.now() + '' + seq++;
      const rows = p.plotIds.map((pid, i) => ({
        log_id: `L${base}_${i}`, timestamp: date, plot_id: pid, activity_group: p.activity_group,
        activity_detail: p.activity_detail || '-', equipment: p.equipment || '-', quantity: p.quantity || '-',
        operator: p.operator || '-', remark: rmkOf(p),
      }));
      state.activities.unshift(...rows.reverse());
      applyUsage(p.usage, `L${base}_0`, pid0, date, p.activity_group);
      seen.set(key, Date.now());
      return state;
    },
    // แก้งานจากปฏิทิน = gas/Chat.gs editActivities (ยกเว้น splitUsage_ หลายแปลง · syncPlots_) · คืนเฉพาะส่วน (readSome_)
    editActivities: ([logIds, f = {}]) => {
      const ids = new Set((logIds || []).map(String));
      if (!ids.size) throw new Error('ไม่มีงานที่จะแก้');
      const rows = state.activities.filter((a) => ids.has(a.log_id));
      if (!rows.length) throw new Error('ไม่พบงานนี้ในชีต (อาจถูกลบไปแล้ว)');
      if (f.quantity !== undefined && f.quantity !== null) {
        // ทีละแถว (รีวิวก้อน 5) · แก้เป็น 0/ว่าง = คืนยา
        const q1 = numIn(f.quantity);
        rows.forEach((r) => { const q0 = numIn(r.quantity); if (q0 > 0 && q0 !== q1) { if (q1 > 0) scaleUsage(new Set([r.log_id]), q1 / q0); else reverseUsage(r.log_id); } });
      }
      rows.forEach((r) => {
        const set = (k, v) => { if (v !== undefined && v !== null) r[k] = String(v).trim() || '-'; };
        set('activity_detail', f.detail); set('equipment', f.equipment); set('quantity', f.quantity); set('operator', f.operator);
        if (f.remark !== undefined || f.ongoing !== undefined) {
          const was = r.remark.includes('[⏳กำลังทำ]');
          const body = f.remark !== undefined ? String(f.remark).trim() : r.remark.replace(/\[(⏳กำลังทำ|✅เสร็จสิ้น)\]\s*/g, '').trim();
          r.remark = ((f.ongoing !== undefined ? !!f.ongoing : was) ? '[⏳กำลังทำ] ' : '[✅เสร็จสิ้น] ') + body;
        }
      });
      return { partial: true, version: state.version, today: state.today, plots: state.plots, activities: state.activities, inventory: state.inventory, stockLogs: state.stockLogs };
    },

    // ===== แชต (gas/Chat.gs) · AI ตอบตามที่เคสตั้งไว้ใน state._chatReply (ไม่เรียก Gemini จริง) =====
    chatParse: () => JSON.parse(JSON.stringify(state._chatReply || { reply: 'รับทราบ', items: [], ask: [] })),
    // chatApply: rid เดิม = ไม่ลงซ้ำ (chatDup) · จำลองเฉพาะ op ที่เคสใช้ (act, remdone, rem, asset)
    saveAssetEvent: ([p]) => {
      const a = state.assets.find((x) => x.name === p.asset_name);
      if (a && !p.keep_status) { a.status = p.status || a.status; a.updated_at = p.custom_date || beDate(); }
      state.assetLogs.unshift({ log_id: 'AL' + Date.now() + seq++, timestamp: p.custom_date || beDate(), asset_name: p.asset_name, category: p.category, event_type: p.event_type, detail: p.issue_detail || '-', parts_or_battery: p.parts_needed || '-', ref_plot: '-', photo_id: '' });
      return state;
    },
    remOp: ([op]) => {
      const p = op.p || {}, be = (iso) => { const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${+y + 543}`; };
      if (op.fn === 'add' && !state.reminders.some((r) => r.rem_id === String(op.id))) {
        state.reminders.push({ rem_id: String(op.id), created: beDate(), date: p.date ? (/^\d{4}-\d{2}-\d{2}$/.test(p.date) ? be(p.date) : p.date) : beDate(), time: p.time || '', text: p.text || '', repeat: p.repeat || '', lead_days: String(Number(p.lead_days) || 0), status: 'open', done_at: '', on_event: p.on_event || '', due_km: p.due_km ? String(p.due_km) : '' });
      }
      return { reminders: state.reminders.filter((r) => r.status === 'open') };
    },
    chatApply: ([ops, rid]) => {
      if (rid && seen.has('chat:' + rid)) return { ...state, chatDone: 0, chatDup: true };
      let done = 0;
      (ops || []).forEach((op) => {
        if (op.fn === 'act') {
          const p = op.p, b = Date.now() + '' + seq++;
          p.plotIds.forEach((pid, i) => state.activities.unshift({ log_id: `L${b}_${i}`, timestamp: p.custom_date || beDate(), plot_id: pid, activity_group: p.activity_group, activity_detail: p.activity_detail || '-', equipment: p.equipment || '-', quantity: p.quantity || '-', operator: p.operator || '-', remark: rmkOf(p) }));
          applyUsage(p.usage, `L${b}_0`, p.plotIds[0], p.custom_date, p.activity_group);
          done++;
        } else if (op.fn === 'remdone') {
          const r = state.reminders.find((x) => x.id === op.id); if (r) { r.done = beDate(); done++; }
        } else if (op.fn === 'rem') {
          // = gas/Rem.gs remAdd_ (ส่วนที่เคสใช้): id เดิม/เรื่องเดียวกันที่ยังเปิด = ไม่ลงซ้ำ · due_km = นัดตามไมล์ ไม่มีวัน = date ว่าง ไม่ซ้ำตามเวลา
          const p = op.p || {}, km = Math.max(0, Math.round(Number(p.due_km) || 0)), kmOnly = km > 0 && !p.date;
          const kz = (t) => String(t || '').toLowerCase().replace(/[\s·\-.,()'"]/g, '');
          if (state.reminders.some((r) => r.rem_id === String(op.id))) return;
          if (state.reminders.some((r) => r.status === 'open' && kz(r.text) === kz(p.text) && (!km || !Number(r.due_km) || Number(r.due_km) === km))) return;
          const be = (iso) => { const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${+y + 543}`; };
          const pk = /^รับรถ:/.test(p.on_event || '');
          state.reminders.push({ rem_id: String(op.id), created: beDate(), date: (pk || p.todo || kmOnly) && !p.date ? '' : p.date ? be(p.date) : beDate(), time: p.time || '', text: p.text || '', repeat: kmOnly || pk ? '' : p.repeat || '', lead_days: String(Math.max(0, Math.round(Number(p.lead_days) || 0))), status: 'open', done_at: '', on_event: p.on_event || '', due_km: km ? String(km) : '' });
          done++;
        } else if (op.fn === 'note') {
          const p = op.p || {}, be = (iso) => { const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${+y + 543}`; };
          if (!state.notes.some((n) => n.note_id === String(op.id))) {
            state.notes.push({ note_id: String(op.id), created: beDate(), date: p.date ? (/^\d{4}-\d{2}-\d{2}$/.test(p.date) ? be(p.date) : p.date) : beDate(), text: p.text || '', amount: String(p.amount || ''), shop: p.shop || '', photo_ids: (p.photo_ids || []).join(','), workers: p.workers || '', cat: p.cat || '', kind: p.kind || '', tags: (p.tags || []).join(',') });
            done++;
          }
        } else if (op.fn === 'asset') {
          // = gas/Chat.gs chatApply asset (ส่วนที่เคสใช้): ลงประวัติ + สถานะรถ + odometer (เขียนเมื่อมากกว่าค่าเดิมเท่านั้น)
          const a = state.assets.find((x) => x.name === String(op.asset || '').trim()); if (!a) return;
          const nf = (v) => Math.round(Number(v)).toLocaleString('en-US');
          const mi = Math.round(Number(op.mileage) || 0), cur = Math.round(Number(op.current_mileage) || 0);
          const detail = [op.detail, mi > 0 ? 'ไมล์ ' + nf(mi) : cur > 0 ? 'ไมล์ ' + nf(cur) : '', mi > 0 && cur > 0 && cur !== mi ? 'หน้าปัด ' + nf(cur) : '', Number(op.amount) > 0 ? 'ค่า ' + nf(op.amount) + ' บ.' : '', op.shop ? 'ร้าน ' + op.shop : ''].filter(Boolean).join(' · ') || '-';
          const odo = Math.max(mi, cur); if (odo > (Number(String(a.odometer || '').replace(/,/g, '')) || 0)) a.odometer = String(odo);
          if (op.state === 'at_shop' || op.state === 'done') { a.status = op.state === 'at_shop' ? 'อยู่ร้านช่าง' : 'พร้อมใช้'; a.updated_at = op.date; }
          const ev = op.event || 'ถ่ายรูป', label = op.state === 'at_shop' ? '🔧 จอดอยู่ร้านช่าง (' + ev + ')' : op.state === 'done' ? '✅ ' + ev + 'เสร็จ รับรถกลับ' : ev === 'บำรุง' ? '🛢️ บำรุงตามระยะ' : '🔧 ' + ev;
          state.assetLogs.unshift({ log_id: 'AL' + Date.now() + seq++, timestamp: op.date, asset_name: a.name, category: a.category, event_type: label, detail, parts_or_battery: '-', ref_plot: '-', photo_id: (op.photo_ids || []).join(',') });
          done++;
        } else throw new Error('fake-backend ยังไม่จำลอง chatApply op ' + op.fn);
      });
      if (rid) seen.set('chat:' + rid, Date.now());
      return { ...state, chatDone: done };
    },

    // ย้ายวันงาน = gas/Chat.gs moveActivities (วันในประวัติสต็อกตามไปด้วย)
    moveActivities: ([logIds, iso]) => {
      const ids = new Set((logIds || []).map(String));
      if (!ids.size || !/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) throw new Error('ข้อมูลย้ายงานไม่ครบ');
      if (iso > new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)) throw new Error('ย้ายงานไปวันข้างหน้าไม่ได้');
      const [y, m, dd] = iso.split('-'), be = `${dd}/${m}/${+y + 543}`;
      const rows = state.activities.filter((a) => ids.has(a.log_id));
      if (rows.some((r) => r.activity_group === 'ตัดอ้อย')) throw new Error('งานตัดอ้อยย้ายวันในปฏิทินไม่ได้ (แก้ในหน้าแปลง)');
      rows.forEach((r) => { r.timestamp = be; });
      state.stockLogs.filter((l) => ids.has(l.ref_log_id)).forEach((l) => { l.timestamp = be; });
      return { partial: true, version: state.version, today: state.today, plots: state.plots, activities: state.activities, inventory: state.inventory, stockLogs: state.stockLogs };
    },

    // ===== บิล (gas/Code.gs readBill / saveBill / writeBill_ / setBillPay) =====
    // AI อ่านบิล: คืนค่าที่เคสตั้งไว้ใน state._billRead (ไม่เรียก Gemini จริง)
    readBill: () => ({ photo_id: 'PH1', ...(state._billRead || { items: [] }) }),
    saveBill: ([b]) => {
      const key = 'bill:' + JSON.stringify(b);
      if (seen.has(key) && Date.now() - seen.get(key) < 600000) return { ...state, saDup: true };
      writeBill(`B${Date.now()}${seq++}`, b);
      seen.set(key, Date.now());
      return state;
    },
    // = gas/Rem.gs advOp (2 ธ.ค. 69): หักแล้ว / เปิดคืน / ลบ / แนบสลิปทีหลัง (ต่อท้าย photo_ids สูงสุด 8)
    advOp: ([op]) => {
      state.advances = state.advances || [];
      const a = state.advances.find((x) => String(x.adv_id) === String(op.id));
      if (op.fn === 'photo') {
        if (!a) throw new Error('ไม่พบรายการเงินเบิกนี้ (อาจถูกลบจากอีกเครื่อง)');
        const prev = String(a.photo_ids || '').split(',').filter(Boolean);
        a.photo_ids = [...prev, ...(op.pics || []).slice(0, 4).map((_, i) => `ADVPH${seq++}_${i}`)].slice(0, 8).join(',');
      } else if (op.fn === 'settle' && a) Object.assign(a, { status: 'settled', settled_at: beDate(), settled_ref: 'หักแล้ว' });
      else if (op.fn === 'reopen' && a) Object.assign(a, { status: 'open', settled_at: '', settled_ref: '' });
      else if (op.fn === 'del') state.advances = state.advances.filter((x) => String(x.adv_id) !== String(op.id));
      return { advances: state.advances };
    },
    setBillPay: ([id, paid]) => {
      const rows = state.expenses.filter((e) => e.bill_id === id);
      if (!rows.length) throw new Error('ไม่พบบิล (อาจถูกลบจากอีกเครื่อง) — ดึงข้อมูลใหม่แล้วลองอีกครั้ง');
      rows.forEach((e) => { e.pay = paid ? 'จ่ายแล้ว ' + beDate() : 'ค้างจ่าย'; });
      return state;
    },
    // ===== สต็อก (gas/Code.gs receiveStock): in = บวก (กันซ้ำ 10 นาที) · set = นับยอดจริง =====
    receiveStock: ([p]) => {
      const it = state.inventory.find((x) => x.name === p.name);
      if (!it) throw new Error('ไม่พบรายการ ' + p.name);
      const q = Number(p.qty);
      if (p.qty === '' || p.qty == null || !isFinite(q)) throw new Error('ระบุจำนวนไม่ถูกต้อง');
      if (p.mode === 'set' ? q < 0 : q <= 0) throw new Error(p.mode === 'set' ? 'ยอดที่นับได้ติดลบไม่ได้' : 'จำนวนรับเข้าต้องมากกว่า 0');
      const key = 'rs:' + JSON.stringify(p);
      if (p.mode !== 'set' && seen.has(key) && Date.now() - seen.get(key) < 600000) return { ...state, saDup: true };
      const cur = Number(it.stock) || 0, nv = r3(p.mode === 'set' ? q : cur + q);
      it.stock = String(nv);
      state.stockLogs.unshift({ log_id: `S${seq++}`, timestamp: p.date || beDate(), item_name: p.name, change_qty: String(r3(nv - cur)), unit: it.unit, ref_log_id: p.mode === 'set' ? '⚖️ ปรับยอด' : '📥 รับเข้า', plot_id: '-', note: p.note || '' });
      if (p.mode !== 'set') seen.set(key, Date.now());
      return state;
    },
    saveStockItem: ([it]) => {
      state.inventory.push({ item_id: 'NEW' + seq++, category: it.category, name: it.name, note: it.note || '', unit: it.unit, pack_size: String(it.pack_size), pack_name: it.pack_name, per_tank: '', stock: '0', reorder_point: '0', updated_at: beDate() });
      return state;
    },
    // ===== หมุดจุดปัญหา (gas/Geo.gs savePin / closePin / deletePin) · รูปเปิดผ่าน chatPhotos =====
    // savePin: pin_id เดิม = คืนของเดิม ไม่เพิ่มแถว/ไม่อัปรูปซ้ำ (เน็ตหลุดแล้วกดซ้ำ)
    savePin: ([o = {}]) => {
      state.pins = state.pins || [];
      const open = () => state.pins.filter((p) => p.status !== 'deleted');
      const reqId = String(o.pin_id || '').trim();
      if (reqId && state.pins.some((p) => p.pin_id === reqId)) return { pins: open(), savedPin: reqId };
      const lat = Number(o.lat), lng = Number(o.lng);
      if (!isFinite(lat) || !isFinite(lng) || (!lat && !lng)) throw new Error('พิกัดไม่ถูกต้อง');
      const id = reqId || 'PIN' + Date.now() + seq++;
      const TAGS = ['น้ำขัง', 'ท่อแตก/รั่ว', 'แมลง/โรค', 'อ้อยล้ม', 'วัชพืช', 'อื่น ๆ'];
      const ids = (Array.isArray(o.pics) ? o.pics.filter(Boolean).slice(0, 3) : []).map((_, i) => `PINPH${seq++}_${i}`);
      state.pins.push({ pin_id: id, created: beDate(), plot_id: String(o.plot_id || '').trim(), lat: lat.toFixed(6), lng: lng.toFixed(6), tag: TAGS.includes(o.tag) ? o.tag : 'อื่น ๆ', note: String(o.note || '').trim().slice(0, 300), photo_ids: ids.join(','), status: 'open', done_at: '' });
      return { pins: open(), savedPin: id };
    },
    closePin: ([id]) => {
      const p = (state.pins || []).find((x) => x.pin_id === String(id));
      if (p) Object.assign(p, { status: 'done', done_at: beDate() });
      return { pins: (state.pins || []).filter((x) => x.status !== 'deleted') };
    },
    movePin: ([id, lat, lng, plotId]) => {
      const la = Number(lat), ln = Number(lng);
      if (!isFinite(la) || !isFinite(ln) || (!la && !ln)) throw new Error('พิกัดไม่ถูกต้อง');
      const p = (state.pins || []).find((x) => x.pin_id === String(id));
      if (!p) throw new Error('ไม่พบหมุดนี้');
      Object.assign(p, { plot_id: String(plotId || '').trim(), lat: la.toFixed(6), lng: ln.toFixed(6) });
      return { pins: (state.pins || []).filter((x) => x.status !== 'deleted') };
    },
    deletePin: ([id]) => {
      state.pins = (state.pins || []).filter((x) => x.pin_id !== String(id));
      return { pins: state.pins };
    },
    chatPhotos: ([ids]) => Object.fromEntries((ids || []).map((id) => [id, PNG1_B64])),
    setPendReason: ([batch, reason]) => {
      const b = String(batch || '').trim();
      if (!b) throw new Error('ไม่มีรหัสชุดงาน');
      const r = String(reason || '').trim().slice(0, 80);
      state.pendNotes = state.pendNotes || [];
      const idx = state.pendNotes.findIndex((n) => String(n.batch || '') === b);
      if (!r) {
        if (idx >= 0) state.pendNotes.splice(idx, 1);
        return { batch: b, reason: '', updated: '' };
      }
      const upd = beDate();
      const row = { batch: b, reason: r, updated: upd, by: '' };
      if (idx >= 0) state.pendNotes[idx] = row;
      else state.pendNotes.push(row);
      return { batch: b, reason: r, updated: upd };
    },
  };
  // ลงแถวบิล + รับเข้าสต็อก (ไม่ทำประวัติรถ/อะไหล่/รูป)
  function writeBill(billId, b) {
    const items = (b.items || []).filter((it) => it && (it.item || Number(it.amount)));
    if (!items.length) throw new Error('ไม่มีรายการในบิล');
    items.forEach((it, i) => {
      const sq = it.stock_item ? Number(it.stock_qty) || 0 : 0;
      state.expenses.push({ exp_id: `${billId}_${i}`, timestamp: b.date || beDate(), bill_id: billId, shop: String(b.shop || '').trim() || '-', category: it.category, item: it.item || '-', qty: String(Number(it.qty) || ''), unit: it.unit || '', amount: String(Number(it.amount) || 0), asset: it.asset || '', stock_item: it.stock_item || '', stock_qty: String(sq || ''), photo_id: b.photo_id || '', note: b.note || '', created: beDate(), pay: b.pay === 'ค้างจ่าย' ? 'ค้างจ่าย' : '' });
      if (sq > 0) {
        const inv = state.inventory.find((x) => x.name === it.stock_item);
        if (inv) { inv.stock = String(r3(Number(inv.stock) + sq)); state.stockLogs.unshift({ log_id: `S${seq++}`, timestamp: b.date, item_name: inv.name, change_qty: String(sq), unit: inv.unit, ref_log_id: billId, plot_id: '-', note: '🧾 บิล ' + b.shop }); }
      }
    });
  }

  return {
    state,
    calls,
    // ตอบแบบเดียวกับ gas/Api.gs doPost: {ok, result} หรือ {ok:false, error}
    handle(body) {
      const { fn, args = [] } = body;
      calls.push({ fn, args, at: Date.now() });
      const h = handlers[fn];
      if (!h && /^get[A-Z]/.test(fn)) return { ok: true, result: null }; // อ่านข้อมูลเสริม (ดาวเทียม ราคาน้ำตาล ฯลฯ) = ไม่มีข้อมูล
      if (!h) return { ok: false, error: `เทสต์: ไม่ได้จำลอง ${fn}` };
      try { return { ok: true, result: JSON.parse(JSON.stringify(h(args))) }; } catch (e) { return { ok: false, error: e.message }; }
    },
    count: (fn) => calls.filter((c) => c.fn === fn).length,
  };
}
