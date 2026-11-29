
const $ = s => document.querySelector(s);
const login = $('#login');
const app = $('#app');
const form = $('#contentForm');

let data = [];
const pageState = {content:1,gallery:1,media:1};
function pageSlice(list, key, targetId, renderOne){const size=8,total=Math.max(1,Math.ceil(list.length/size));pageState[key]=Math.min(pageState[key],total);const start=(pageState[key]-1)*size;const host=document.getElementById(targetId);host.innerHTML=list.slice(start,start+size).map(renderOne).join('')||'<p class="hint">موردی یافت نشد.</p>';const pager=document.getElementById(key+'Pagination');if(pager)pager.innerHTML=total>1?`<button type="button" ${pageState[key]===1?'disabled':''} data-page="${pageState[key]-1}">قبلی</button><span class="page-info">صفحه ${pageState[key]} از ${total} · ${list.length} مورد</span><button type="button" ${pageState[key]===total?'disabled':''} data-page="${pageState[key]+1}">بعدی</button>`:`<span class="page-info">${list.length} مورد</span>`;if(pager)pager.querySelectorAll('button').forEach(b=>b.onclick=()=>{pageState[key]=Number(b.dataset.page);if(key==='content')renderContentList();if(key==='gallery')window.renderGalleryList?.();if(key==='media')window.renderMediaList?.();});}

function persianDate(value) {
  if (!value) return '—';
  const raw = String(value);
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    timeZone: 'Asia/Tehran'
  }).format(date).replace(/[\u200e\u200f]/g, '');
}
function normalizePersianDate(value) {
  return String(value || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[-.]/g, '/').replace(/\s/g, '');
}

function renderLists(){if(window.renderAdminLists)window.renderAdminLists();}

