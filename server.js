const http = require('http'), fs = require('fs'), path = require('path');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const DB = path.join(__dirname, 'bookings.json');
let bookings = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : [];
const save = () => fs.writeFileSync(DB, JSON.stringify(bookings, null, 1));
const active = b => b.status === 'paid' || Date.now() - b.created < cfg.holdMinutes * 60000;
const clean = () => { bookings = bookings.filter(active); save(); };
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
const body = req => new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(JSON.parse(d)); } catch { r({}); } }); });
const id = () => Math.random().toString(36).slice(2, 8).toUpperCase();

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/config') {
    const { bankCode, bankAccount, accountName, zalo, openHour, closeHour, days } = cfg;
    return json(res, 200, { bankCode, bankAccount, accountName, zalo, openHour, closeHour, days });
  }
  if (u.pathname === '/api/slots') { clean(); return json(res, 200, bookings.map(b => b.date + ' ' + b.time)); }
  if (u.pathname === '/api/book' && req.method === 'POST') {
    clean(); const b = await body(req);
    if (!b.date || !b.time || !b.name || !b.phone || !b.amount) return json(res, 400, { error: 'Thiếu thông tin' });
    if (bookings.some(x => x.date === b.date && x.time === b.time)) return json(res, 409, { error: 'Khung giờ này vừa có người đặt, vui lòng chọn giờ khác' });
    const bk = { id: id(), date: b.date, time: b.time, name: String(b.name).slice(0, 60), phone: String(b.phone).slice(0, 20), services: b.services, amount: Number(b.amount), status: 'pending', created: Date.now() };
    bookings.push(bk); save(); return json(res, 200, bk);
  }
  if (u.pathname === '/api/paid' && req.method === 'POST') {
    const b = await body(req); const bk = bookings.find(x => x.id === b.id);
    if (!bk) return json(res, 404, { error: 'Đơn đã hết hạn giữ chỗ, vui lòng đặt lại' });
    bk.status = 'paid'; save(); return json(res, 200, bk);
  }
  if (u.pathname === '/admin') { // xem lịch: /admin?key=<adminKey>
    if (u.searchParams.get('key') !== (cfg.adminKey || 'milo123')) { res.writeHead(403); return res.end('Forbidden'); }
    return json(res, 200, bookings.filter(b => b.status === 'paid'));
  }
  let f = u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname);
  f = path.join(__dirname, 'public', path.normalize(f).replace(/^(\.\.[\/\\])+/, ''));
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('Not found'); }
    const t = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png' }[path.extname(f)] || 'text/plain';
    res.writeHead(200, { 'Content-Type': t }); res.end(d);
  });
}).listen(process.env.PORT || 3000, () => console.log('Milo Nail chạy tại http://localhost:' + (process.env.PORT || 3000)));
