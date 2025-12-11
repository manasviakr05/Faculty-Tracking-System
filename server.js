const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const path = require('path');
const app = express();
const port = 3000;

// Middleware
app.use(session({
  secret: 'griet-secret',
  resave: false,
  saveUninitialized: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Access protection for main.html and faculty.html
app.get('/main.html', (req, res, next) => {
  if (req.session.role === 'student') return next();
  res.redirect('/');
});

app.get('/faculty.html', (req, res, next) => {
  if (req.session.role === 'faculty') return next();
  res.redirect('/');
});

app.use(express.static(path.join(__dirname, 'public')));

// MySQL connection
const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'saibaba05',
  database: 'fac'
});

db.connect(err => {
  if (err) throw err;
  console.log('✅ Connected to MySQL!');
});

// LOGIN
app.post('/login', (req, res) => {
  const { username, password } = req.body;

  if (username === 'faculty' && password === 'griet7575') {
    req.session.role = 'faculty';
    res.json({ success: true, role: 'faculty' });
  } else if (username === 'student' && password === '2324') {
    req.session.role = 'student';
    res.json({ success: true, role: 'student' });
  } else {
    res.json({ success: false, message: 'Invalid username or password' });
  }
});

// LOGOUT
app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ message: 'Logged out' });
  });
});

// FACULTY: Mark as absent
app.post('/mark-absent', (req, res) => {
  const { faculty_name } = req.body;
  const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  const sql = `
    INSERT INTO faculty_absences (faculty_name, date)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE marked_at = CURRENT_TIMESTAMP
  `;
  db.query(sql, [faculty_name, today], (err) => {
    if (err) return res.json({ message: 'Database error' });
    res.json({ message: `${faculty_name} has been marked absent for today.` });
  });
});

// FACULTY: Toggle absence (mark absent or present)
app.post('/toggle-absence', (req, res) => {
  const { faculty_name } = req.body;
  const today = new Date().toISOString().split('T')[0];

  const checkSql = `
    SELECT 1 FROM faculty_absences WHERE faculty_name = ? AND date = ?
  `;

  db.query(checkSql, [faculty_name, today], (err, results) => {
    if (err) return res.json({ message: 'Database error (check).' });

    if (results.length > 0) {
      // Already marked absent → unmark (delete entry)
      const deleteSql = `
        DELETE FROM faculty_absences WHERE faculty_name = ? AND date = ?
      `;
      db.query(deleteSql, [faculty_name, today], (err2) => {
        if (err2) return res.json({ message: 'Database error (delete).' });
        res.json({ message: `${faculty_name} is now marked present.` });
      });
    } else {
      // Not marked absent → insert to mark absent
      const insertSql = `
        INSERT INTO faculty_absences (faculty_name, date)
        VALUES (?, ?)
      `;
      db.query(insertSql, [faculty_name, today], (err3) => {
        if (err3) return res.json({ message: 'Database error (insert).' });
        res.json({ message: `${faculty_name} is now marked absent.` });
      });
    }
  });
});

// STUDENT: Lookup room
app.post('/lookup', (req, res) => {
  let { faculty, time, day } = req.body;
  if (time.length === 5) time += ':00';

  const timetableSql = `
    SELECT room FROM faculty_timetables
    WHERE LOWER(faculty_name) = LOWER(?)
    AND day_of_week = ?
    AND ? BETWEEN start_time AND end_time
  `;

  db.query(timetableSql, [faculty, day, time], (err, results) => {
    if (err) return res.json({ message: 'Database error (timetable).' });

    if (results.length > 0) {
      const today = new Date().toISOString().split('T')[0];
      const absentSql = `
        SELECT 1 FROM faculty_absences WHERE faculty_name = ? AND date = ?
      `;
      db.query(absentSql, [faculty, today], (err2, absentResults) => {
        if (err2) return res.json({ message: 'Database error (absences).' });

        if (absentResults.length > 0) {
          res.json({ message: `${faculty} is marked absent today.` });
        } else {
          res.json({ message: `${faculty} is in ${results[0].room} at ${time}.` });
        }
      });
    } else {
      res.json({ message: 'Faculty not teaching at that time.' });
    }
  });
});

// Fallback to login
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.listen(port, () => {
  console.log(`🚀 Server running at http://localhost:${port}`);
});

