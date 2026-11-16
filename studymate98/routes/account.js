const router = require('express').Router();
const mongoose = require('mongoose');
const Order = require('../models/Order');
const User = require('../models/User');

function requireCustomer(req, res, next) {
  const userId = req.session?.userId;
  const validUserId = mongoose.isValidObjectId(userId);
  const isAdmin = req.session?.isAdmin === true;

  console.info('[account] session check:', {
    hasUserId: Boolean(userId),
    validUserId,
    isAdmin
  });

  if (!userId) return res.redirect('/auth/login');
  if (isAdmin) return res.redirect('/admin');
  if (!validUserId) {
    return req.session.destroy(() => res.redirect('/auth/login'));
  }

  next();
}

router.use(requireCustomer);

router.get('/', async (req, res) => {
  const user = await User.findById(req.session.userId)
    .select('username email role createdAt');

  console.info('[account] user lookup:', {
    found: Boolean(user),
    role: user?.role || null
  });

  if (!user || user.role !== 'customer') {
    return req.session.destroy(() => res.redirect('/auth/login'));
  }

  const recentOrders = await Order.find({ user: user._id })
    .sort({ createdAt: -1 })
    .limit(5);

  res.render('account/index', { user, recentOrders });
});

router.get('/orders', async (req, res) => {
  const user = await User.findById(req.session.userId)
    .select('_id role');

  console.info('[account] orders user lookup:', {
    found: Boolean(user),
    role: user?.role || null
  });

  if (!user || user.role !== 'customer') {
    return req.session.destroy(() => res.redirect('/auth/login'));
  }

  const orders = await Order.find({ user: user._id })
    .sort({ createdAt: -1 });

  res.render('account/orders', { orders });
});

module.exports = router;