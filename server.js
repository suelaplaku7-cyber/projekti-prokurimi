/*
 Simple backend for "projekti-prokurimi"
 - login: POST /login with { username, password } -> returns { token }
 - protected API requires header: Authorization: Bearer <token>
 - data stored in db.json as an array of records
*/
const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

const DB_FILE = path.join(__dirname, 'db.json');

function readData(){
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(raw || '[]');
  } catch(e){ return []; }
}
function saveData(arr){
  fs.writeFileSync(DB_FILE, JSON.stringify(arr, null, 2));
}

// Simple credentials (change if needed)
const USERNAME = 'admin';
const PASSWORD = 'sekret123';
const TOKEN = 'mysecrettoken_please_change';

// Login endpoint
app.post('/login', (req,res) => {
  const { username, password } = req.body || {};
  if(username === USERNAME && password === PASSWORD){
    return res.json({ token: TOKEN, username });
  }
  return res.status(401).json({ error: 'Invalid credentials' });
});

// auth middleware
function auth(req,res,next){
  const h = req.headers.authorization || '';
  if(!h.startsWith('Bearer ')) return res.status(401).json({ error: 'Missing token' });
  const t = h.split(' ')[1];
  if(t !== TOKEN) return res.status(401).json({ error: 'Invalid token' });
  next();
}

// List records (with optional q search)
app.get('/api/procedura', auth, (req,res) => {
  const q = (req.query.q || '').toLowerCase();
  const all = readData();
  if(!q) return res.json(all);
  const filtered = all.filter(r => {
    return (r.autoriteti||'').toLowerCase().includes(q) ||
           (r.objekti||'').toLowerCase().includes(q) ||
           (r.nrRef||'').toLowerCase().includes(q);
  });
  res.json(filtered);
});

// Create new record
app.post('/api/procedura', auth, (req,res) => {
  const data = req.body || {};
  const all = readData();
  data.created_at = new Date().toISOString();
  all.unshift(data); // newest first
  saveData(all);
  res.json({ success: true });
});

// Delete by index (as shown in the table)
app.delete('/api/procedura/:index', auth, (req,res) => {
  const idx = Number(req.params.index);
  const all = readData();
  if(isNaN(idx) || idx < 0 || idx >= all.length) return res.status(400).json({ error: 'Invalid index' });
  all.splice(idx, 1);
  saveData(all);
  res.json({ success: true });
});

// Export CSV
app.get('/api/export', auth, (req,res) => {
  const all = readData();
  if(!all.length) return res.status(204).send();
  // determine columns (union of keys)
  const cols = new Set();
  all.forEach(r => Object.keys(r).forEach(k => cols.add(k)));
  const headers = Array.from(cols);
  const rows = [headers.join(',')];
  all.forEach(r => {
    const line = headers.map(h => {
      const v = r[h] === undefined || r[h] === null ? '' : String(r[h]).replace(/"/g,'""');
      return `"${v}"`;
    }).join(',');
    rows.push(line);
  });
  const csv = rows.join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename=procedures_export.csv');
  res.send(csv);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server started on port', PORT));