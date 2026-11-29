require('dotenv').config();

const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Database
const db = new Database(path.join(__dirname, 'content.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS content (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK(type IN ('news','opportunity','media')),
  title TEXT NOT NULL,
  summary TEXT DEFAULT '',
  body TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  video_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK(status IN ('draft','published')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS content_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content_id INTEGER NOT NULL,
  image_url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(content_id) REFERENCES content(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gallery_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('tourism','agri','events','industry')),
  description TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS media_library (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('video','infographic')),
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  media_url TEXT NOT NULL,
  thumbnail_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

// Create initial admin
if (
  !db.prepare('SELECT id FROM admins WHERE username=?')
    .get(process.env.ADMIN_USERNAME || 'admin')
) {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'ChangeThisStrongPassword!';

  db.prepare(
    'INSERT INTO admins(username,password_hash) VALUES(?,?)'
  ).run(username, bcrypt.hashSync(password, 12));

  console.log(
    `Initial admin created: ${username}. Change credentials before deployment.`
  );
}

// Upload directory
fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });

// Multer configuration
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, path.join(__dirname, 'uploads'));
    },

    filename: (req, file, cb) => {
      cb(
        null,
        Date.now() + '-' +
        file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')
      );
    }
  }),

  limits: {
    fileSize: 25 * 1024 * 1024
  },

  fileFilter: (req, file, cb) => {
    const ok = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime))$/
      .test(file.mimetype);

    cb(
      ok ? null : new Error('Only image/video files are allowed'),
      ok
    );
  }
});

// Middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: {
    policy: 'cross-origin'
  }
}));

app.use(express.json({ limit: '1mb' }));

// CORS
const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',').map(value => value.trim()).filter(Boolean);

const allowedOrigins = new Set([
  'http://localhost:8000',
  'http://127.0.0.1:8000',
  ...configuredOrigins
]);

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization'
    );
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

// Session
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-only-change-this-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000
  }
}));

// Static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

// Public website files live in the repository root (one level above this server).
// Only expose the site's required files and folders; do not expose the whole repo.
const siteRoot = path.resolve(__dirname, '..');

app.use('/assets', express.static(path.join(siteRoot, 'assets')));
app.use('/PDF', express.static(path.join(siteRoot, 'PDF')));

const publicSiteFiles = [
  'styles.css',
  'site-app.js',
  'news.html',
  'province-intro (1).html',
  'favicon-full-logo (1).ico'
];

for (const file of publicSiteFiles) {
  app.get('/' + encodeURIComponent(file).replace(/%20/g, '%20'), (req, res, next) => {
    res.sendFile(path.join(siteRoot, file), err => {
      if (err) next(err);
    });
  });
}

// Main public website
app.get('/', (req, res, next) => {
  res.sendFile(path.join(siteRoot, 'index.html'), err => {
    if (err) next(err);
  });
});

// Serve admin page at /admin
app.get('/admin', (req, res) => {
  res.sendFile(
    path.join(__dirname, 'public', 'admin-index.html'),
    (err) => {
      if (err) {
        console.error('Admin page error:', err);
        if (!res.headersSent) {
          res.status(err.statusCode || 500).send(
            'فایل پنل مدیریت پیدا نشد: public/admin-index.html'
          );
        }
      }
    }
  );
});

// Authentication middleware
const auth = (req, res, next) => {
  req.session.admin
    ? next()
    : res.status(401).json({
        error: 'برای ادامه وارد پنل شوید.'
      });
};

// Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};

  const admin = db.prepare(
    'SELECT * FROM admins WHERE username=?'
  ).get(username || '');

  if (!admin || !bcrypt.compareSync(password || '', admin.password_hash)) {
    return res.status(401).json({
      error: 'نام کاربری یا رمز عبور نادرست است.'
    });
  }

  req.session.admin = {
    id: admin.id,
    username: admin.username
  };

  res.json({
    ok: true,
    username: admin.username
  });
});

