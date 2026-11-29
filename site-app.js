const initialNews=[
{id:1,title:"درخواست‌های سرمایه‌گذاران در بیستمین جلسه مرکز خدمات سرمایه‌گذاری آذربایجان‌غربی بررسی شد",summary:"درخواست‌های مربوط به تأمین و واگذاری اراضی، تأمین تسهیلات و رفع موانع مالی در این جلسه مورد بحث و تصمیم‌گیری قرار گرفت. این جلسه با حضور سرپرست معاونت هماهنگی امور اقتصادی استانداری آذربایجان‌غربی، نماینده وزیر و مدیرکل امور اقتصادی و دارایی استان و جمعی از نمایندگان دستگاه‌های اجرایی برگزار شد.",body:"درخواست‌های مربوط به تأمین و واگذاری اراضی، تأمین تسهیلات و رفع موانع مالی در این جلسه مورد بحث و تصمیم‌گیری قرار گرفت. این جلسه با حضور سرپرست معاونت هماهنگی امور اقتصادی استانداری آذربایجان‌غربی، نماینده وزیر و مدیرکل امور اقتصادی و دارایی استان و جمعی از نمایندگان دستگاه‌های اجرایی برگزار و بر ضرورت هماهنگی بیشتر دستگاه‌های اجرایی در بررسی و صدور مجوزهای طرح‌های سرمایه‌گذاری تأکید شد.",date:"۱۴۰۵/۰۶/۲۸",category:"مرکز خدمات سرمایه‌گذاری",image:"assets/news-investors.jpg"},
{id:2,title:"دیدار نماینده وزیر و مدیرکل امور اقتصادی و دارایی استان با فرمانده انتظامی آذربایجان‌غربی",summary:"حبیب تربتی با سردار جمال سلمانی دیدار و درباره راهکارهای تقویت تعامل و همکاری‌های مشترک گفت‌وگو کرد.",body:"حبیب تربتی، نماینده وزیر و مدیرکل امور اقتصادی و دارایی آذربایجان‌غربی با سردار جمال سلمانی، فرمانده انتظامی استان، دیدار و درباره راهکارهای تقویت تعامل و همکاری‌های مشترک گفت‌وگو کرد. در این دیدار، ضمن تبریک انتصاب سردار سلمانی به عنوان فرمانده انتظامی آذربایجان‌غربی، زمینه‌های همکاری مشترک در راستای حمایت از فعالیت‌های اقتصادی، تسهیل سرمایه‌گذاری و تقویت امنیت و ثبات فضای کسب‌وکار استان مورد بررسی قرار گرفت.",date:"۱۴۰۵/۰۶/۱۵",category:"دیدارها",image:"assets/news-police.jpg"},
{id:3,title:"تأکید بر تقویت همکاری‌های مشترک و حمایت از طرح‌های سرمایه‌گذاری در آذربایجان‌غربی",summary:"نماینده وزیر و مدیرکل امور اقتصادی و دارایی آذربایجان‌غربی همراه با معاونان اداره کل با رئیس کل دادگستری استان دیدار کرد.",body:"نماینده وزیر و مدیرکل امور اقتصادی و دارایی آذربایجان‌غربی همراه با معاونان اداره کل با رئیس کل دادگستری استان دیدار و درباره راهکارهای تقویت همکاری و تعامل بیشتر میان مجموعه‌های اقتصادی و دستگاه قضایی استان گفت‌وگو کردند. حبیب تربتی در دیدار با محمد علی‌نژاد، رئیس کل دادگستری استان ضمن تبریک انتصاب وی، برای ایشان در مسئولیت جدید آرزوی موفقیت کرد. در این دیدار بر استمرار ارتباط و همکاری مشترک، استفاده از ظرفیت‌های قانونی برای تسهیل فرایندهای سرمایه‌گذاری و رونق تولید در آذربایجان‌غربی تأکید شد.",date:"۱۴۰۵/۰۶/۱۵",category:"دیدارها",image:"assets/news-judiciary.jpg"}
];
const initialOpps=[
{title:"مجتمع گردشگری دریاچه ارومیه",category:"گردشگری",location:"ارومیه – ساحل جنوبی",investment:"سرمایه مورد نیاز: تکمیل در پنل مدیریت",status:"فرصت پیشنهادی",image:""},
{title:"مجتمع فرآوری محصولات کشاورزی",category:"کشاورزی و صنایع غذایی",location:"میاندوآب",investment:"سرمایه مورد نیاز: تکمیل در پنل مدیریت",status:"فرصت پیشنهادی",image:""},
{title:"نیروگاه خورشیدی",category:"انرژی‌های تجدیدپذیر",location:"استان آذربایجان‌غربی",investment:"ظرفیت و سرمایه: تکمیل در پنل مدیریت",status:"فرصت پیشنهادی",image:""},
{title:"طرح توسعه صنایع معدنی",category:"صنعت و معدن",location:"استان آذربایجان‌غربی",investment:"اطلاعات تکمیلی: تکمیل در پنل مدیریت",status:"فرصت پیشنهادی",image:""}
];
function getData(key,initial){try{return JSON.parse(localStorage.getItem(key))||initial}catch{return initial}}
function imgHTML(src,alt){return src?`<img src="${src}" alt="${alt}">`:`<div class="photo-placeholder">✦</div>`}
function render(){let news=getData("portalNews",initialNews),opps=getData("portalOpps",initialOpps);
const featured=document.getElementById("featuredNews"),list=document.getElementById("newsList");
if(featured){let n=news[0];featured.innerHTML=n?`<div class="news-photo">${imgHTML(n.image,n.title)}</div><div class="news-text"><span class="tag">${n.category||"اخبار اداره کل"}</span><h3>${n.title}</h3><p>${n.summary||n.body||""}</p><span class="date">◷ ${n.date||""}</span><a class="more" href="#" onclick="openNews(${n.id});return false">ادامه خبر ←</a></div>`:"هنوز خبری ثبت نشده است";}
if(list)list.innerHTML=news.slice(1).map(n=>`<article class="news-card" onclick="openNews(${n.id})"><div class="news-thumb">${n.image?`<img src="${n.image}" alt="">`:"▤"}</div><div><span class="tag">${n.category||"خبر"}</span><h4>${n.title}</h4><p>${n.date||""}</p></div></article>`).join("");
const grid=document.getElementById("opportunityGrid");if(grid)grid.innerHTML=opps.map((o,i)=>`<article class="op-card"><div class="op-image">${o.image?`<img src="${o.image}" alt="">`:"⌂"}</div><div class="op-body"><span class="tag">${o.category||"فرصت سرمایه‌گذاری"}</span><h3>${o.title}</h3><p>⌖ ${o.location||"آذربایجان‌غربی"}<br>${o.investment||""}</p><button class="btn primary" onclick="alert('جزئیات این فرصت در حال تکمیل است. برای ویرایش از پنل مدیریت استفاده کنید.')">مشاهده جزئیات</button></div></article>`).join("");
}
function openNews(id){let news=getData("portalNews",initialNews),n=news.find(x=>x.id===id);if(!n)return;document.getElementById("modalContent").innerHTML=`${n.image?`<img src="${n.image}" alt="">`:""}<span class="tag">${n.category||"اخبار اداره کل"}</span><h2>${n.title}</h2><div class="date">${n.date||""}</div><p>${n.body||n.summary||""}</p>`;document.getElementById("modal").hidden=false}
function closeModal(){document.getElementById("modal").hidden=true}
document.getElementById("modal")?.addEventListener("click",e=>{if(e.target.id==="modal")closeModal()});
document.getElementById("today").textContent=new Intl.DateTimeFormat("fa-IR",{dateStyle:"full"}).format(new Date());
document.getElementById("search")?.addEventListener("keydown",e=>{if(e.key==="Enter"){let q=e.target.value.trim();if(q){let n=getData("portalNews",initialNews).find(x=>x.title.includes(q)||x.body?.includes(q));if(n)openNews(n.id);else alert("موردی با این عبارت پیدا نشد.");}}});
render();
// modalEscapeClose: prevent an overlay from trapping the page and allow Escape to close it.
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    const modal = document.getElementById("modal");
    if (modal) modal.hidden = true;
  }
});
