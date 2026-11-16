const mongoose = require('mongoose');
const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  customerName: { type: String, default: '' },
  phone: { type: String, default: '' },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: String,
    quantity: Number,
    unitPrice: Number
  }],
  total: { type: Number, required: true },
  status: { type: String, default: 'completed' },
  paymentMethod: { type: String, enum: ['wallet', 'demo'], default: 'wallet' },
  deliveryType: { type: String, enum: ['digital'], default: 'digital' },
  downloadAvailable: { type: Boolean, default: false }
}, { timestamps: true });
module.exports = mongoose.model('Order', orderSchema);