// Logout
app.post('/api/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

// Session status
app.get('/api/session', (req, res) => {
  res.json({
    authenticated: !!req.session.admin,
    username: req.session.admin?.username || null
  });
});

// Content helpers
const getContentWithImages = (row) => {
  if (!row) return row;

  const images = db.prepare(`
    SELECT id, image_url, created_at
    FROM content_images
    WHERE content_id=?
    ORDER BY id ASC
  `).all(row.id);

  return { ...row, supplementary_images: images };
};

const contentExists = (id) => !!db.prepare(
  'SELECT id FROM content WHERE id=?'
).get(id);

// Get admin content
app.get('/api/admin/content', auth, (req, res) => {
  const { type = '', q = '' } = req.query;

  const rows = db.prepare(`
    SELECT *
    FROM content
    WHERE (?='' OR type=?)
      AND (title LIKE ? OR summary LIKE ?)
    ORDER BY updated_at DESC
  `).all(type, type, `%${q}%`, `%${q}%`);

  res.json(rows.map(getContentWithImages));
});

// Read supplementary images
app.get('/api/admin/content/:id/images', auth, (req, res) => {
  if (!contentExists(req.params.id)) {
    return res.status(404).json({ error: 'مورد پیدا نشد.' });
  }

  res.json(
    getContentWithImages({ id: Number(req.params.id) }).supplementary_images
  );
});

// Add supplementary image
app.post(
  '/api/admin/content/:id/images',
  auth,
  upload.single('file'),
  (req, res) => {
    if (!contentExists(req.params.id)) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ error: 'مورد پیدا نشد.' });
    }

    const imageUrl = req.file
      ? '/uploads/' + req.file.filename
      : (typeof req.body.image_url === 'string'
          ? req.body.image_url.trim()
          : '');

    if (!imageUrl) {
      return res.status(400).json({
        error: 'فایل یا آدرس تصویر الزامی است.'
      });
    }

    if (!req.file && !/^https?:\/\//i.test(imageUrl)) {
      return res.status(400).json({
        error: 'آدرس تصویر باید با http:// یا https:// شروع شود.'
      });
    }

    const result = db.prepare(`
      INSERT INTO content_images(content_id, image_url)
      VALUES(?, ?)
    `).run(req.params.id, imageUrl);

    res.status(201).json(
      db.prepare(
        'SELECT id, image_url, created_at FROM content_images WHERE id=?'
      ).get(result.lastInsertRowid)
    );
  }
);

// Delete supplementary image
app.delete('/api/admin/content/:id/images/:imageId', auth, (req, res) => {
  const image = db.prepare(`
    SELECT id, image_url
    FROM content_images
    WHERE id=? AND content_id=?
  `).get(req.params.imageId, req.params.id);

  if (!image) {
    return res.status(404).json({ error: 'تصویر پیدا نشد.' });
  }

  db.prepare('DELETE FROM content_images WHERE id=?').run(image.id);

  if (image.image_url.startsWith('/uploads/')) {
    const filename = path.basename(image.image_url);
    fs.unlink(path.join(__dirname, 'uploads', filename), () => {});
  }

  res.json({ ok: true });
});

// Create content
app.post('/api/admin/content', auth, (req, res) => {
  const {
    type,
    title,
    summary = '',
    body = '',
    image_url = '',
    video_url = '',
    status = 'draft'
  } = req.body || {};

  if (!['news', 'opportunity', 'media'].includes(type) || !title?.trim()) {
    return res.status(400).json({
      error: 'نوع و عنوان الزامی است.'
    });
  }

  if (!['draft', 'published'].includes(status)) {
    return res.status(400).json({
      error: 'وضعیت نامعتبر است.'
    });
  }

  const result = db.prepare(`
    INSERT INTO content(
      type, title, summary, body,
      image_url, video_url, status
    )
    VALUES(?,?,?,?,?,?,?)
  `).run(
    type,
    title.trim(),
    summary,
    body,
    image_url,
    video_url,
    status
  );

  res.status(201).json(
    getContentWithImages(
      db.prepare('SELECT * FROM content WHERE id=?')
        .get(result.lastInsertRowid)
    )
  );
});

