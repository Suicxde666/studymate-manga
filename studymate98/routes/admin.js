const router = require('express').Router();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
 
function requireAdmin(req, res, next) {
  if (!req.session.isAdmin) return res.redirect('/admin/login');
  next();
}
function formProduct(body) {
  const price = Number(body.price), stock = Number(body.stock);
  if (!body.name?.trim() || !body.author?.trim() || !Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0) return null;
  return { name: body.name.trim(), author: body.author.trim(), description: (body.description || '').trim(), category: (body.category || 'ทั่วไป').trim(), price, stock, imageUrl: (body.imageUrl || '').trim() };
}
router.get('/login', (req, res) => res.render('admin/login', { error: null }));
router.post('/login', async (req, res) => {
  const login = String(req.body.login || '').trim().toLowerCase();
const user = await User.findOne({
  $or: [{ username: login }, { email: login }]
}).select('+passwordHash');
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.passwordHash))) {
    return res.status(401).render('admin/login', { error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
  }
  req.session.regenerate(err => {
    if (err) return res.status(500).send('Session error');
    if (user.role !== 'admin') return req.session.destroy(() => res.status(403).render('admin/login', { error: 'บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ กรุณาใช้หน้าสมาชิก' }));
    req.session.isAdmin = true;
    req.session.userId = String(user._id);
    req.session.username = user.username;
    res.redirect('/admin');
  });
});
router.post('/logout', requireAdmin, (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).send('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่');
    res.clearCookie('connect.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production'
    });
    res.redirect('/');
  });
});
router.get('/', requireAdmin, async (req, res) => {
  const q = String(req.query.q || '').slice(0, 80);
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const products = await Product.find(q ? { name: { $regex: escaped, $options: 'i' } } : {}).sort({ createdAt: -1 });
  res.render('admin/index', { products, q });
});
router.get('/products/new', requireAdmin, (req, res) => res.render('admin/form', { product: null, error: null }));
router.post('/products', requireAdmin, async (req, res) => {
  const data = formProduct(req.body);
  if (!data) return res.status(400).render('admin/form', { product: req.body, error: 'กรุณากรอกชื่อเรื่อง ผู้แต่ง ราคา และสต็อกให้ถูกต้อง' });
  await Product.create(data);
  res.redirect('/admin');
});
router.get('/products/:id/edit', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const product = await Product.findById(req.params.id);
  if (!product) return res.sendStatus(404);
  res.render('admin/form', { product, error: null });
});
router.post('/products/:id/edit', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const data = formProduct(req.body);
  if (!data) return res.status(400).render('admin/form', { product: { ...req.body, _id: req.params.id }, error: 'กรุณากรอกชื่อเรื่อง ผู้แต่ง ราคา และสต็อกให้ถูกต้อง' });
  await Product.findByIdAndUpdate(req.params.id, data, { runValidators: true });
  res.redirect('/admin');
});
router.post('/products/:id/delete', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  await Product.findByIdAndDelete(req.params.id);
  res.redirect('/admin');
});
router.get('/orders', requireAdmin, async (req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 });
  res.render('admin/order', { orders });
});
module.exports = router;
