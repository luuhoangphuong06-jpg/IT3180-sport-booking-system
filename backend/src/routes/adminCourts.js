const express = require('express');
const { HttpError } = require('../errors');
const V = require('../validate');

// Chủ sân: quản lý sân và bảng giá (BR-05)
module.exports = ({ db, auth }) => {
  const r = express.Router();
  r.use(auth.role('owner'));

  const typeExists = (code) => !!db.prepare('SELECT 1 FROM court_types WHERE code=?').get(code);

  function readCourt(body) {
    const name = String(body.name ?? '').trim();
    if (!name) throw new HttpError(400, 'Vui lòng nhập tên sân');
    if (name.length > 60) throw new HttpError(400, 'Tên sân quá dài (tối đa 60 ký tự)');
    if (!typeExists(body.type)) throw new HttpError(400, 'Loại sân không hợp lệ');
    return { name, type: body.type };
  }
  const getCourt = (id) => db.prepare('SELECT id,name,type,active FROM courts WHERE id=?').get(id);

  // GET /api/admin/courts  -> cả sân đang ẩn
  r.get('/courts', (_req, res) => {
    res.json(db.prepare(`
      SELECT c.id, c.name, c.type, t.name AS type_name, c.active
      FROM courts c JOIN court_types t ON t.code=c.type ORDER BY t.normal_price DESC, c.name`).all());
  });

  // POST /api/admin/courts  { name, type }
  r.post('/courts', (req, res) => {
    const c = readCourt(req.body);
    const info = db.prepare('INSERT INTO courts (name,type) VALUES (?,?)').run(c.name, c.type);
    res.status(201).json(getCourt(info.lastInsertRowid));
  });

  // PUT /api/admin/courts/3  { name, type, active }  -> sửa hoặc ẩn/hiện sân
  r.put('/courts/:id', (req, res) => {
    const id = Number(req.params.id);
    const old = getCourt(id);
    if (!old) throw new HttpError(404, 'Không tìm thấy sân');
    const c = readCourt(req.body);
    const active = req.body.active === undefined ? old.active : (req.body.active ? 1 : 0);
    db.prepare('UPDATE courts SET name=?, type=?, active=? WHERE id=?').run(c.name, c.type, active, id);
    res.json(getCourt(id));
  });

  // PUT /api/admin/court-types/football  { normal_price, gold_price }
  // Chỉ áp dụng cho lượt đặt MỚI; lượt cũ giữ giá đã chốt.
  r.put('/court-types/:code', (req, res) => {
    if (!typeExists(req.params.code)) throw new HttpError(404, 'Không tìm thấy loại sân');
    const normal = V.readInt(req.body.normal_price, 'Giá thường phải là số nguyên không âm');
    const gold = V.readInt(req.body.gold_price, 'Giá giờ vàng phải là số nguyên không âm');
    if (normal % 1000 || gold % 1000) throw new HttpError(400, 'Giá phải là bội số của 1.000đ');
    db.prepare('UPDATE court_types SET normal_price=?, gold_price=? WHERE code=?').run(normal, gold, req.params.code);
    res.json(db.prepare('SELECT code,name,normal_price,gold_price FROM court_types WHERE code=?').get(req.params.code));
  });

  return r;
};
