import express from 'express';
import dotenv from 'dotenv';
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';
import titleIXRouter from './title-ix-api.js';
import { setPool } from './title-ix-api.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database connection
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL
});

// Set database pool for demo routes
setPool(pool);

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Demo routes
app.use('/api/demo', titleIXRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'ABET Demo Server Running' });
});

// Start server
app.listen(PORT, () => {
  console.log(`ABET Demo Server running on http://localhost:${PORT}`);
  console.log(`Open http://localhost:${PORT} to view the demo`);
});
