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
    lands: [], damages: [], guards: [], reminders: [], notes: [], soilChecks: [], waterPlans: [],
    flows: [], flowDef: [], plotPhotos: [], yields: [], rainLog: [],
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
    // chatApply: rid เดิม = ไม่ลงซ้ำ (chatDup) · จำลองเฉพาะ op ที่เคสใช้ (act, remdone)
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
