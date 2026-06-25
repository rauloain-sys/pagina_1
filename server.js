const express = require('express');
const cors = require('cors');
const path = require('path');
const { Database } = require('sqlite3');
const { Client } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware - Allow large payloads for base64 photo uploads
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Database Initialization (PostgreSQL for Render, SQLite for Local Development)
let dbType = 'sqlite';
let pgClient = null;
let sqliteDb = null;

const initDatabase = async () => {
  if (process.env.DATABASE_URL) {
    // Render PostgreSQL connection
    console.log("Connecting to PostgreSQL...");
    pgClient = new Client({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false } // Required for Render Postgres
    });
    await pgClient.connect();
    dbType = 'postgres';
    console.log("Connected to PostgreSQL successfully.");

    // Create table if not exists
    await pgClient.query(`
      CREATE TABLE IF NOT EXISTS photos (
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) NOT NULL,
        data_url TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
  } else {
    // Local SQLite fallback
    console.log("Connecting to local SQLite database...");
    const dbPath = path.join(__dirname, 'database.sqlite');
    sqliteDb = new Database(dbPath);
    dbType = 'sqlite';

    sqliteDb.serialize(() => {
      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS photos (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL,
          data_url TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `, (err) => {
        if (err) console.error("Error creating SQLite table", err);
        else console.log("SQLite database initialized successfully.");
      });
    });
  }
};

// API Endpoints

// Get all photos sorted by newest first
app.get('/api/photos', async (req, res) => {
  try {
    if (dbType === 'postgres') {
      const result = await pgClient.query('SELECT * FROM photos ORDER BY created_at DESC');
      res.json(result.rows);
    } else {
      sqliteDb.all('SELECT * FROM photos ORDER BY created_at DESC', [], (err, rows) => {
        if (err) {
          console.error(err);
          return res.status(500).json({ error: 'Database error' });
        }
        res.json(rows);
      });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error retrieving photos' });
  }
});

// Post a new photo
app.post('/api/photos', async (req, res) => {
  const { username, dataUrl } = req.body;
  
  if (!username || !dataUrl) {
    return res.status(400).json({ error: 'Username and dataUrl are required' });
  }

  try {
    if (dbType === 'postgres') {
      const query = 'INSERT INTO photos (username, data_url) VALUES ($1, $2) RETURNING *';
      const result = await pgClient.query(query, [username, dataUrl]);
      res.status(201).json(result.rows[0]);
    } else {
      sqliteDb.run(
        'INSERT INTO photos (username, data_url) VALUES (?, ?)',
        [username, dataUrl],
        function(err) {
          if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Database insert error' });
          }
          res.status(201).json({
            id: this.lastID,
            username,
            data_url: dataUrl
          });
        }
      );
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error saving photo' });
  }
});

// Serve frontend static files in production (Render)
app.use(express.static(path.join(__dirname, 'dist')));

// Fallback for SPA Routing - Redirect other paths to index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// Start Server after DB initialization
initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}).catch(err => {
  console.error("Failed to initialize database", err);
});
