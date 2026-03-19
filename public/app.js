/**
 * Inventory Dashboard - Frontend Logic
 * 
 * Handles:
 * - Auto-refresh every 30 seconds
 * - API communication
 * - DOM rendering
 * - Status updates
 * - Real-time progress visualization
 */

const REFRESH_INTERVAL = 30 * 1000; // 30 seconds
let refreshTimer = null;
let lastUpdateTime = null;

// ============================================================================
// INITIALIZATION
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
  console.log('Dashboard initializing...');
  
  // Initial load
  loadData();
  
  // Set up auto-refresh
  refreshTimer = setInterval(loadData, REFRESH_INTERVAL);
  
  // Manual refresh button
  document.getElementById('refresh-btn').addEventListener('click', () => {
    loadData();
  });

  // Add item form
  document.getElementById('add-item-form').addEventListener('submit', handleAddItem);
  
  console.log(`✓ Dashboard ready. Auto-refresh every ${REFRESH_INTERVAL / 1000}s`);
});

// ============================================================================
// DATA LOADING
// ============================================================================

async function loadData() {
  try {
    const [inventory, stats] = await Promise.all([
      fetch('/api/inventory').then(r => r.json()),
      fetch('/api/stats').then(r => r.json())
    ]);

    renderInventory(inventory);
    renderStats(stats);
    updateTimestamp();
  } catch (error) {
    console.error('Failed to load data:', error);
    showError('Failed to load data. Retrying...');
  }
}

// ============================================================================
// RENDERING - STATS
// ============================================================================

function renderStats(stats) {
  document.getElementById('stat-total-target').textContent = stats.total_target;
  document.getElementById('stat-total-quantity').textContent = stats.total_quantity;
  document.getElementById('stat-remaining').textContent = stats.remaining;
  document.getElementById('stat-progress').textContent = `${stats.overall_progress}%`;

  document.getElementById('count-pending').textContent = stats.pending_count;
  document.getElementById('count-in-progress').textContent = stats.in_progress_count;
  document.getElementById('count-complete').textContent = stats.complete_count;

  const progressBar = document.getElementById('overall-progress-bar');
  progressBar.style.width = `${stats.overall_progress}%`;
  document.getElementById('progress-text').textContent = `${stats.overall_progress}%`;
}

// ============================================================================
// RENDERING - INVENTORY
// ============================================================================

function renderInventory(inventory) {
  const container = document.getElementById('inventory-sections');
  container.innerHTML = '';

  const categories = Object.keys(inventory).sort();
  
  if (categories.length === 0) {
    container.innerHTML = '<div class="empty-state">No inventory items yet. Add one above!</div>';
    return;
  }

  categories.forEach(category => {
    const section = renderCategorySection(category, inventory[category]);
    container.appendChild(section);
  });
}

function renderCategorySection(category, items) {
  const section = document.createElement('section');
  section.className = 'category-section';
  
  const title = document.createElement('h2');
  title.className = 'category-title';
  title.textContent = category;
  section.appendChild(title);

  const grid = document.createElement('div');
  grid.className = 'items-grid';
  
  items.forEach(item => {
    const card = renderItemCard(item);
    grid.appendChild(card);
  });
  
  section.appendChild(grid);
  return section;
}

function renderItemCard(item) {
  const template = document.getElementById('item-card-template');
  const card = template.content.cloneNode(true);

  const cardElement = card.querySelector('.item-card');
  cardElement.setAttribute('data-id', item.id);
  cardElement.setAttribute('data-status', item.status);

  card.querySelector('.item-name').textContent = item.name;

  const badge = card.querySelector('.status-badge');
  badge.textContent = formatStatus(item.status);
  badge.classList.add(item.status);

  const progressBar = card.querySelector('.item-progress .progress-bar');
  progressBar.style.width = `${item.progress}%`;

  card.querySelector('.progress-value').textContent = item.quantity;
  card.querySelector('.target-value').textContent = item.target;

  const qtyInput = card.querySelector('.quantity-input');
  qtyInput.value = item.quantity;
  qtyInput.addEventListener('change', (e) => updateQuantity(item.id, parseInt(e.target.value)));

  card.querySelector('.remaining-value').textContent = item.remaining;

  const buttons = card.querySelectorAll('.btn-status');
  buttons.forEach(btn => {
    const status = btn.getAttribute('data-status');
    btn.addEventListener('click', () => updateStatus(item.id, status));
    
    if (status === item.status) {
      btn.classList.add('active');
    }
  });

  card.querySelector('.btn-delete').addEventListener('click', () => deleteItem(item.id));

  return card;
}

// ============================================================================
// API MUTATIONS
// ============================================================================

async function handleAddItem(e) {
  e.preventDefault();
  
  const name = document.getElementById('new-item-name').value;
  const category = document.getElementById('new-item-category').value;
  const target = parseInt(document.getElementById('new-item-target').value) || 0;

  try {
    const response = await fetch('/api/inventory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, category, target_qty: target })
    });

    if (!response.ok) {
      throw new Error('Failed to add item');
    }

    document.getElementById('add-item-form').reset();
    loadData();
  } catch (error) {
    console.error('Add item failed:', error);
    showError('Failed to add item');
  }
}

async function updateStatus(id, status) {
  try {
    const response = await fetch(`/api/inventory/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });

    if (!response.ok) {
      throw new Error('Failed to update status');
    }

    loadData();
  } catch (error) {
    console.error('Status update failed:', error);
    showError('Failed to update status');
  }
}

async function updateQuantity(id, quantity) {
  try {
    const response = await fetch(`/api/inventory/${id}/quantity`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity })
    });

    if (!response.ok) {
      throw new Error('Failed to update quantity');
    }

    loadData();
  } catch (error) {
    console.error('Quantity update failed:', error);
    showError('Failed to update quantity');
  }
}

async function deleteItem(id) {
  if (!confirm('Are you sure you want to delete this item?')) {
    return;
  }

  try {
    const response = await fetch(`/api/inventory/${id}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      throw new Error('Failed to delete item');
    }

    loadData();
  } catch (error) {
    console.error('Delete failed:', error);
    showError('Failed to delete item');
  }
}

// ============================================================================
// UI HELPERS
// ============================================================================

function updateTimestamp() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  document.getElementById('last-updated').textContent = `Last updated: ${hours}:${minutes}:${seconds}`;
  lastUpdateTime = now;
}

function formatStatus(status) {
  const map = {
    'pending': 'Pending',
    'in_progress': 'In Progress',
    'complete': 'Complete'
  };
  return map[status] || status;
}

function showError(message) {
  console.error(message);
}

// ============================================================================
// KEYBOARD SHORTCUTS
// ============================================================================

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
    e.preventDefault();
    loadData();
  }
});
