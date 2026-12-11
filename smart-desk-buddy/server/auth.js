const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

module.exports = function createAuth(pool) {
  const SECRET = process.env.JWT_SECRET;
  if (!SECRET) console.warn("JWT_SECRET is missing in .env, login will not work.");

  const makeToken = (user) =>
    jwt.sign({ id: user.id, email: user.email }, SECRET, { expiresIn: "7d" });

  // lets a request through only if it has a valid token
  function requireAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    try {
      req.user = jwt.verify(token, SECRET);
      next();
    } catch {
      res.status(401).json({ error: "Please log in" });
    }
  }

  const router = express.Router();

  router.post("/register", async (req, res) => {
    if (!SECRET) return res.status(500).json({ error: "Server is not set up for login." });

    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ error: "Enter a valid email." });
    }
    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({ error: "Password must be 8 to 72 characters." });
    }

    try {
      const exists = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
      if (exists.rowCount > 0) {
        return res.status(409).json({ error: "This email is already registered." });
      }

      const hash = await bcrypt.hash(password, 10);
      const result = await pool.query(
        "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email",
        [email, hash]
      );

      const user = result.rows[0];
      res.status(201).json({ token: makeToken(user), user });
    } catch (err) {
      console.error("Register error:", err.message);
      if (err.code === "23505") {
        return res.status(409).json({ error: "This email is already registered." });
      }
      res.status(500).json({ error: "Could not register. Try again." });
    }
  });

  router.post("/login", async (req, res) => {
    if (!SECRET) return res.status(500).json({ error: "Server is not set up for login." });

    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    try {
      const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
      const row = result.rows[0];
      const ok = row && (await bcrypt.compare(password, row.password_hash));

      // same message for both cases, so nobody can guess which emails exist
      if (!ok) return res.status(401).json({ error: "Wrong email or password." });

      const user = { id: row.id, email: row.email };
      res.json({ token: makeToken(user), user });
    } catch (err) {
      console.error("Login error:", err.message);
      res.status(500).json({ error: "Could not log in. Try again." });
    }
  });

  router.get("/me", requireAuth, (req, res) => {
    res.json({ user: { id: req.user.id, email: req.user.email } });
  });

  return { router, requireAuth };
};