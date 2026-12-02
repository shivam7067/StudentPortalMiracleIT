const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
require("dotenv").config();
const { runCode, getSupportedLanguages } = require('../controllers/compiler.controller');
const { verifyToken, requireStudent } = require('../middlewares/auth.middleware');

// Rate limiting middleware for code execution to prevent abuse and API exhaustion
const compilerRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute window
  max: 20, // Limit each student to 20 code runs per minute
  standardHeaders: true, // Return standard RateLimit-* headers
  legacyHeaders: false, // Disable X-RateLimit-* headers
  validate: {
    keyGeneratorIpFallback: false,
  },
  keyGenerator: (req) => {
    // Authenticated student id
    return req.user?.id ? `student_${req.user.id}` : (req.ip || 'unknown');
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many code execution requests. You can run code up to 20 times per minute. Please wait a moment.',
    });
  },
});

// GET /api/compiler/languages - Get list of supported languages & compilers (requires auth)
router.get('/languages', verifyToken, getSupportedLanguages);

// POST /api/compiler/run - Execute code synchronously via OnlineCompiler.io
// Restricts execution to authenticated students with rate limiting
router.post('/run', verifyToken, requireStudent, compilerRateLimiter, runCode);

module.exports = router;
