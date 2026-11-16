const mongoose = require('mongoose');
const productSchema = new mongoose.Schema({
  seedKey: { type: String, unique: true, sparse: true, select: false },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  author: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 500 },
  category: { type: String, default: 'ทั่วไป', trim: true },
  price: { type: Number, required: true, min: 0 },
  stock: { type: Number, required: true, min: 0 },
  imageUrl: { type: String, default: '', trim: true, maxlength: 500 }
}, { timestamps: true });
module.exports = mongoose.model('Product', productSchema);
