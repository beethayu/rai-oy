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

export function createBackend() {
  const state = seedData();
  const calls = [];
  const seen = new Map(); // กันลงซ้ำ: payload เดิม → เวลา
  let seq = 0;

  const handlers = {
    getInitialData: () => state,
    saveActivities: ([p]) => {
      // แก้งานเดิมยังไม่จำลอง (gas แก้แถวเดิม + คืน/ตัดสต็อกใหม่) → ฟ้องชัด ๆ กันเคสแก้งานผ่านหลอก
      if (p.edit_log_id) throw new Error('fake-backend ยังไม่จำลองการแก้งาน (edit_log_id) — เพิ่มให้ตรง gas/Code.gs ก่อนเขียนเคสนี้');
      const key = JSON.stringify(p);
      if (!p.edit_log_id && seen.has(key) && Date.now() - seen.get(key) < 600000) return { ...state, saDup: true };
      const rmk = (p.is_ongoing ? '[⏳กำลังทำ] ' : '[✅เสร็จสิ้น] ') + (p.remark || '');
      const base = Date.now() + '' + seq++;
      p.plotIds.forEach((pid, i) => state.activities.unshift({
        log_id: `L${base}_${i}`, timestamp: p.custom_date || beDate(), plot_id: pid, activity_group: p.activity_group,
        activity_detail: p.activity_detail || '-', equipment: p.equipment || '-', quantity: p.quantity || '-',
        operator: p.operator || '-', remark: rmk,
      }));
      if (!p.edit_log_id) seen.set(key, Date.now());
      return state;
    },
  };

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
      return { ok: true, result: JSON.parse(JSON.stringify(h(args))) };
    },
    count: (fn) => calls.filter((c) => c.fn === fn).length,
  };
}