async function api(url, opt = {}) {
  const r = await fetch(url, {
    credentials: 'same-origin',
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
  if (typeof window.reloadGallery === 'function') window.reloadGallery();
  if (typeof window.reloadMedia === 'function') window.reloadMedia();
}

async function load() {
  try {
    data = await api(
      '/api/admin/content?type=' +
      encodeURIComponent($('#filter').value) +
      '&q=' +
      encodeURIComponent($('#search').value)
    );

    $('#countAll').textContent = data.length.toLocaleString('fa-IR');

    $('#countPublished').textContent = data.filter(x => x.status === 'published').length.toLocaleString('fa-IR');

    $('#countDraft').textContent = data.filter(x => x.status === 'draft').length.toLocaleString('fa-IR');

    renderContentList();

  } catch (err) {
    $('#items').innerHTML =
      `<p class="error">${esc(err.message)}</p>`;
  }
}

function renderContentList(){const date=normalizePersianDate($('#contentDate')?.value||'');const filtered=data.filter(x=>!date||normalizePersianDate(persianDate(x.created_at||x.updated_at))===date);pageSlice(filtered,'content','items',x=>`<article class="item"><strong>${esc(x.title)}</strong><small>${typeName(x.type)} · <span class="status ${x.status}">${x.status==='published'?'منتشرشده':'پیش‌نویس'}</span> · تاریخ ایجاد: ${esc(persianDate(x.created_at))}</small><div class="buttons"><button onclick="editItem(${x.id})">ویرایش</button><button class="secondary" onclick="delItem(${x.id})">حذف</button></div></article>`);}
window.renderAdminLists=renderContentList;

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
$('#filter').onchange = () => {pageState.content=1;load();};
$('#search').oninput = () => {pageState.content=1;load();};
$('#contentDate')?.addEventListener('input',()=>{pageState.content=1;renderContentList();});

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

/* ===== مدیریت مستقل گالری تصاویر: ذخیره روی سرور ===== */
(function(){
 const $=id=>document.getElementById(id);
 const form=$('galleryForm');
 if(!form) return;
 const categories=['tourism','agri','events','industry'];
 let items=[];
 let previewUrl='';

 async function request(url, options={}){
   const response=await fetch(url, {
     credentials: 'same-origin',
     ...options
   });
   const result=await response.json().catch(()=>({}));
   if(!response.ok) throw new Error(result.error||'ارتباط با سرور برقرار نشد.');
   return result;
 }
 function escapeHtml(value=''){
   return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 }
 function reset(){
   form.reset();
   $('galleryId').value='';
   $('galleryPreview').hidden=true;
   $('galleryPreview').removeAttribute('src');
   $('galleryMessage').textContent='';
   previewUrl='';
 }
 function render(){
   $('galleryCount').textContent=items.length+' تصویر';
   const q=($('gallerySearch')?.value||'').trim().toLowerCase(),date=normalizePersianDate($('galleryDate')?.value||'');const filtered=items.filter(x=>(!q||(x.title||'').toLowerCase().includes(q))&&(!date||normalizePersianDate(persianDate(x.created_at))===date));
   pageSlice(filtered,'gallery','galleryAdminList',(x)=>{const i=items.findIndex(v=>v.id===x.id);return `
    <article class="gallery-admin-item">
      <img src="${escapeHtml(x.image_url)}" alt="">
      <div><b>${escapeHtml(x.title)}</b>
        <small>${escapeHtml(({tourism:'جاذبه‌های گردشگری',agri:'کشاورزی و صنایع غذایی',events:'رویدادها و همایش‌ها',industry:'گالری صنعتی و تولیدی'})[x.category]||'')} · تاریخ ایجاد: ${escapeHtml(persianDate(x.created_at))}</small>
        <div class="gallery-admin-actions">
          <button type="button" onclick="editGallery(${x.id})">ویرایش</button>
          <button type="button" class="move" onclick="moveGallery(${x.id},-1)" ${i===0?'disabled':''}>↑</button>
          <button type="button" class="move" onclick="moveGallery(${x.id},1)" ${i===items.length-1?'disabled':''}>↓</button>
          <button type="button" class="danger" onclick="deleteGallery(${x.id})">حذف</button>
        </div>
      </div>
    </article>`;});
 }
 async function load(){
   try{
     items=await request('/api/admin/gallery');
     $('countImages').textContent=items.length.toLocaleString('fa-IR');render();
   }catch(err){
     $('galleryAdminList').innerHTML='<p class="error">'+escapeHtml(err.message)+'</p>';
   }
 }
 $('galleryImage').addEventListener('change',e=>{
   const file=e.target.files&&e.target.files[0];
   if(!file)return;
   if(!file.type.startsWith('image/')){alert('لطفاً فایل تصویری انتخاب کنید.');e.target.value='';return;}
   if(file.size>25*1024*1024){alert('حجم تصویر باید کمتر از ۲۵ مگابایت باشد.');e.target.value='';return;}
   if(previewUrl) URL.revokeObjectURL(previewUrl);
   previewUrl=URL.createObjectURL(file);
   $('galleryPreview').src=previewUrl;
   $('galleryPreview').hidden=false;
 });
 window.editGallery=id=>{
   const x=items.find(v=>Number(v.id)===Number(id));if(!x)return;
   $('galleryId').value=x.id;
   $('galleryTitle').value=x.title||'';
   $('galleryCategory').value=x.category;
   $('galleryDescription').value=x.description||'';
   $('galleryImage').value='';
   $('galleryPreview').src=x.image_url;
   $('galleryPreview').hidden=false;
   previewUrl='';
   $('galleryMessage').textContent='برای حفظ تصویر فعلی، فایل جدید انتخاب نکنید.';
   window.scrollTo({top:$('galleryAdminPanel').offsetTop-20,behavior:'smooth'});
 };
 window.deleteGallery=async id=>{
   if(!confirm('این تصویر از گالری حذف شود؟'))return;
   try{
     await request('/api/admin/gallery/'+id,{method:'DELETE'});
     await load();reset();
     $('galleryMessage').textContent='تصویر حذف شد.';
   }catch(err){$('galleryMessage').textContent=err.message;}
 };
 window.moveGallery=async(id,delta)=>{
   const from=items.findIndex(x=>Number(x.id)===Number(id)),to=from+delta;
   if(from<0||to<0||to>=items.length)return;
   const reordered=[...items];
   [reordered[from],reordered[to]]=[reordered[to],reordered[from]];
   try{
     await request('/api/admin/gallery-order',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:reordered.map(x=>x.id)})});
     items=reordered;render();
   }catch(err){$('galleryMessage').textContent=err.message;}
 };
 form.addEventListener('submit',async e=>{
   e.preventDefault();
   const id=$('galleryId').value;
   const file=$('galleryImage').files[0];
   if(!id&&!file){$('galleryMessage').textContent='برای ثبت تصویر جدید، یک تصویر انتخاب کنید.';return;}
   const fd=new FormData();
   fd.append('title',$('galleryTitle').value.trim());
   fd.append('category',$('galleryCategory').value);
   fd.append('description',$('galleryDescription').value.trim());
   if(file)fd.append('file',file);
   const button=form.querySelector('button[type="submit"]');
   if(button)button.disabled=true;
   try{
     await request(id?'/api/admin/gallery/'+id:'/api/admin/gallery',{method:id?'PUT':'POST',body:fd});
     await load();reset();
     $('galleryMessage').textContent='تصویر با موفقیت روی سرور ذخیره شد و در گالری سایت نمایش داده می‌شود.';
   }catch(err){$('galleryMessage').textContent=err.message;}
   finally{if(button)button.disabled=false;}
 });
 $('galleryClear').addEventListener('click',reset);
 ['gallerySearch','galleryDate'].forEach(id=>$(id)?.addEventListener('input',()=>{pageState.gallery=1;render();}));
 window.renderGalleryList = render;
 window.reloadGallery = load;
 // The first request may happen before login; showApp() retries after authentication.
 load();
})();


