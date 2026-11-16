const router = require('express').Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');

const usernamePattern = /^[a-zA-Z0-9_]{3,30}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const renderAuth = (res, view, status, error, form = {}) => res.status(status).render(`auth/${view}`, { error, form });

router.get('/register', (req, res) => res.render('auth/register', { error: null, form: {} }));
router.post('/register', async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirmPassword || '');
  const form = { username, email };

  if (!username || !email || !password || !confirmPassword) return renderAuth(res, 'register', 400, 'กรุณากรอกข้อมูลให้ครบทุกช่อง', form);
  if (!usernamePattern.test(username)) return renderAuth(res, 'register', 400, 'ชื่อผู้ใช้ต้องยาว 3–30 ตัว และใช้ได้เฉพาะ a-z, 0-9 หรือ _', form);
  if (!emailPattern.test(email) || email.length > 254) return renderAuth(res, 'register', 400, 'รูปแบบอีเมลไม่ถูกต้อง', form);
  if (password.length < 8 || password.length > 72) return renderAuth(res, 'register', 400, 'รหัสผ่านต้องมี 8–72 ตัวอักษร', form);
  if (password !== confirmPassword) return renderAuth(res, 'register', 400, 'รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน', form);

  const existing = await User.findOne({ $or: [{ username }, { email }] }).select('username email');
  if (existing) {
    const message = existing.username === username ? 'ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น' : 'อีเมลนี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบ';
    return renderAuth(res, 'register', 409, message, form);
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ username, email, passwordHash, role: 'customer' });
    const savedCart = req.session.cart || {};
    req.session.regenerate(err => {
      if (err) return res.status(500).send('เริ่มเซสชันไม่สำเร็จ กรุณาลองใหม่');
      req.session.userId = String(user._id);
      req.session.username = user.username;
      req.session.isAdmin = false;
      req.session.cart = savedCart;
      res.redirect('/account');
    });
  } catch (error) {
    if (error && error.code === 11000) return renderAuth(res, 'register', 409, 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้แล้ว กรุณาตรวจสอบอีกครั้ง', form);
    throw error;
  }
});

router.get('/login', (req, res) => res.render('auth/login', { error: null, form: {} }));
router.post('/login', async (req, res) => {
  const login = String(req.body.login || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const form = { login };
  if (!login || !password) return renderAuth(res, 'login', 400, 'กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่าน', form);
  const user = await User.findOne({ $or: [{ username: login }, { email: login }] }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return renderAuth(res, 'login', 401, 'ชื่อผู้ใช้/อีเมลหรือรหัสผ่านไม่ถูกต้อง', form);

  const savedCart = req.session.cart || {};
  req.session.regenerate(err => {
  if (err) {
    return res.status(500).send('เริ่มเซสชันไม่สำเร็จ กรุณาลองใหม่');
  }

  req.session.userId = String(user._id);
  req.session.username = user.username;
  req.session.isAdmin = user.role === 'admin';
  req.session.cart = savedCart;

  const nextPage = user.role === 'admin' ? '/admin' : '/account';

  req.session.save(saveError => {
    if (saveError) {
      console.error('บันทึก session ไม่สำเร็จ:', saveError);
      return res.status(500).send('บันทึกเซสชันไม่สำเร็จ กรุณาลองใหม่');
    }

    res.redirect(nextPage);
  });
});
});

router.post('/logout', (req, res) => {
  if (!req.session) return res.redirect('/');
  req.session.destroy(err => {
    if (err) return res.status(500).send('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่');
    res.clearCookie('connect.sid', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    res.redirect('/');
  });
});

module.exports = router;
