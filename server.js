#!/usr/bin/env node

/**
 * Inventory Dashboard
 * 
 * Full-stack Node.js/Express dashboard for tracking 3D printing inventory
 * Database: SQLite
 * Frontend: Vanilla HTML/CSS/JS with auto-refresh
 * 
 * Start with: npm install && node server.js
 * Access at: http://localhost:3000
 */

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure database directory exists
const DB_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const DB_PATH = path.join(DB_DIR, 'inventory.db');

// Connect to database
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Database connection error:', err);
    process.exit(1);
  }
  console.log(`✓ Connected to database at ${DB_PATH}`);
  initializeDatabase();
});

// Initialize database schema
function initializeDatabase() {
  const createTableSQL = `
    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity INTEGER DEFAULT 0,
      target_qty INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      priority INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `;
  
  db.run(createTableSQL, (err) => {
    if (err) {
      console.error('Error creating table:', err);
    } else {
      console.log('✓ Database initialized');
    }
  });
}

// Middleware
app.use(express.json());
app.use(express.static('public'));

// ============================================================================
// API ENDPOINTS
// ============================================================================

/**
 * GET /api/inventory
 * Returns all inventory items organized by category
 */
app.get('/api/inventory', (req, res) => {
  const query = `
    SELECT 
      id,
      name,
      category,
      quantity,
      target_qty,
      status,
      priority,
      created_at,
      updated_at
    FROM inventory
    ORDER BY category, priority ASC, name ASC
  `;

  db.all(query, [], (err, rows) => {
    if (err) {
      console.error('Query error:', err);
      return res.status(500).json({ error: err.message });
    }

    // Organize by category
    const inventory = {};
    rows.forEach(row => {
      if (!inventory[row.category]) {
        inventory[row.category] = [];
      }
      
      const remaining = row.target_qty - row.quantity;
      const progress = row.target_qty > 0 ? Math.round((row.quantity / row.target_qty) * 100) : 0;

      inventory[row.category].push({
        id: row.id,
        name: row.name,
        quantity: row.quantity,
        target: row.target_qty,
        remaining: remaining,
        progress: progress,
        status: row.status,
        priority: row.priority,
        created_at: row.created_at,
        updated_at: row.updated_at
      });
    });

    res.json(inventory);
  });
});

/**
 * GET /api/stats
 * Returns overall statistics
 */
app.get('/api/stats', (req, res) => {
  const query = `
    SELECT 
      COUNT(*) as total_items,
      SUM(target_qty) as total_target,
      SUM(quantity) as total_quantity,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_count,
      SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_count,
      SUM(CASE WHEN status = 'complete' THEN 1 ELSE 0 END) as complete_count
    FROM inventory
  `;

  db.get(query, [], (err, row) => {
    if (err) {
      console.error('Query error:', err);
      return res.status(500).json({ error: err.message });
    }

    const total_target = row.total_target || 0;
    const total_quantity = row.total_quantity || 0;
    const overall_progress = total_target > 0 ? Math.round((total_quantity / total_target) * 100) : 0;

    res.json({
      total_items: row.total_items || 0,
      total_target: total_target,
      total_quantity: total_quantity,
      overall_progress: overall_progress,
      pending_count: row.pending_count || 0,
      in_progress_count: row.in_progress_count || 0,
      complete_count: row.complete_count || 0,
      remaining: total_target - total_quantity
    });
  });
});

/**
 * POST /api/inventory
 * Add a new inventory item
 */
app.post('/api/inventory', (req, res) => {
  const { name, category, target_qty, priority } = req.body;
  
  if (!name || !category) {
    return res.status(400).json({ error: 'Name and category are required' });
  }

  const query = `
    INSERT INTO inventory (name, category, target_qty, priority, quantity, status)
    VALUES (?, ?, ?, ?, 0, 'pending')
  `;

  db.run(query, [name, category, target_qty || 0, priority || 0], function(err) {
    if (err) {
      console.error('Insert error:', err);
      return res.status(500).json({ error: err.message });
    }

    res.json({ success: true, id: this.lastID });
  });
});

/**
 * PUT /api/inventory/:id/status
 * Update the status of an item
 */
app.put('/api/inventory/:id/status', (req, res) => {
  const { status } = req.body;
  const { id } = req.params;

  if (!['pending', 'in_progress', 'complete'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const query = `
    UPDATE inventory 
    SET status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `;

  db.run(query, [status, id], function(err) {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ error: err.message });
    }

    if (this.changes === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    res.json({ success: true, id, status });
  });
});

/**
 * PUT /api/inventory/:id/quantity
 * Update the quantity of an item
 */
app.put('/api/inventory/:id/quantity', (req, res) => {
  const { quantity } = req.body;
  const { id } = req.params;

  if (typeof quantity !== 'number' || quantity < 0) {
    return res.status(400).json({ error: 'Invalid quantity' });
  }

  const query = `
    UPDATE inventory 
    SET quantity = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `;

  db.run(query, [quantity, id], function(err) {
    if (err) {
      console.error('Update error:', err);
      return res.status(500).json({ error: err.message });
    }

    if (this.changes === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    res.json({ success: true, id, quantity });
  });
});

/**
 * DELETE /api/inventory/:id
 * Delete an inventory item
 */
app.delete('/api/inventory/:id', (req, res) => {
  const { id } = req.params;

  const query = 'DELETE FROM inventory WHERE id = ?';

  db.run(query, [id], function(err) {
    if (err) {
      console.error('Delete error:', err);
      return res.status(500).json({ error: err.message });
    }

    if (this.changes === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    res.json({ success: true, id });
  });
});

// ============================================================================
// ERROR HANDLING & SERVER
// ============================================================================

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const os = require('os');

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

const server = app.listen(PORT, '0.0.0.0', () => {
  const localIP = getLocalIP();
  console.log(`
╔════════════════════════════════════════════════════════════╗
║              Inventory Dashboard                           ║
╚════════════════════════════════════════════════════════════╝

📍 Server running at:
   • Local:   http://localhost:${PORT}
   • Network: http://${localIP}:${PORT}

📊 API endpoints:
   • GET  /api/inventory         - All items by category
   • GET  /api/stats             - Overall statistics
   • POST /api/inventory         - Add new item
   • PUT  /api/inventory/:id/status    - Update status
   • PUT  /api/inventory/:id/quantity  - Update quantity
   • DELETE /api/inventory/:id   - Delete item

🔄 Frontend auto-refreshes every 30 seconds
⚠️  Press Ctrl+C to stop
`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\nShutting down...');
  db.close(() => {
    console.log('Database connection closed');
    process.exit(0);
  });
});
