const router = require('express').Router();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
async function getCatalog(query) {
  const q = String(query.q || '').slice(0, 80);
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const category = String(query.category || '').slice(0, 60);
  const sort = ['name-asc', 'name-desc', 'price-asc', 'price-desc'].includes(query.sort)
    ? query.sort
    : 'newest';
  const sortOptions = {
    newest: { createdAt: -1 },
    'name-asc': { name: 1 },
    'name-desc': { name: -1 },
    'price-asc': { price: 1, name: 1 },
    'price-desc': { price: -1, name: 1 }
  };
  const filter = {};
  if (q) filter.$or = [
    { name: { $regex: escaped, $options: 'i' } },
    { author: { $regex: escaped, $options: 'i' } }
  ];
  if (category) filter.category = category;
  const [products, categories] = await Promise.all([
    Product.find(filter).sort(sortOptions[sort]),
    Product.distinct('category')
  ]);
  return { products, q, category, categories, sort };
}
router.get('/', async (req, res) => {
  const products = await Product.find().sort({ createdAt: -1 }).limit(6);
  res.render('shop/index', { products });
});
router.get('/products', async (req, res) => {
  const catalog = await getCatalog(req.query);
  res.render('shop/products', catalog);
});
router.get('/topup', (req, res) => res.render('shop/topup', { completed: false }));
router.post('/topup/demo', async (req, res) => {
  const amount = Number(req.body.amount);
  if (![100, 300, 500, 1000].includes(amount)) return res.status(400).render('shop/topup', { completed: false, error: 'กรุณาเลือกจำนวนเงินจากตัวเลือกที่กำหนด' });
  if (!req.session.userId || req.session.isAdmin) return res.redirect('/auth/login');
  await User.updateOne({ _id: req.session.userId }, { $inc: { balance: amount } });
  res.render('shop/topup', { completed: true, amount });
});
router.get('/products/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const product = await Product.findById(req.params.id);
  if (!product) return res.sendStatus(404);
  res.render('shop/detail', { product });
});
router.post('/cart/add/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const product = await Product.findById(req.params.id);
  if (!product || product.stock < 1) return res.status(400).send('สินค้าหมดหรือไม่พบสินค้า');
  const cart = req.session.cart || {};
  const requested = Math.max(1, Math.min(Number.parseInt(req.body.quantity, 10) || 1, product.stock));
  cart[product.id] = Math.min((cart[product.id] || 0) + requested, product.stock);
  req.session.cart = cart;
  res.redirect('/cart');
});
async function cartDetails(cart) {
  const ids = Object.keys(cart).filter(id => mongoose.isValidObjectId(id));
  const products = await Product.find({ _id: { $in: ids } });
  const items = products.map(p => ({ product: p, quantity: Math.min(cart[p.id], p.stock) })).filter(i => i.quantity > 0);
  return { items, total: items.reduce((sum, i) => sum + i.quantity * i.product.price, 0) };
}
router.get('/cart', async (req, res) => {
  const detail = await cartDetails(req.session.cart || {});
  res.render('shop/cart', { ...detail, error: null });
});
router.post('/cart/remove/:id', (req, res) => {
  if (req.session.cart) delete req.session.cart[req.params.id];
  res.redirect('/cart');
});
router.post('/checkout', async (req, res) => {
  if (!req.session.userId || req.session.isAdmin) return res.redirect('/auth/login');
  const { items, total } = await cartDetails(req.session.cart || {});
  if (items.length === 0) {
    return res.status(400).render('shop/cart', { items, total, error: 'กรุณาเลือกสินค้าอย่างน้อยหนึ่งรายการ' });
  }
  const session = await mongoose.startSession();
  let order;
  try {
    await session.withTransaction(async () => {
      const wallet = await User.updateOne(
        { _id: req.session.userId, balance: { $gte: total } },
        { $inc: { balance: -total } },
        { session }
      );
      if (wallet.modifiedCount !== 1) {
        const error = new Error('ยอดเงินคงเหลือไม่พอ กรุณาเติมเงินก่อนสั่งซื้อ');
        error.code = 'INSUFFICIENT_BALANCE';
        throw error;
      }
      for (const item of items) {
        const result = await Product.updateOne(
          { _id: item.product.id, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { session }
        );
        if (result.modifiedCount !== 1) {
          const error = new Error('สต็อกเปลี่ยน กรุณากลับไปตรวจตะกร้า');
          error.code = 'OUT_OF_STOCK';
          throw error;
        }
      }
      [order] = await Order.create([{
        user: req.session.userId || null,
        total, paymentMethod: 'wallet', deliveryType: 'digital', downloadAvailable: false,
        status: 'completed',
        items: items.map(i => ({ product: i.product.id, name: i.product.name, quantity: i.quantity, unitPrice: i.product.price }))
      }], { session });
    });
  } catch (error) {
    if (error.code === 'OUT_OF_STOCK') return res.status(409).send(error.message);
    if (error.code === 'INSUFFICIENT_BALANCE') return res.status(409).render('shop/cart', { items, total, error: `${error.message} ยอดปัจจุบันของคุณดูได้ที่แถบด้านบน` });
    throw error;
  } finally {
    await session.endSession();
  }
  req.session.cart = {};
  res.render('shop/success', { order });
  
});
module.exports = router;