// Update content
app.put('/api/admin/content/:id', auth, (req, res) => {
  const {
    type,
    title,
    summary = '',
    body = '',
    image_url = '',
    video_url = '',
    status = 'draft'
  } = req.body || {};

  if (
    !['news', 'opportunity', 'media'].includes(type) ||
    !title?.trim() ||
    !['draft', 'published'].includes(status)
  ) {
    return res.status(400).json({
      error: 'اطلاعات ورودی معتبر نیست.'
    });
  }

  const result = db.prepare(`
    UPDATE content
    SET type=?,
        title=?,
        summary=?,
        body=?,
        image_url=?,
        video_url=?,
        status=?,
        updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(
    type,
    title.trim(),
    summary,
    body,
    image_url,
    video_url,
    status,
    req.params.id
  );

  if (!result.changes) {
    return res.status(404).json({
      error: 'مورد پیدا نشد.'
    });
  }

  res.json(
    getContentWithImages(
      db.prepare('SELECT * FROM content WHERE id=?')
        .get(req.params.id)
    )
  );
});

// Delete content
app.delete('/api/admin/content/:id', auth, (req, res) => {
  const result = db.prepare(
    'DELETE FROM content WHERE id=?'
  ).run(req.params.id);

  result.changes
    ? res.json({ ok: true })
    : res.status(404).json({
        error: 'مورد پیدا نشد.'
      });
});

// Upload image/video
app.post(
  '/api/admin/upload',
  auth,
  upload.single('file'),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        error: 'فایلی انتخاب نشده است.'
      });
    }

    res.status(201).json({
      url: '/uploads/' + req.file.filename,
      filename: req.file.filename
    });
  }
);

// Public API
app.get('/api/public/content', (req, res) => {
  const type = ['news', 'opportunity', 'media'].includes(req.query.type)
    ? req.query.type
    : '';

  res.set('Cache-Control', 'no-store');

  res.json(
    db.prepare(`
      SELECT
        id, type, title, summary, body,
        image_url, video_url, created_at, updated_at
      FROM content
      WHERE status='published'
        AND (?='' OR type=?)
      ORDER BY created_at DESC
    `).all(type, type).map(getContentWithImages)
  );
});

// Independent public gallery API
const galleryCategories = ['tourism', 'agri', 'events', 'industry'];

app.get('/api/public/gallery', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(db.prepare(`
    SELECT id, title, category, description, image_url, sort_order, created_at
    FROM gallery_images ORDER BY sort_order ASC, id ASC
  `).all());
});

app.get('/api/admin/gallery', auth, (req, res) => {
  res.json(db.prepare(`
    SELECT id, title, category, description, image_url, sort_order, created_at
    FROM gallery_images ORDER BY sort_order ASC, id ASC
  `).all());
});

app.post('/api/admin/gallery', auth, upload.single('file'), (req, res) => {
  const { title = '', category = '', description = '' } = req.body || {};
  if (!title.trim() || !galleryCategories.includes(category)) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'عنوان و دسته‌بندی معتبر الزامی است.' });
  }
  if (!req.file) return res.status(400).json({ error: 'لطفاً تصویر را انتخاب کنید.' });
  const imageUrl = '/uploads/' + req.file.filename;
  const order = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM gallery_images').get().n;
  const result = db.prepare(`
    INSERT INTO gallery_images(title, category, description, image_url, sort_order)
    VALUES(?,?,?,?,?)
  `).run(title.trim(), category, description.trim(), imageUrl, order);
  res.status(201).json(db.prepare('SELECT id,title,category,description,image_url,sort_order FROM gallery_images WHERE id=?').get(result.lastInsertRowid));
});

app.put('/api/admin/gallery/:id', auth, upload.single('file'), (req, res) => {
  const current = db.prepare('SELECT * FROM gallery_images WHERE id=?').get(req.params.id);
  if (!current) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(404).json({ error: 'تصویر پیدا نشد.' });
  }
  const { title = current.title, category = current.category, description = current.description } = req.body || {};
  if (!title.trim() || !galleryCategories.includes(category)) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: 'عنوان و دسته‌بندی معتبر الزامی است.' });
  }
  const imageUrl = req.file ? '/uploads/' + req.file.filename : current.image_url;
  db.prepare(`UPDATE gallery_images SET title=?,category=?,description=?,image_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(title.trim(), category, description.trim(), imageUrl, req.params.id);
  if (req.file && current.image_url.startsWith('/uploads/')) {
    fs.unlink(path.join(__dirname, 'uploads', path.basename(current.image_url)), () => {});
  }
  res.json(db.prepare('SELECT id,title,category,description,image_url,sort_order FROM gallery_images WHERE id=?').get(req.params.id));
});

app.delete('/api/admin/gallery/:id', auth, (req, res) => {
  const current = db.prepare('SELECT * FROM gallery_images WHERE id=?').get(req.params.id);
  if (!current) return res.status(404).json({ error: 'تصویر پیدا نشد.' });
  db.prepare('DELETE FROM gallery_images WHERE id=?').run(req.params.id);
  if (current.image_url.startsWith('/uploads/')) fs.unlink(path.join(__dirname, 'uploads', path.basename(current.image_url)), () => {});
  res.json({ ok: true });
});

app.put('/api/admin/gallery-order', auth, (req, res) => {
  const ids = req.body && req.body.ids;
  if (!Array.isArray(ids) || ids.some(id => !Number.isInteger(Number(id)))) {
    return res.status(400).json({ error: 'ترتیب تصاویر معتبر نیست.' });
  }
  const update = db.prepare('UPDATE gallery_images SET sort_order=? WHERE id=?');
  db.transaction(values => values.forEach((id, index) => update.run(index, id)))(ids.map(Number));
  res.json({ ok: true });
});

// Independent multimedia library: videos and infographics
const mediaKinds = ['video', 'infographic'];

app.get('/api/public/media', (req, res) => {
  const kind = mediaKinds.includes(req.query.kind) ? req.query.kind : '';
  res.set('Cache-Control', 'no-store');
  res.json(db.prepare(`
    SELECT id, kind, title, description, media_url, thumbnail_url, sort_order, created_at
    FROM media_library
    WHERE status='published' AND (?='' OR kind=?)
    ORDER BY sort_order ASC, id DESC
  `).all(kind, kind));
});

app.get('/api/admin/media', auth, (req, res) => {
  const kind = mediaKinds.includes(req.query.kind) ? req.query.kind : '';
  res.json(db.prepare(`
    SELECT id, kind, title, description, media_url, thumbnail_url, status, sort_order, created_at
    FROM media_library
    WHERE (?='' OR kind=?)
    ORDER BY sort_order ASC, id DESC
  `).all(kind, kind));
});

const mediaUploadFields = upload.fields([
  { name: 'media_file', maxCount: 1 },
  { name: 'thumbnail_file', maxCount: 1 }
]);

app.post('/api/admin/media', auth, mediaUploadFields, (req, res) => {
  const files = req.files || {};
  const mediaFile = files.media_file && files.media_file[0];
  const thumbnailFile = files.thumbnail_file && files.thumbnail_file[0];
  const { kind, title = '', description = '', status = 'published' } = req.body || {};

  const validFile = mediaFile && (
    kind === 'video'
      ? mediaFile.mimetype.startsWith('video/')
      : kind === 'infographic' && mediaFile.mimetype.startsWith('image/')
  );

  if (!mediaKinds.includes(kind) || !title.trim() || !['published', 'draft'].includes(status) || !validFile) {
    [mediaFile, thumbnailFile].filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
    return res.status(400).json({ error: 'نوع رسانه، عنوان و فایل معتبر الزامی است.' });
  }
  if (thumbnailFile && !thumbnailFile.mimetype.startsWith('image/')) {
    [mediaFile, thumbnailFile].forEach(file => fs.unlink(file.path, () => {}));
    return res.status(400).json({ error: 'تصویر کاور باید فایل تصویری باشد.' });
  }

  const mediaUrl = '/uploads/' + mediaFile.filename;
  const thumbnailUrl = thumbnailFile ? '/uploads/' + thumbnailFile.filename : '';
  const order = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM media_library WHERE kind=?').get(kind).n;
  const result = db.prepare(`
    INSERT INTO media_library(kind, title, description, media_url, thumbnail_url, status, sort_order)
    VALUES(?,?,?,?,?,?,?)
  `).run(kind, title.trim(), description.trim(), mediaUrl, thumbnailUrl, status, order);

  res.status(201).json(db.prepare('SELECT * FROM media_library WHERE id=?').get(result.lastInsertRowid));
});

app.put('/api/admin/media/:id', auth, mediaUploadFields, (req, res) => {
  const current = db.prepare('SELECT * FROM media_library WHERE id=?').get(req.params.id);
  const files = req.files || {};
  const mediaFile = files.media_file && files.media_file[0];
  const thumbnailFile = files.thumbnail_file && files.thumbnail_file[0];

  if (!current) {
    [mediaFile, thumbnailFile].filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
    return res.status(404).json({ error: 'رسانه پیدا نشد.' });
  }

  const kind = req.body.kind || current.kind;
  const title = (req.body.title || current.title).trim();
  const description = req.body.description ?? current.description;
  const status = req.body.status || current.status;

  if (!mediaKinds.includes(kind) || !title || !['published', 'draft'].includes(status)) {
    [mediaFile, thumbnailFile].filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
    return res.status(400).json({ error: 'اطلاعات رسانه معتبر نیست.' });
  }
  if (mediaFile) {
    const valid = kind === 'video'
      ? mediaFile.mimetype.startsWith('video/')
      : mediaFile.mimetype.startsWith('image/');
    if (!valid) {
      [mediaFile, thumbnailFile].filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
      return res.status(400).json({ error: kind === 'video' ? 'فایل انتخابی باید ویدئو باشد.' : 'فایل انتخابی باید تصویر باشد.' });
    }
  }
  if (thumbnailFile && !thumbnailFile.mimetype.startsWith('image/')) {
    [mediaFile, thumbnailFile].filter(Boolean).forEach(file => fs.unlink(file.path, () => {}));
    return res.status(400).json({ error: 'تصویر کاور باید فایل تصویری باشد.' });
  }

  const mediaUrl = mediaFile ? '/uploads/' + mediaFile.filename : current.media_url;
  const thumbnailUrl = thumbnailFile ? '/uploads/' + thumbnailFile.filename : current.thumbnail_url;
  db.prepare(`
    UPDATE media_library
    SET kind=?, title=?, description=?, media_url=?, thumbnail_url=?, status=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(kind, title, description, mediaUrl, thumbnailUrl, status, req.params.id);

  if (mediaFile && current.media_url.startsWith('/uploads/')) {
    fs.unlink(path.join(__dirname, 'uploads', path.basename(current.media_url)), () => {});
  }
  if (thumbnailFile && current.thumbnail_url.startsWith('/uploads/')) {
    fs.unlink(path.join(__dirname, 'uploads', path.basename(current.thumbnail_url)), () => {});
  }

  res.json(db.prepare('SELECT * FROM media_library WHERE id=?').get(req.params.id));
});

app.delete('/api/admin/media/:id', auth, (req, res) => {
  const current = db.prepare('SELECT * FROM media_library WHERE id=?').get(req.params.id);
  if (!current) return res.status(404).json({ error: 'رسانه پیدا نشد.' });
  db.prepare('DELETE FROM media_library WHERE id=?').run(req.params.id);
  [current.media_url, current.thumbnail_url].forEach(url => {
    if (url && url.startsWith('/uploads/')) {
      fs.unlink(path.join(__dirname, 'uploads', path.basename(url)), () => {});
    }
  });
  res.json({ ok: true });
});

app.put('/api/admin/media-order', auth, (req, res) => {
  const { ids, kind } = req.body || {};
  if (!mediaKinds.includes(kind) || !Array.isArray(ids) || ids.some(id => !Number.isInteger(Number(id)))) {
    return res.status(400).json({ error: 'ترتیب رسانه‌ها معتبر نیست.' });
  }
  const update = db.prepare('UPDATE media_library SET sort_order=? WHERE id=? AND kind=?');
  db.transaction(values => values.forEach((id, index) => update.run(index, id, kind)))(ids.map(Number));
  res.json({ ok: true });
});

// Server time endpoint: one authoritative timestamp for the public site's Tehran clock.
// The ISO timestamp is UTC; the browser formats it explicitly in Asia/Tehran.
app.get('/api/time', (req, res) => {
  // Public read-only clock endpoint used by the public website on port 8000.
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    'Access-Control-Allow-Origin': '*'
  });
  res.json({ now: new Date().toISOString() });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

// Public contact requests. Requests are stored separately from website content.
db.exec(`
CREATE TABLE IF NOT EXISTS contact_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  organization TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  consent INTEGER NOT NULL DEFAULT 1 CHECK(consent IN (0,1)),
  status TEXT NOT NULL DEFAULT 'new'
    CHECK(status IN ('new','reviewing','answered','closed')),
  internal_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_contact_requests_created
  ON contact_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_requests_status
  ON contact_requests(status, created_at DESC);
`);

// Short-lived, one-use server-side arithmetic challenge tokens.
// This prevents bypassing the form's client-side JavaScript check, but is not
// a replacement for Cloudflare Turnstile/reCAPTCHA against sophisticated bots.
const contactChallenges = new Map();
const contactRateBuckets = new Map();

function cleanExpiredBuckets(now = Date.now()) {
  for (const [key, bucket] of contactRateBuckets) {
    if (now >= bucket.resetAt) contactRateBuckets.delete(key);
  }
}

function consumeRateLimit(key, max, windowMs) {
  const now = Date.now();
  cleanExpiredBuckets(now);
  let bucket = contactRateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    contactRateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  return { allowed: bucket.count <= max, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
}

function getClientKey(req) {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 100);
}

function asciiDigits(value) {
  return String(value || '')
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}

function persianDigits(value) {
  return String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
}

function makeContactReference() {
  const date = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `CT-${date}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// A fresh challenge is issued by the server; the expected answer is never sent.
app.get('/api/public/contact-captcha', (req, res) => {
  const clientKey = getClientKey(req);
  const limit = consumeRateLimit(`captcha:${clientKey}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) {
    res.set('Retry-After', String(limit.retryAfter));
    return res.status(429).json({ error: 'تعداد درخواست‌های تأیید امنیتی بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.' });
  }
  const now = Date.now();
  for (const [token, item] of contactChallenges) {
    if (item.expiresAt <= now) contactChallenges.delete(token);
  }
  const first = crypto.randomInt(2, 10);
  const second = crypto.randomInt(2, 10);
  const token = crypto.randomBytes(24).toString('hex');
  contactChallenges.set(token, {
    answer: String(first + second),
    clientKey,
    expiresAt: now + 5 * 60 * 1000
  });
  res.set('Cache-Control', 'no-store');
  res.json({ token, question: `${persianDigits(first)} + ${persianDigits(second)} = ؟` });
});

app.post('/api/public/contact-requests', (req, res) => {
  const body = req.body || {};
  const websiteTrap = typeof body.website === 'string' ? body.website.trim() : '';
  // Quietly discard automated submissions that fill the hidden field.
  if (websiteTrap) return res.status(202).json({ ok: true });

  const clientKey = getClientKey(req);
  const rate = consumeRateLimit(`contact:${clientKey}`, 5, 60 * 60 * 1000);
  if (!rate.allowed) {
    res.set('Retry-After', String(rate.retryAfter));
    return res.status(429).json({ error: 'تعداد درخواست‌های ثبت‌شده از این اتصال بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.' });
  }

  const token = typeof body.captcha_token === 'string' ? body.captcha_token : '';
  const challenge = token ? contactChallenges.get(token) : null;
  if (token) contactChallenges.delete(token); // one-time use, including wrong answers
  const answer = asciiDigits(body.captcha_answer).trim();
  if (!challenge || challenge.expiresAt < Date.now() || challenge.clientKey !== clientKey || answer !== challenge.answer) {
    return res.status(400).json({ error: 'تأیید امنیتی معتبر نیست یا زمان آن به پایان رسیده است. لطفاً مرحله تأیید امنیتی را دوباره انجام دهید.', code: 'CONTACT_CAPTCHA_INVALID' });
  }

  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const mobile = asciiDigits(body.mobile).replace(/[\s\-()]/g, '').trim();
  const organization = typeof body.organization === 'string' ? body.organization.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const consent = body.consent === true;
  const startedAt = Number(body.form_started_at);
  const allowedSubjects = [
    'سرمایه‌گذاری و دریافت مشاوره',
    'پیگیری مجوز سرمایه‌گذاری',
    'معرفی فرصت‌های سرمایه‌گذاری',
    'موانع و مشکلات سرمایه‌گذاری',
    'سایر موارد'
  ];

  if (!fullName || fullName.length > 100 || !/^09\d{9}$/.test(mobile) ||
      organization.length > 150 || !allowedSubjects.includes(subject) ||
      message.length < 10 || message.length > 3000 || !consent ||
      !Number.isFinite(startedAt) || startedAt > Date.now() + 60000 || Date.now() - startedAt < 2500) {
    return res.status(400).json({ error: 'اطلاعات فرم معتبر نیست. لطفاً فیلدها را بررسی و دوباره ارسال کنید.' });
  }

  let reference = makeContactReference();
  while (db.prepare('SELECT 1 FROM contact_requests WHERE reference=?').get(reference)) {
    reference = makeContactReference();
  }
  const result = db.prepare(`
    INSERT INTO contact_requests(
      reference, full_name, mobile, organization, subject, message, consent
    ) VALUES(?,?,?,?,?,?,1)
  `).run(reference, fullName, mobile, organization, subject, message);

  res.status(201).json({ ok: true, id: result.lastInsertRowid, reference });
});

// Authenticated administration API: personal information is never public.
app.get('/api/admin/contact-requests', auth, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  const status = ['new', 'reviewing', 'answered', 'closed'].includes(req.query.status) ? req.query.status : '';
  const rows = db.prepare(`
    SELECT id, reference, full_name, mobile, organization, subject, message,
           status, internal_note, created_at, updated_at
    FROM contact_requests
    WHERE (?='' OR status=?)
      AND (?='' OR reference LIKE ? OR full_name LIKE ? OR mobile LIKE ?
           OR organization LIKE ? OR subject LIKE ? OR message LIKE ?)
    ORDER BY created_at DESC, id DESC
    LIMIT 200
  `).all(status, status, q, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  res.set('Cache-Control', 'no-store');
  res.json(rows);
});

app.patch('/api/admin/contact-requests/:id', auth, (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT id FROM contact_requests WHERE id=?').get(id);
  if (!current) return res.status(404).json({ error: 'درخواست پیدا نشد.' });
  const status = req.body?.status;
  const internalNote = typeof req.body?.internal_note === 'string' ? req.body.internal_note.trim() : '';
  if (!['new', 'reviewing', 'answered', 'closed'].includes(status) || internalNote.length > 2000) {
    return res.status(400).json({ error: 'وضعیت یا یادداشت داخلی معتبر نیست.' });
  }
  db.prepare(`
    UPDATE contact_requests
    SET status=?, internal_note=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).run(status, internalNote, id);
  res.json(db.prepare(`
    SELECT id, reference, full_name, mobile, organization, subject, message,
           status, internal_note, created_at, updated_at
    FROM contact_requests WHERE id=?
  `).get(id));
});

// Start server
app.listen(PORT, () => {
  console.log(`Admin portal listening on http://localhost:${PORT}`);
});