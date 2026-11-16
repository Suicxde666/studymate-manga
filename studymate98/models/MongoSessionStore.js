const session = require('express-session');

class MongoSessionStore extends session.Store {
  constructor(connection) {
    super();
    this.connection = connection;
  }

  get collection() {
    return this.connection.collection('sessions');
  }

  async init() {
    await this.collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  }

  expiration(sessionData) {
    const expires = sessionData.cookie && sessionData.cookie.expires;
    if (expires) return new Date(expires);
    const maxAge = sessionData.cookie && sessionData.cookie.maxAge;
    return new Date(Date.now() + (Number.isFinite(maxAge) && maxAge > 0 ? maxAge : 86400000));
  }

  get(sid, callback) {
    this.collection.findOne({ _id: sid, expiresAt: { $gt: new Date() } })
      .then(record => callback(null, record ? record.session : null), callback);
  }

  set(sid, sessionData, callback = () => {}) {
    this.collection.updateOne(
      { _id: sid },
      { $set: { session: sessionData, expiresAt: this.expiration(sessionData) } },
      { upsert: true }
    ).then(() => callback(), callback);
  }

  touch(sid, sessionData, callback = () => {}) {
    this.collection.updateOne(
      { _id: sid },
      { $set: { expiresAt: this.expiration(sessionData) } }
    ).then(() => callback(), callback);
  }

  destroy(sid, callback = () => {}) {
    this.collection.deleteOne({ _id: sid })
      .then(() => callback(), callback);
  }
}

module.exports = MongoSessionStore;