/* ===== مدیریت مستقل فیلم و اینفوگرافی ===== */
(function () {
  const byId = id => document.getElementById(id);
  const form = byId('mediaForm');
  if (!form) return;

  let items = [];
  let previewUrl = '';

  async function request(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', ...options });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'ارتباط با سرور برقرار نشد.');
    return result;
  }

  function esc(value = '') {
    return String(value).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function kindLabel(kind) {
    return kind === 'video' ? 'فیلم و ویدئو' : 'اینفوگرافی';
  }

  function updateFileFields() {
    const kind = byId('mediaKind').value;
    const isVideo = kind === 'video';
    byId('mediaFileLabel').firstChild.textContent = isVideo ? 'انتخاب فایل ویدئو' : 'انتخاب تصویر اینفوگرافی';
    byId('mediaFile').accept = isVideo
      ? 'video/mp4,video/webm,video/quicktime'
      : 'image/*';
    byId('mediaThumbnailLabel').hidden = !isVideo;
    byId('mediaFile').required = !byId('mediaId').value;
    byId('mediaFile').value = '';
    byId('mediaThumbnail').value = '';
    clearPreview();
  }

  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    byId('mediaPreview').innerHTML = '';
    byId('mediaPreviewWrap').hidden = true;
  }

  function reset() {
    form.reset();
    byId('mediaId').value = '';
    byId('mediaStatus').value = 'published';
    clearPreview();
    updateFileFields();
    byId('mediaMessage').textContent = '';
  }

  function render() {
    const q=(byId('mediaSearch')?.value||'').trim().toLowerCase(),date=normalizePersianDate(byId('mediaDate')?.value||'');const filtered=items.filter(x=>(!q||(x.title||'').toLowerCase().includes(q))&&(!date||normalizePersianDate(persianDate(x.created_at))===date));
    byId('mediaCount').textContent = items.length + ' مورد';
    pageSlice(filtered,'media','mediaAdminList',(item) => { const index=items.findIndex(x=>x.id===item.id);
      const visual = item.kind === 'video'
        ? (item.thumbnail_url
            ? `<img src="${esc(item.thumbnail_url)}" alt="">`
            : `<div class="gallery-admin-preview">ویدئو</div>`)
        : `<img src="${esc(item.media_url)}" alt="">`;
      return `
        <article class="gallery-admin-item">
          ${visual}
          <div>
            <b>${esc(item.title)}</b>
            <small>${kindLabel(item.kind)} · ${item.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'} · تاریخ ایجاد: ${esc(persianDate(item.created_at))}</small>
            <div class="gallery-admin-actions">
              <button type="button" onclick="editMedia(${item.id})">ویرایش</button>
              <button type="button" class="move" onclick="moveMedia(${item.id},-1)" ${index === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="move" onclick="moveMedia(${item.id},1)" ${index === filtered.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="danger" onclick="deleteMedia(${item.id})">حذف</button>
            </div>
          </div>
        </article>`;
    });
  }

  window.renderMediaList=render;
  async function load() {
    try {
      const kind = byId('mediaFilter').value;
      items = await request('/api/admin/media' + (kind ? '?kind=' + encodeURIComponent(kind) : ''));
      byId('countVideos').textContent=items.filter(x=>x.kind==='video').length.toLocaleString('fa-IR');render();
    } catch (error) {
      byId('mediaAdminList').innerHTML = `<p class="error">${esc(error.message)}</p>`;
    }
  }

  byId('mediaKind').addEventListener('change', updateFileFields);
  byId('mediaFilter').addEventListener('change',()=>{pageState.media=1;load();});
  ['mediaSearch','mediaDate'].forEach(id=>byId(id)?.addEventListener('input',()=>{pageState.media=1;render();}));

  byId('mediaFile').addEventListener('change', event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const kind = byId('mediaKind').value;
    const valid = kind === 'video' ? file.type.startsWith('video/') : file.type.startsWith('image/');
    if (!valid) {
      alert(kind === 'video' ? 'لطفاً فایل ویدئویی انتخاب کنید.' : 'لطفاً تصویر اینفوگرافی انتخاب کنید.');
      event.target.value = '';
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      alert('حجم فایل باید کمتر از ۲۵ مگابایت باشد.');
      event.target.value = '';
      return;
    }
    clearPreview();
    previewUrl = URL.createObjectURL(file);
    byId('mediaPreview').innerHTML = kind === 'video'
      ? `<video controls style="max-width:100%;max-height:260px" src="${previewUrl}"></video>`
      : `<img style="max-width:100%;max-height:260px;object-fit:contain" src="${previewUrl}" alt="پیش‌نمایش اینفوگرافی">`;
    byId('mediaPreviewWrap').hidden = false;
  });

  window.editMedia = id => {
    const item = items.find(value => Number(value.id) === Number(id));
    if (!item) return;
    byId('mediaId').value = item.id;
    byId('mediaKind').value = item.kind;
    byId('mediaTitle').value = item.title || '';
    byId('mediaDescription').value = item.description || '';
    byId('mediaStatus').value = item.status || 'published';
    updateFileFields();
    byId('mediaFile').required = false;
    byId('mediaPreviewWrap').hidden = false;
    byId('mediaPreview').innerHTML = item.kind === 'video'
      ? (item.thumbnail_url
          ? `<img style="max-width:100%;max-height:260px;object-fit:contain" src="${esc(item.thumbnail_url)}" alt="کاور فعلی">`
          : `<a href="${esc(item.media_url)}" target="_blank" rel="noopener">مشاهده ویدئوی فعلی</a>`)
      : `<img style="max-width:100%;max-height:260px;object-fit:contain" src="${esc(item.media_url)}" alt="اینفوگرافی فعلی">`;
    byId('mediaMessage').textContent = 'برای حفظ فایل فعلی، فایل جدید انتخاب نکنید.';
    window.scrollTo({ top: byId('mediaAdminPanel').offsetTop - 20, behavior: 'smooth' });
  };

  window.deleteMedia = async id => {
    if (!confirm('این رسانه حذف شود؟')) return;
    try {
      await request('/api/admin/media/' + id, { method: 'DELETE' });
      await load();
      reset();
      byId('mediaMessage').textContent = 'رسانه حذف شد.';
    } catch (error) {
      byId('mediaMessage').textContent = error.message;
    }
  };

  window.moveMedia = async (id, delta) => {
    const index = items.findIndex(item => Number(item.id) === Number(id));
    const target = index + delta;
    if (index < 0 || target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    const kind = reordered[index].kind;
    try {
      await request('/api/admin/media-order', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: reordered.filter(item => item.kind === kind).map(item => item.id), kind })
      });
      await load();
    } catch (error) {
      byId('mediaMessage').textContent = error.message;
    }
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const id = byId('mediaId').value;
    const kind = byId('mediaKind').value;
    const file = byId('mediaFile').files[0];
    const thumbnail = byId('mediaThumbnail').files[0];

    if (!id && !file) {
      byId('mediaMessage').textContent = kind === 'video'
        ? 'برای ثبت، فایل ویدئو را انتخاب کنید.'
        : 'برای ثبت، تصویر اینفوگرافی را انتخاب کنید.';
      byId('mediaMessage').className = 'error';
      return;
    }

    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('title', byId('mediaTitle').value.trim());
    fd.append('description', byId('mediaDescription').value.trim());
    fd.append('status', byId('mediaStatus').value);
    if (file) fd.append('media_file', file);
    if (thumbnail) fd.append('thumbnail_file', thumbnail);

    const button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      await request(id ? '/api/admin/media/' + id : '/api/admin/media', {
        method: id ? 'PUT' : 'POST',
        body: fd
      });
      await load();
      reset();
      byId('mediaMessage').textContent = kind === 'video'
        ? 'ویدئو با موفقیت ذخیره شد.'
        : 'اینفوگرافی با موفقیت ذخیره شد.';
      byId('mediaMessage').className = 'success';
    } catch (error) {
      byId('mediaMessage').textContent = error.message;
      byId('mediaMessage').className = 'error';
    } finally {
      if (button) button.disabled = false;
    }
  });

  byId('mediaClear').addEventListener('click', reset);
  window.reloadMedia = load;
  updateFileFields();
  load();
})();
