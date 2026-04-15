import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query } from "../db.js";
import { config } from "../config.js";

const router = express.Router();

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  try {
    const result = await query(
      `
        SELECT id, email, password_hash, full_name, role, is_active
        FROM users
        WHERE email = $1
      `,
      [email]
    );

    const user = result.rows[0];

    if (!user || !user.is_active) {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);

    if (!isValidPassword) {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const payload = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    };

    const token = jwt.sign(payload, config.jwtSecret, { expiresIn: "12h" });

    return res.json({
      token,
      user: payload,
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to login.", error: error.message });
  }
});

router.get("/refresh", (_req, res) => {
  return res.status(501).json({ message: "Refresh token flow is not included in MVP." });
});

export default router;
