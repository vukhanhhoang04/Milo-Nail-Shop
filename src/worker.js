const ADMIN_KEY = 'MiloNail@2026';
const HOLD_MS = 10 * 60000;
const CFG = { zalo: '0777482091', openHour: 6, closeHour: 23, days: 14, bankCode: 'MOMO', bankAccount: '', accountName: 'VU KHANH HOANG' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
const rid = () => Math.random().toString(36).slice(2, 8).toUpperCase();

const todayVN = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

async function clean(db) {
  const t = todayVN();
  await Promise.all([
    db.prepare("DELETE FROM bookings WHERE (status != 'paid' AND created < ?) OR date < ?").bind(Date.now() - HOLD_MS, t).run(),
    db.prepare('DELETE FROM closed_days WHERE date < ?').bind(t).run(),
    db.prepare('DELETE FROM closed_slots WHERE date < ?').bind(t).run()
  ]);
}

export default {
  async scheduled(_event, env) {
    await clean(env.DB);
  },
  async fetch(req, env) {
    const u = new URL(req.url);
    const db = env.DB;

    if (u.pathname === '/api/config') {
      const [sv, cd] = await Promise.all([
        db.prepare('SELECT id, name, price FROM services ORDER BY sort_order, id').all(),
        db.prepare('SELECT date, reason FROM closed_days ORDER BY date').all()
      ]);
      return json({ ...CFG, services: sv.results, closedDays: cd.results });
    }

    if (u.pathname === '/api/feedbacks') {
      const fb = await db.prepare('SELECT id, src FROM feedbacks ORDER BY id DESC').all();
      return json(fb.results);
    }

    if (u.pathname === '/api/slots') {
      await clean(db);
      const [r, cs] = await Promise.all([
        db.prepare('SELECT date, time, COALESCE(hours, 1) as hours FROM bookings').all(),
        db.prepare('SELECT date, time FROM closed_slots').all()
      ]);
      const slots = cs.results.map(x => x.date + ' ' + x.time);
      for (const x of r.results) {
        const s = parseInt(x.time, 10);
        for (let i = 0; i < (x.hours || 1); i++) slots.push(x.date + ' ' + String(s + i).padStart(2, '0') + ':00');
      }
      return json(slots);
    }

    if (u.pathname === '/api/book' && req.method === 'POST') {
      await clean(db);
      const b = await req.json().catch(() => ({}));
      const name = String(b.name || '').trim();
      const phone = String(b.phone || '').trim();
      const hours = Math.min(4, Math.max(1, parseInt(b.hours, 10) || 1));
      const startH = parseInt(b.time, 10);
      if (!b.date || !b.time || !name || !phone || !b.amount || isNaN(startH)) return json({ error: 'Vui lòng điền đầy đủ họ tên và số điện thoại' }, 400);
      if (startH < CFG.openHour || startH + hours > CFG.closeHour) return json({ error: 'Khung giờ chọn vượt quá giờ làm việc của shop' }, 400);
      const closed = await db.prepare('SELECT date FROM closed_days WHERE date = ?').bind(b.date).first();
      if (closed) return json({ error: 'Ngày này shop nghỉ, vui lòng chọn ngày khác' }, 409);
      const cs = await db.prepare('SELECT time FROM closed_slots WHERE date = ?').bind(b.date).all();
      for (const row of cs.results) {
        const ch = parseInt(row.time, 10);
        if (ch >= startH && ch < startH + hours) return json({ error: 'Khung giờ này shop tạm khóa, vui lòng chọn giờ khác' }, 409);
      }
      const ex = await db.prepare('SELECT time, COALESCE(hours, 1) as hours FROM bookings WHERE date = ?').bind(b.date).all();
      for (const row of ex.results) {
        const eStart = parseInt(row.time, 10), eEnd = eStart + (row.hours || 1);
        if (startH < eEnd && eStart < startH + hours) return json({ error: 'Khung giờ này vừa có người đặt, vui lòng chọn giờ khác' }, 409);
      }
      const bk = { id: rid(), date: b.date, time: b.time, hours, name: name.slice(0, 60), phone: phone.slice(0, 20), services: String(b.services || '').slice(0, 200), amount: Number(b.amount), status: 'pending', created: Date.now() };
      try {
        await db.prepare('INSERT INTO bookings (id,date,time,hours,name,phone,services,amount,status,created) VALUES (?,?,?,?,?,?,?,?,?,?)')
          .bind(bk.id, bk.date, bk.time, bk.hours, bk.name, bk.phone, bk.services, bk.amount, bk.status, bk.created).run();
      } catch (e) { return json({ error: 'Khung giờ này vừa có người đặt, vui lòng chọn giờ khác' }, 409); }
      return json(bk);
    }

    if (u.pathname === '/api/paid' && req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const bk = await db.prepare('SELECT * FROM bookings WHERE id = ?').bind(b.id).first();
      if (!bk) return json({ error: 'Đơn đã hết hạn giữ chỗ, vui lòng đặt lại' }, 404);
      await db.prepare("UPDATE bookings SET status='paid' WHERE id=?").bind(b.id).run();
      return json({ ...bk, status: 'paid' });
    }

    if (u.pathname.startsWith('/api/admin')) {
      if (u.searchParams.get('key') !== ADMIN_KEY) return json({ error: 'Sai mật khẩu' }, 403);
      const b = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

      if (u.pathname === '/api/admin/delete' && req.method === 'POST') {
        await db.prepare('DELETE FROM bookings WHERE id=?').bind(b.id).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/service/add' && req.method === 'POST') {
        const name = String(b.name || '').trim().slice(0, 60);
        const price = Math.max(0, Math.round(Number(b.price) || 0));
        if (!name) return json({ error: 'Vui lòng nhập tên dịch vụ' }, 400);
        await db.prepare('INSERT INTO services (name, price, sort_order) VALUES (?, ?, 99)').bind(name, price).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/service/update' && req.method === 'POST') {
        const id = Number(b.id), name = String(b.name || '').trim().slice(0, 60);
        if (!id || !name) return json({ error: 'Vui lòng nhập tên dịch vụ' }, 400);
        await db.prepare('UPDATE services SET name=? WHERE id=?').bind(name, id).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/service/delete' && req.method === 'POST') {
        await db.prepare('DELETE FROM services WHERE id=?').bind(b.id).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/closed/add' && req.method === 'POST') {
        if (!b.date) return json({ error: 'Thiếu ngày' }, 400);
        await db.prepare('INSERT OR REPLACE INTO closed_days (date, reason) VALUES (?, ?)').bind(b.date, String(b.reason || '').trim().slice(0, 100)).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/closed/delete' && req.method === 'POST') {
        await db.prepare('DELETE FROM closed_days WHERE date=?').bind(b.date).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/slot/toggle' && req.method === 'POST') {
        if (!b.date || !b.time) return json({ error: 'Thiếu ngày hoặc giờ' }, 400);
        const ex = await db.prepare('SELECT 1 FROM closed_slots WHERE date=? AND time=?').bind(b.date, b.time).first();
        if (ex) await db.prepare('DELETE FROM closed_slots WHERE date=? AND time=?').bind(b.date, b.time).run();
        else await db.prepare('INSERT INTO closed_slots (date, time) VALUES (?, ?)').bind(b.date, b.time).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/feedback/add' && req.method === 'POST') {
        const src = String(b.src || '');
        if (!src.startsWith('data:image/') || src.length > 900000) return json({ error: 'Ảnh không hợp lệ hoặc quá lớn' }, 400);
        await db.prepare('INSERT INTO feedbacks (src, created) VALUES (?, ?)').bind(src, Date.now()).run();
        return json({ ok: true });
      }
      if (u.pathname === '/api/admin/feedback/delete' && req.method === 'POST') {
        await db.prepare('DELETE FROM feedbacks WHERE id=?').bind(b.id).run();
        return json({ ok: true });
      }

      await clean(db);
      const t = todayVN();
      const [bk, sv, cd, cs, fb] = await Promise.all([
        db.prepare("SELECT * FROM bookings WHERE status='paid' AND date >= ? ORDER BY date,time").bind(t).all(),
        db.prepare('SELECT id, name, price FROM services ORDER BY sort_order, id').all(),
        db.prepare('SELECT date, reason FROM closed_days ORDER BY date').all(),
        db.prepare('SELECT date, time FROM closed_slots ORDER BY date, time').all(),
        db.prepare('SELECT id, src FROM feedbacks ORDER BY id DESC').all()
      ]);
      return json({ openHour: CFG.openHour, closeHour: CFG.closeHour, bookings: bk.results, services: sv.results, closedDays: cd.results, closedSlots: cs.results, feedbacks: fb.results });
    }

    return env.ASSETS.fetch(req);
  }
};
