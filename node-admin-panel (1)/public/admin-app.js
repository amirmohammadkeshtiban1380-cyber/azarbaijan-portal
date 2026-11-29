
const $ = s => document.querySelector(s);
const login = $('#login');
const app = $('#app');
const form = $('#contentForm');

let data = [];

async function api(url, opt = {}) {
  const r = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(opt.headers || {})
    },
    ...opt
  });

  const j = await r.json().catch(() => ({}));

  if (!r.ok) {
    throw Error(j.error || 'خطا در ارتباط با سرور');
  }

  return j;
}

// بازنشانی فرم بدون تداخل با فیلدی به نام reset
function resetForm(targetForm) {
  HTMLFormElement.prototype.reset.call(targetForm);
}

async function init() {
  try {
    const s = await api('/api/session');

    if (s.authenticated) {
      showApp();
    } else {
      showLogin();
    }
  } catch (err) {
    showLogin();
  }
}

function showLogin() {
  app.hidden = true;
  login.hidden = false;
}

function showApp() {
  login.hidden = true;
  app.hidden = false;
  load();
}

async function load() {
  try {
    data = await api(
      '/api/admin/content?type=' +
      encodeURIComponent($('#filter').value) +
      '&q=' +
      encodeURIComponent($('#search').value)
    );

    $('#countAll').textContent = data.length;

    $('#countPublished').textContent =
      data.filter(x => x.status === 'published').length;

    $('#countDraft').textContent =
      data.filter(x => x.status === 'draft').length;

    $('#items').innerHTML = data.map(x => `
      <article class="item">
        <strong>${esc(x.title)}</strong>

        <small>
          ${typeName(x.type)} ·
          <span class="status ${x.status}">
            ${x.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
          </span>
        </small>

        <div class="buttons">
          <button onclick="editItem(${x.id})">ویرایش</button>
          <button class="secondary" onclick="delItem(${x.id})">حذف</button>
        </div>
      </article>
    `).join('') || '<p class="hint">محتوایی یافت نشد.</p>';

  } catch (err) {
    $('#items').innerHTML =
      `<p class="error">${esc(err.message)}</p>`;
  }
}

function typeName(t) {
  return {
    news: 'خبر',
    opportunity: 'فرصت سرمایه‌گذاری',
    media: 'رسانه'
  }[t] || t;
}

