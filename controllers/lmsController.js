const { db } = require('../config/database');

function ensureLmsTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS lms_courses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      instructor TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Published',
      visibility TEXT NOT NULL DEFAULT 'Public',
      drip_enabled INTEGER NOT NULL DEFAULT 0,
      enrolled_count INTEGER NOT NULL DEFAULT 0,
      rating REAL NOT NULL DEFAULT 4.8,
      duration TEXT NOT NULL DEFAULT '6h 30m',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS lms_orders (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      gateway TEXT NOT NULL,
      amount REAL NOT NULL,
      coupon_code TEXT,
      status TEXT NOT NULL DEFAULT 'Paid',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS lms_certificates (
      id TEXT PRIMARY KEY,
      student_name TEXT NOT NULL,
      course_title TEXT NOT NULL,
      issued_at TEXT NOT NULL,
      qr_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Verified'
    );
  `);
}

function getLmsOverview(req, res, next) {
  try {
    ensureLmsTables();
    const courses = db.prepare('SELECT * FROM lms_courses ORDER BY created_at DESC').all();
    const orders = db.prepare('SELECT * FROM lms_orders ORDER BY created_at DESC').all();
    const certs = db.prepare('SELECT * FROM lms_certificates ORDER BY issued_at DESC').all();
    const revenue = orders.filter(o => o.status !== 'Refunded').reduce((s, o) => s + Number(o.amount || 0), 0);
    res.json({
      success: true,
      kpi: {
        totalCourses: courses.length,
        totalOrders: orders.length,
        totalRevenue: revenue,
        totalCertificates: certs.length
      },
      courses,
      orders,
      certificates: certs
    });
  } catch (err) {
    next(err);
  }
}

function createCourse(req, res, next) {
  try {
    ensureLmsTables();
    const { title, category = 'Academics', instructor = 'Mrs. Kavita Iyer', price = 0, status = 'Published', visibility = 'Public', drip_enabled = 0, duration = '4h 00m' } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'Course title is required' });
    const id = 'CRS-' + Math.floor(1000 + Math.random() * 9000);
    db.prepare(`INSERT INTO lms_courses (id, title, category, instructor, price, status, visibility, drip_enabled, enrolled_count, rating, duration) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 5.0, ?)`)
      .run(id, title, category, instructor, Number(price) || 0, status, visibility, drip_enabled ? 1 : 0, duration);
    const created = db.prepare('SELECT * FROM lms_courses WHERE id = ?').get(id);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

function updateCourse(req, res, next) {
  try {
    ensureLmsTables();
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM lms_courses WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ success: false, message: 'Course not found' });
    const { title = existing.title, status = existing.status, visibility = existing.visibility, price = existing.price } = req.body;
    db.prepare('UPDATE lms_courses SET title = ?, status = ?, visibility = ?, price = ? WHERE id = ?')
      .run(title, status, visibility, Number(price), id);
    res.json({ success: true, data: db.prepare('SELECT * FROM lms_courses WHERE id = ?').get(id) });
  } catch (err) {
    next(err);
  }
}

function deleteCourse(req, res, next) {
  try {
    ensureLmsTables();
    db.prepare('DELETE FROM lms_courses WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

function checkoutOrder(req, res, next) {
  try {
    ensureLmsTables();
    const { courseId, studentName = 'Aanya Patel', gateway = 'Razorpay', amount = 0, couponCode = '' } = req.body;
    const id = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
    db.prepare(`INSERT INTO lms_orders (id, course_id, student_name, gateway, amount, coupon_code, status) VALUES (?, ?, ?, ?, ?, ?, 'Paid')`)
      .run(id, courseId || 'CRS-1001', studentName, gateway, Number(amount) || 0, couponCode);
    if (courseId) {
      db.prepare(`UPDATE lms_courses SET enrolled_count = enrolled_count + 1 WHERE id = ?`).run(courseId);
    }
    const order = db.prepare('SELECT * FROM lms_orders WHERE id = ?').get(id);
    res.status(201).json({ success: true, message: `Payment confirmed via ${gateway}`, data: order });
  } catch (err) {
    next(err);
  }
}

function refundOrder(req, res, next) {
  try {
    ensureLmsTables();
    db.prepare(`UPDATE lms_orders SET status = 'Refunded' WHERE id = ?`).run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

function issueCertificate(req, res, next) {
  try {
    ensureLmsTables();
    const { studentName = 'Aanya Patel', courseTitle = 'Grade 8 Advanced Mathematics' } = req.body;
    const id = 'CERT-' + Math.floor(10000 + Math.random() * 90000);
    const issuedAt = new Date().toISOString().slice(0, 10);
    const qrCode = `https://schooldemomk.netlify.app/#/lms?verify=${id}`;
    db.prepare(`INSERT INTO lms_certificates (id, student_name, course_title, issued_at, qr_code, status) VALUES (?, ?, ?, ?, ?, 'Verified')`)
      .run(id, studentName, courseTitle, issuedAt, qrCode);
    const cert = db.prepare('SELECT * FROM lms_certificates WHERE id = ?').get(id);
    res.status(201).json({ success: true, data: cert });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getLmsOverview,
  createCourse,
  updateCourse,
  deleteCourse,
  checkoutOrder,
  refundOrder,
  issueCertificate
};
