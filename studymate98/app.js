require("dotenv").config();
const express = require("express");
const session = require("express-session");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");
const MongoSessionStore = require("./models/MongoSessionStore");
const shopRoutes = require("./routes/shop");
const adminRoutes = require("./routes/admin");
const authRoutes = require("./routes/auth");
const accountRoutes = require("./routes/account");

const app = express();
const isProduction = process.env.NODE_ENV === "production";
if (isProduction && !process.env.SESSION_SECRET) {
  throw new Error("กรุณาตั้งค่า SESSION_SECRET ก่อนใช้งานใน production");
}
if (isProduction) app.set("trust proxy", 1);
const sessionStore = new MongoSessionStore(mongoose.connection);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
const audioDirectory = path.join(__dirname, "public", "audio");
const musicInfo = {
"song1.mp3": {
  title: "I really want to stay at your house",
  artist: "Rosa Walton & Hallie Coggins",
  cover: "/photo/card1.png",
},
"song2.mp3": {
  title: "Sex, Drugs, Etc",
  artist: "Beach Weather",
  cover: "/photo/card2.png",
},
};

app.locals.musicTracks = fs.existsSync(audioDirectory)
  ? fs
      .readdirSync(audioDirectory)
      .filter((file) => /\.(mp3|wav|ogg|m4a)$/i.test(file))
      .sort((a, b) => a.localeCompare(b, "th", { numeric: true }))
      .map((file) => {
        const info = musicInfo[file] || {};

        return {
          src: "/audio/" + encodeURIComponent(file),
          title: info.title || file.replace(/\.(mp3|wav|ogg|m4a)$/i, ""),
          artist: info.artist || "StudyMate MANGA",
          cover: info.cover || "/photo/card1.png",
        };
      })
  : [];
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public")));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-only-change-me",
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      maxAge: 24 * 60 * 60 * 1000,
    },
  }),
);
app.use(async (req, res, next) => {
  res.locals.isAdmin = req.session.isAdmin === true;
  res.locals.currentUser = req.session.userId
    ? { id: req.session.userId, username: req.session.username }
    : null;
  res.locals.currentPath = req.path;
  res.locals.cartCount = Object.values(req.session.cart || {}).reduce(
    (a, b) => a + b,
    0,
  );
  res.locals.currentBalance = null;
  if (req.session.userId && !req.session.isAdmin) {
    const User = require("./models/User");
    const user = await User.findById(req.session.userId)
      .select("balance username")
      .lean();
    if (user) {
      res.locals.currentBalance = user.balance || 0;
      res.locals.profileUsername = user.username;
    }
  }
  next();
});
app.use("/", shopRoutes);
app.use("/auth", authRoutes);
app.use("/account", accountRoutes);
app.use("/admin", adminRoutes);
app.use((req, res) => res.status(404).send("404 Not Found"));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send("เกิดข้อผิดพลาดภายในระบบ (ตรวจสอบ Terminal)");
});

async function start() {
  if (!process.env.MONGODB_URI)
    throw new Error("กรุณาตั้งค่า MONGODB_URI ใน .env");
  await mongoose.connect(process.env.MONGODB_URI);
  await sessionStore.init();
  app.listen(process.env.PORT || 3000, () =>
    console.log("Open http://localhost:" + (process.env.PORT || 3000)),
  );
}
start().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
