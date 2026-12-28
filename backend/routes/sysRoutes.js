const crypto = require('node:crypto');
const express = require('express');
const pool = require('../config/db');
const { drain } = require('../services/nlpJobs');
const { alertMissingReports } = require('../services/lateReports');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date() });
});

router.get('/ready', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'Ready', db: 'Connected' });
  } catch (error) {
    console.error('Readiness check error:', error.code || error.name);
    res.status(503).json({ status: 'Unavailable', error: 'DB Connection Failed' });
  }
});

// Vercel's scheduler sends CRON_SECRET as a bearer token; without a strong secret the route stays closed.
const digest = value => crypto.createHash('sha256').update(value).digest();
const cronAllowed = header => {
  const secret = process.env.CRON_SECRET || '';
  return secret.length >= 16 && crypto.timingSafeEqual(digest(header || ''), digest(`Bearer ${secret}`));
};

router.get('/cron/nlp', async (req, res) => {
  if (!cronAllowed(req.headers.authorization)) return res.status(401).json({ message: 'Akses tidak dibenarkan' });
  await alertMissingReports(pool).catch(error => console.error('Late report cron error:', error.code || error.name));
  try {
    res.json(await drain(pool));
  } catch (error) {
    console.error('NLP cron error:', error.code || error.name);
    res.status(500).json({ message: 'Gagal memproses analisis tertunggak' });
  }
});

module.exports = router;