function esc(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function renderSupplementaryImages(images = []) {
  const list = $('#supplementaryList');
  if (!list) return;
  list.innerHTML = images.map(img => `
    <div class="supplementary-image" data-image-id="${img.id}">
      <a href="${esc(img.image_url)}" target="_blank" rel="noopener">${esc(img.image_url)}</a>
      <button type="button" class="secondary remove-supplementary" data-image-id="${img.id}">حذف عکس</button>
    </div>
  `).join('') || '<p class="hint">هنوز عکس فرعی اضافه نشده است.</p>';
}

async function refreshSupplementaryImages(contentId) {
  const images = await api(`/api/admin/content/${contentId}/images`);
  renderSupplementaryImages(images);
  return images;
}

async function addSupplementaryImage(contentId, { file, imageUrl } = {}) {
  let result;
  if (file) {
    const fd = new FormData();
    fd.append('file', file);
    const response = await fetch(`/api/admin/content/${contentId}/images`, {
      method: 'POST',
      body: fd
    });
    result = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(result.error || 'خطا در بارگذاری عکس فرعی');
  } else {
    result = await api(`/api/admin/content/${contentId}/images`, {
      method: 'POST',
      body: JSON.stringify({ image_url: imageUrl })
    });
  }
  await refreshSupplementaryImages(contentId);
  return result;
}

// ورود مدیر
$('#loginForm').onsubmit = async e => {
  e.preventDefault();

  const message = $('#loginMessage') || $('#loginError');

  if (message) {
    message.textContent = '';
    message.className = 'login-message';
  }

  const submit = e.target.querySelector(
    'button[type="submit"], button:not([type])'
  );

  if (submit) submit.disabled = true;

  try {
    await api('/api/login', {
      method: 'POST',
      body: JSON.stringify(
        Object.fromEntries(new FormData(e.target))
      )
    });

    if (message) {
      message.textContent = 'ورود موفق بود';
      message.classList.add('success');
    }

    resetForm(e.target);

    setTimeout(() => {
      showApp();
    }, 650);

  } catch (err) {
    if (message) {
      message.textContent =
        'نام کاربری یا رمز عبور اشتباه است';

      message.classList.add('error');
    }

  } finally {
    if (submit) submit.disabled = false;
  }
};

// خروج مدیر
$('#logout').onclick = async () => {
  try {
    await api('/api/logout', {
      method: 'POST'
    });
  } finally {
    location.reload();
  }
};

// ثبت یا ویرایش محتوا
form.onsubmit = async e => {
  e.preventDefault();

  const o = Object.fromEntries(new FormData(form));
  const id = o.id;

  delete o.id;

  try {
    const saved = await api(
      id
        ? '/api/admin/content/' + id
        : '/api/admin/content',
      {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(o)
      }
    );

    // Keep the newly created item selected so supplementary photos can be added immediately.
    form.elements.id.value = saved.id;
    $('#formTitle').textContent = 'ویرایش محتوا';
    renderSupplementaryImages(saved.supplementary_images || []);

    $('#message').textContent = 'محتوا با موفقیت ذخیره شد.';
    $('#message').className = 'success';

    await load();

  } catch (err) {
    $('#message').textContent = err.message;
    $('#message').className = 'error';
  }
};

// آماده کردن فرم برای محتوای جدید
$('#reset').onclick = () => {
  resetForm(form);

  form.elements.id.value = '';

  $('#formTitle').textContent = 'ثبت محتوای جدید';
  $('#message').textContent = '';
  $('#supplementaryMessage').textContent = '';
  renderSupplementaryImages([]);
};

// جست‌وجو و فیلتر
$('#filter').onchange = () => load();
$('#search').oninput = () => load();

// بارگذاری تصویر یا ویدئو
$('#upload').onchange = async e => {
  const f = e.target.files[0];

  if (!f) return;

  const fd = new FormData();
  fd.append('file', f);

  try {
    const r = await fetch('/api/admin/upload', {
      method: 'POST',
      body: fd
    });

    const j = await r.json();

    if (!r.ok) {
      throw Error(j.error || 'خطا در بارگذاری فایل');
    }

    if (f.type.startsWith('image/')) {
      form.elements.image_url.value = j.url;
    } else {
      form.elements.video_url.value = j.url;
    }

    $('#uploadResult').textContent =
      'بارگذاری با موفقیت انجام شد: ' + j.url;

  } catch (err) {
    $('#uploadResult').textContent = err.message;
  }
};

// ویرایش محتوا
window.editItem = id => {
  const x = data.find(y => y.id === id);

  if (!x) return;

  for (const k of [
    'id',
    'type',
    'title',
    'summary',
    'body',
    'image_url',
    'video_url',
    'status'
  ]) {
    form.elements[k].value = x[k] || '';
  }

  $('#formTitle').textContent = 'ویرایش محتوا';
  $('#message').textContent = '';
  renderSupplementaryImages(x.supplementary_images || []);
  $('#supplementaryMessage').textContent = '';
};

// حذف محتوا
window.delItem = async id => {
  if (!confirm('این محتوا حذف شود؟')) return;

  try {
    await api('/api/admin/content/' + id, {
      method: 'DELETE'
    });

    $('#message').textContent = 'محتوا حذف شد.';

    await load();

  } catch (err) {
    alert(err.message);
  }
};

// Supplementary image upload / URL add / per-image delete
$('#uploadSupplementary').onclick = async () => {
  const contentId = form.elements.id.value;
  const file = $('#supplementaryFile').files[0];
  const message = $('#supplementaryMessage');
  if (!contentId) {
    message.textContent = 'ابتدا خبر را ذخیره کنید.';
    message.className = 'hint';
    return;
  }
  if (!file) {
    message.textContent = 'ابتدا یک تصویر از کامپیوتر انتخاب کنید.';
    message.className = 'error';
    return;
  }
  try {
    await addSupplementaryImage(contentId, { file });
    $('#supplementaryFile').value = '';
    message.textContent = 'عکس فرعی با موفقیت اضافه شد.';
    message.className = 'success';
    // Update cached item so list/edit data stays consistent.
    const item = data.find(v => String(v.id) === String(contentId));
    if (item) item.supplementary_images = await api(`/api/admin/content/${contentId}/images`);
  } catch (err) {
    message.textContent = err.message;
    message.className = 'error';
  }
};

$('#addSupplementaryUrl').onclick = async () => {
  const contentId = form.elements.id.value;
  const imageUrl = $('#supplementaryUrl').value.trim();
  const message = $('#supplementaryMessage');
  if (!contentId) {
    message.textContent = 'ابتدا خبر را ذخیره کنید.';
    message.className = 'hint';
    return;
  }
  if (!imageUrl) {
    message.textContent = 'لینک مستقیم تصویر را وارد کنید.';
    message.className = 'error';
    return;
  }
  try {
    await addSupplementaryImage(contentId, { imageUrl });
    $('#supplementaryUrl').value = '';
    message.textContent = 'لینک عکس با موفقیت اضافه شد.';
    message.className = 'success';
    const item = data.find(v => String(v.id) === String(contentId));
    if (item) item.supplementary_images = await api(`/api/admin/content/${contentId}/images`);
  } catch (err) {
    message.textContent = err.message;
    message.className = 'error';
  }
};

$('#supplementaryList').onclick = async e => {
  const button = e.target.closest('.remove-supplementary');
  if (!button) return;
  const contentId = form.elements.id.value;
  const imageId = button.dataset.imageId;
  if (!contentId || !confirm('این عکس فرعی حذف شود؟')) return;
  try {
    await api(`/api/admin/content/${contentId}/images/${imageId}`, { method: 'DELETE' });
    await refreshSupplementaryImages(contentId);
    const item = data.find(v => String(v.id) === String(contentId));
    if (item) item.supplementary_images = await api(`/api/admin/content/${contentId}/images`);
    $('#supplementaryMessage').textContent = 'عکس فرعی حذف شد.';
    $('#supplementaryMessage').className = 'success';
  } catch (err) {
    $('#supplementaryMessage').textContent = err.message;
    $('#supplementaryMessage').className = 'error';
  }
};

init();
