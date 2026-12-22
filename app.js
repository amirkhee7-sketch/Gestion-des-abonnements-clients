/**
 * تطبيق نظام إدارة اشتراكات الزبائن
 * Customer Subscriptions Manager
 */

// المفاتيح المستخدمة للتخزين المحلي (نحتفظ بنفس المفتاح لضمان عدم ضياع بيانات المستخدمين الحالية)
const STORAGE_KEY = 'customer_subscriptions_ig_v2';
const USER_MODIFIED_KEY = 'customer_subscriptions_user_modified';

// حالة التطبيق (State)
let subscriptions = [];
let pendingUrlSubscriptions = null;
let currentFilter = {
  status: 'all',      // 'all' | 'active' | 'expiring_soon' | 'expired'
  plan: 'all',        // 'all' | 'Netflix 4K' | ...
  search: '',
  sortBy: 'expire_asc'
};

// الاشتراكات الافتراضية التجريبية
const DEFAULT_SAMPLE_DATA = () => {
  const now = new Date();
  
  // 1. اشتراك ساري (ينتهي بعد 20 يوم)
  const activeStart = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
  const activeEnd = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);

  // 2. اشتراك أوشك على الانتهاء (ينتهي بعد يومين)
  const soonStart = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);
  const soonEnd = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);

  // 3. اشتراك منتهي (انتهى منذ 3 أيام)
  const expStart = new Date(now.getTime() - 33 * 24 * 60 * 60 * 1000);
  const expEnd = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  return [
    {
      id: 'sub_' + (Date.now() - 3000),
      customerName: 'محمد بن سالم',
      customerPhone: '0551234567',
      subType: 'Netflix 4K',
      purchaseDate: formatToDateTimeLocal(activeStart),
      durationValue: 1,
      durationUnit: 'months',
      expireDate: formatToDateTimeLocal(activeEnd),
      price: 1500,
      paymentStatus: 'paid',
      notes: 'شاشة رقم 2 - بريد: user1@stream.com',
      createdAt: activeStart.toISOString()
    },
    {
      id: 'sub_' + (Date.now() - 2000),
      customerName: 'كريم عبد القادر',
      customerPhone: '0669876543',
      subType: 'IPTV Smarters',
      purchaseDate: formatToDateTimeLocal(soonStart),
      durationValue: 1,
      durationUnit: 'months',
      expireDate: formatToDateTimeLocal(soonEnd),
      price: 2500,
      paymentStatus: 'paid',
      notes: 'كود التفعيل ينتهي قريباً',
      createdAt: soonStart.toISOString()
    },
    {
      id: 'sub_' + (Date.now() - 1000),
      customerName: 'ياسين بلقاسم',
      customerPhone: '0770112233',
      subType: 'Canva Pro',
      purchaseDate: formatToDateTimeLocal(expStart),
      durationValue: 1,
      durationUnit: 'months',
      expireDate: formatToDateTimeLocal(expEnd),
      price: 1200,
      paymentStatus: 'paid',
      notes: 'طلب تجديد عند الانتهاء',
      createdAt: expStart.toISOString()
    }
  ];
};

// ========================================================
// دالة التهيئة عند بدء تحميل الصفحة
// ========================================================
document.addEventListener('DOMContentLoaded', async () => {
  initEventListeners();
  await loadSubscriptions();
  updateLiveClock();
  setInterval(updateLiveClock, 1000);
  
  // تحديث عدادات الوقت كل دقيقة
  setInterval(() => {
    updateStatsCards();
    renderSubscriptionsTable();
  }, 60000);
});

// تحويل مصفوفة بايتات إلى Base64Url بدون تجاوز حد المكدس
function uint8ToBase64Url(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8(base64Url) {
  let base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// تشفير وضغط الاشتراكات داخل الرابط (#data=...)
async function encodeSubscriptionsForUrl(subs) {
  const json = JSON.stringify(subs);
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const compressed = await new Response(cs.readable).arrayBuffer();
      return 'z_' + uint8ToBase64Url(new Uint8Array(compressed));
    } catch (e) {
      console.warn('CompressionStream fallback:', e);
    }
  }
  return 'u_' + uint8ToBase64Url(bytes);
}

// فك تشفير الاشتراكات من الرابط
async function decodeSubscriptionsFromUrl(hashStr) {
  if (!hashStr || !hashStr.includes('data=')) return null;
  const match = hashStr.match(/data=([A-Za-z0-9_-]+)/);
  if (!match) return null;
  const token = match[1];
  let jsonStr = '';

  if (token.startsWith('z_') && typeof DecompressionStream !== 'undefined') {
    const bytes = base64UrlToUint8(token.slice(2));
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const decompressed = await new Response(ds.readable).arrayBuffer();
    jsonStr = new TextDecoder().decode(decompressed);
  } else if (token.startsWith('u_')) {
    const bytes = base64UrlToUint8(token.slice(2));
    jsonStr = new TextDecoder().decode(bytes);
  } else {
    return null;
  }

  const parsed = JSON.parse(jsonStr);
  if (!Array.isArray(parsed)) return null;
  return parsed.filter(item => item && typeof item === 'object' && item.customerName && item.subType);
}

// تحديث رابط المتصفح ليتضمن أحدث الاشتراكات دائماً
async function syncUrlHash() {
  try {
    const encoded = await encodeSubscriptionsForUrl(subscriptions);
    const newHash = '#data=' + encoded;
    if (window.location.hash !== newHash) {
      history.replaceState(null, '', newHash);
    }
  } catch (e) {
    console.warn('Could not sync URL hash:', e);
  }
}

function areSubscriptionsEqual(listA, listB) {
  return JSON.stringify(listA) === JSON.stringify(listB);
}

// التحقق من وجود بيانات قادمة عبر الرابط ومعالجتها بأمان
async function checkAndApplyUrlData(hasExistingUserData) {
  if (!window.location.hash || !window.location.hash.includes('data=')) {
    await syncUrlHash();
    return;
  }

  try {
    const urlSubs = await decodeSubscriptionsFromUrl(window.location.hash);
    if (!urlSubs) {
      await syncUrlHash();
      return;
    }

    if (!hasExistingUserData) {
      subscriptions = urlSubs;
      saveSubscriptions(true);
      showToast(`تم فتح ${urlSubs.length} اشتراك من الرابط بنجاح!`, 'success');
      return;
    }

    if (areSubscriptionsEqual(subscriptions, urlSubs)) {
      return;
    }

    // يوجد بيانات مختلفة على الجهازين: نعرض خيارات الاستبدال أو الدمج للمستخدم
    pendingUrlSubscriptions = urlSubs;
    const desc = document.getElementById('syncConflictDesc');
    if (desc) {
      desc.textContent = `الرابط يحتوي على (${urlSubs.length}) اشتراك، بينما يوجد على هذا المتصفح (${subscriptions.length}) اشتراك محفوظ مسبقاً. اختر كيف تريد المتابعة:`;
    }
    openSyncConflictModal();
  } catch (e) {
    console.error('Error decoding URL subscriptions:', e);
    showToast('تعذر قراءة بيانات الاشتراكات من الرابط', 'error');
    await syncUrlHash();
  }
}

// تحميل البيانات من LocalStorage ومن الرابط
async function loadSubscriptions() {
  let hasExistingUserData = false;

  try {
    const data = localStorage.getItem(STORAGE_KEY);
    const modifiedFlag = localStorage.getItem(USER_MODIFIED_KEY);

    if (data) {
      subscriptions = JSON.parse(data);
      hasExistingUserData = modifiedFlag !== 'false';
    } else {
      // تفقد إذا كانت هناك بيانات من النسخة السابقة وترقيتها
      const oldData = localStorage.getItem('customer_subscriptions_v1');
      if (oldData) {
        try {
          subscriptions = JSON.parse(oldData);
          hasExistingUserData = true;
          saveSubscriptions(true);
        } catch {
          subscriptions = DEFAULT_SAMPLE_DATA();
          saveSubscriptions(false);
        }
      } else {
        subscriptions = DEFAULT_SAMPLE_DATA();
        saveSubscriptions(false);
      }
    }
  } catch (e) {
    console.error('Error loading subscriptions:', e);
    subscriptions = DEFAULT_SAMPLE_DATA();
    saveSubscriptions(false);
  }

  await checkAndApplyUrlData(hasExistingUserData);
  populatePlanFilterDropdown();
  renderQuickPlanPills();
  renderApp();
}

// حفظ البيانات في LocalStorage وتحديث الرابط
function saveSubscriptions(isUserModified = true) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subscriptions));
    localStorage.setItem(USER_MODIFIED_KEY, isUserModified ? 'true' : 'false');
    syncUrlHash();
  } catch (e) {
    showToast('خطأ في حفظ البيانات في المتصفح', 'error');
  }
}

function openSyncConflictModal() {
  const modal = document.getElementById('syncConflictModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  setTimeout(() => modal.classList.add('modal-show'), 10);
}

function closeSyncConflictModal() {
  const modal = document.getElementById('syncConflictModal');
  if (!modal) return;
  modal.classList.remove('modal-show');
  setTimeout(() => modal.classList.add('hidden'), 200);
}

function resolveSyncConflict(action) {
  if (action === 'replace' && Array.isArray(pendingUrlSubscriptions)) {
    subscriptions = pendingUrlSubscriptions;
    saveSubscriptions(true);
    showToast(`تم استبدال القائمة بـ ${subscriptions.length} اشتراك من الرابط`, 'success');
  } else if (action === 'merge' && Array.isArray(pendingUrlSubscriptions)) {
    const mapById = new Map(subscriptions.map(item => [item.id, item]));
    let added = 0;
    pendingUrlSubscriptions.forEach(item => {
      if (!mapById.has(item.id)) {
        mapById.set(item.id, item);
        added++;
      } else {
        const existing = mapById.get(item.id);
        const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        const incomingTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
        if (incomingTime > existingTime) {
          mapById.set(item.id, item);
        }
      }
    });
    subscriptions = Array.from(mapById.values());
    saveSubscriptions(true);
    showToast(`تم دمج الاشتراكات بنجاح (إضافة ${added} اشتراك جديد)`, 'success');
  } else {
    syncUrlHash();
    showToast('تم الاحتفاظ باشتراكات هذا الجهاز', 'info');
  }

  pendingUrlSubscriptions = null;
  closeSyncConflictModal();
  populatePlanFilterDropdown();
  renderApp();
}

async function copySyncLink() {
  await syncUrlHash();
  const url = window.location.href;
  try {
    await navigator.clipboard.writeText(url);
    showToast('تم نسخ رابط المزامنة! افتحه على الحاسوب أو الهاتف لفتح نفس الاشتراكات.', 'success');
  } catch {
    const tempInput = document.createElement('textarea');
    tempInput.value = url;
    tempInput.style.position = 'fixed';
    tempInput.style.opacity = '0';
    document.body.appendChild(tempInput);
    tempInput.select();
    try {
      document.execCommand('copy');
      showToast('تم نسخ رابط المزامنة! افتحه على الحاسوب أو الهاتف لفتح نفس الاشتراكات.', 'success');
    } catch {
      showToast('انسخ الرابط مباشرة من شريط العنوان في المتصفح', 'info');
    }
    tempInput.remove();
  }
}

// تهيئة جميع مستمعي الأحداث
function initEventListeners() {
  // زر نسخ رابط المزامنة
  const btnCopySync = document.getElementById('btnCopySyncLink');
  if (btnCopySync) {
    btnCopySync.addEventListener('click', copySyncLink);
  }

  // الاستجابة عند لصق رابط مزامنة جديد في نفس التبويب
  window.addEventListener('hashchange', async () => {
    const modifiedFlag = localStorage.getItem(USER_MODIFIED_KEY);
    await checkAndApplyUrlData(modifiedFlag !== 'false');
    populatePlanFilterDropdown();
    renderApp();
  });

  // زر فتح نافذة إضافة اشتراك
  document.getElementById('btnOpenAddModal').addEventListener('click', () => {
    openSubscriptionModal();
  });

  // نموذج الاشتراك (إضافة / تعديل)
  document.getElementById('subscriptionForm').addEventListener('submit', handleFormSubmit);

  // تحديث وقت الانتهاء تلقائياً عند تغيير تاريخ الشراء أو المدة
  document.getElementById('subPurchaseDate').addEventListener('change', autoCalculateExpirationDate);
  document.getElementById('durationValue').addEventListener('input', autoCalculateExpirationDate);
  document.getElementById('durationUnit').addEventListener('change', autoCalculateExpirationDate);

  // البحث
  document.getElementById('searchInput').addEventListener('input', (e) => {
    currentFilter.search = e.target.value.trim().toLowerCase();
    renderSubscriptionsTable();
  });

  // تصفية نوع الاشتراك
  document.getElementById('planFilter').addEventListener('change', (e) => {
    currentFilter.plan = e.target.value;
    renderQuickPlanPills();
    renderSubscriptionsTable();
  });

  // تصفية الحالة من القائمة المنسدلة
  document.getElementById('statusFilterSelect').addEventListener('change', (e) => {
    filterByStatus(e.target.value);
  });

  // الترتيب
  document.getElementById('sortBySelect').addEventListener('change', (e) => {
    currentFilter.sortBy = e.target.value;
    renderSubscriptionsTable();
  });

  // تصدير نسخة احتياطية JSON
  document.getElementById('btnExportData').addEventListener('click', exportBackupJSON);

  // استيراد نسخة احتياطية JSON
  document.getElementById('importFileInput').addEventListener('change', handleImportBackup);

  // تصدير CSV
  document.getElementById('btnExportCsv').addEventListener('click', exportToCSV);

  // إغلاق النوافذ عند الضغط خارجها
  window.addEventListener('click', (e) => {
    if (e.target.id === 'subscriptionModal') closeSubscriptionModal();
    if (e.target.id === 'renewModal') closeRenewModal();
    if (e.target.id === 'syncConflictModal') resolveSyncConflict('cancel');
  });

  // إغلاق بالـ Escape
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSubscriptionModal();
      closeRenewModal();
      resolveSyncConflict('cancel');
    }
  });
}

// ========================================================
// حساب التاريخ ووقت الانتهاء التلقائي (Automatic Expiration Math)
// ========================================================
function autoCalculateExpirationDate() {
  const purchaseDateInput = document.getElementById('subPurchaseDate').value;
  const durationValue = parseInt(document.getElementById('durationValue').value, 10);
  const durationUnit = document.getElementById('durationUnit').value;

  if (!purchaseDateInput || isNaN(durationValue) || durationValue <= 0) return;

  const startDate = new Date(purchaseDateInput);
  if (isNaN(startDate.getTime())) return;

  const expireDate = calculateExpiryDate(startDate, durationValue, durationUnit);
  document.getElementById('subExpireDate').value = formatToDateTimeLocal(expireDate);
}

function calculateExpiryDate(baseDate, value, unit) {
  const result = new Date(baseDate);
  if (unit === 'hours') {
    result.setHours(result.getHours() + value);
  } else if (unit === 'days') {
    result.setDate(result.getDate() + value);
  } else if (unit === 'months') {
    result.setMonth(result.getMonth() + value);
  } else if (unit === 'years') {
    result.setFullYear(result.getFullYear() + value);
  }
  return result;
}

// ضبط وقت الشراء على اللحظة الحالية
function setCurrentDateTimeToPurchase() {
  const now = new Date();
  document.getElementById('subPurchaseDate').value = formatToDateTimeLocal(now);
  autoCalculateExpirationDate();
}

// الأزرار السريعة للمدة (1 شهر، 3 أشهر، 6 أشهر، سنة)
function setQuickDuration(value, unit) {
  document.getElementById('durationValue').value = value;
  document.getElementById('durationUnit').value = unit;
  autoCalculateExpirationDate();
}

// تحويل كائن Date إلى صيغة YYYY-MM-DDTHH:mm لحقول datetime-local
function formatToDateTimeLocal(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

// ========================================================
// تحليل حالة الاشتراك والوقت المتبقي
// ========================================================
function getSubscriptionStatusInfo(expireDateStr) {
  const now = new Date();
  const expireDate = new Date(expireDateStr);
  const diffMs = expireDate.getTime() - now.getTime();

  // هل انتهى الاشتراك؟
  if (diffMs <= 0) {
    const passedMs = Math.abs(diffMs);
    const passedDays = Math.floor(passedMs / (1000 * 60 * 60 * 24));
    const passedHours = Math.floor((passedMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    let timeAgo = '';
    if (passedDays === 0) {
      timeAgo = `انتهى اليوم منذ ${passedHours} س`;
    } else if (passedDays === 1) {
      timeAgo = `انتهى أمس`;
    } else {
      timeAgo = `منتهي منذ ${passedDays} يوم`;
    }

    return {
      status: 'expired',
      label: 'منتهي',
      timeText: timeAgo,
      badgeClass: 'badge-expired',
      icon: 'fa-solid fa-circle-xmark',
      color: 'text-rose-600'
    };
  }

  // متبقي وقت
  const remainingDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const remainingHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const remainingMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  let timeText = '';
  if (remainingDays > 0) {
    timeText = `باقي ${remainingDays} يوم و ${remainingHours} س`;
  } else if (remainingHours > 0) {
    timeText = `باقي ${remainingHours} ساعة و ${remainingMinutes} د`;
  } else {
    timeText = `باقي ${remainingMinutes} دقيقة فقط!`;
  }

  // إذا كان متبقي 3 أيام أو أقل (72 ساعة)
  if (diffMs <= 3 * 24 * 60 * 60 * 1000) {
    return {
      status: 'expiring_soon',
      label: 'أوشك على الانتهاء',
      timeText: timeText,
      badgeClass: 'badge-expiring',
      icon: 'fa-solid fa-hourglass-half',
      color: 'text-amber-600'
    };
  }

  // نشط وساري
  return {
    status: 'active',
    label: 'ساري ونشط',
    timeText: timeText,
    badgeClass: 'badge-active',
    icon: 'fa-solid fa-circle-check',
    color: 'text-emerald-600'
  };
}

// ========================================================
// تحديث خانات الاشتراكات (الإحصائيات العلوية)
// ========================================================
function updateStatsCards() {
  let total = subscriptions.length;
  let active = 0;
  let expiringSoon = 0;
  let expired = 0;

  subscriptions.forEach(sub => {
    const info = getSubscriptionStatusInfo(sub.expireDate);
    if (info.status === 'active') active++;
    else if (info.status === 'expiring_soon') expiringSoon++;
    else if (info.status === 'expired') expired++;
  });

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statActive').textContent = active;
  document.getElementById('statExpiringSoon').textContent = expiringSoon;
  document.getElementById('statExpired').textContent = expired;

  // تحديث تمييز الكرت المختار
  ['all', 'active', 'expiring_soon', 'expired'].forEach(key => {
    const card = document.getElementById(`card-filter-${key}`);
    if (card) {
      if (currentFilter.status === key) {
        card.classList.add('border-purple-600', 'bg-purple-50/20', 'active-filter');
        card.classList.remove('border-slate-200');
      } else {
        card.classList.remove('border-purple-600', 'bg-purple-50/20', 'active-filter');
        card.classList.add('border-slate-200');
      }
    }
  });

  // مزامنة القائمة المنسدلة للحالة
  document.getElementById('statusFilterSelect').value = currentFilter.status;
}

// تصفية حسب الحالة (عند النقر على أي خانة اشتراك)
function filterByStatus(statusKey) {
  currentFilter.status = statusKey;
  updateStatsCards();
  renderSubscriptionsTable();
}

// ملء قائمة أنواع الاشتراكات في الفلتر
function populatePlanFilterDropdown() {
  const planSelect = document.getElementById('planFilter');
  const currentVal = planSelect.value;
  
  const uniquePlans = [...new Set(subscriptions.map(s => s.subType.trim()).filter(Boolean))];
  
  planSelect.innerHTML = '<option value="all">كل الأنواع</option>';
  uniquePlans.forEach(plan => {
    const opt = document.createElement('option');
    opt.value = plan;
    opt.textContent = plan;
    planSelect.appendChild(opt);
  });

  if (uniquePlans.includes(currentVal)) {
    planSelect.value = currentVal;
  }
}

// رسم خانات أنواع الاشتراكات السريعة (Quick Plan Pills)
function renderQuickPlanPills() {
  const container = document.getElementById('quickPlanPills');
  if (!container) return;

  const uniquePlans = [...new Set(subscriptions.map(s => s.subType.trim()).filter(Boolean))];
  
  let html = `
    <button onclick="filterByPlan('all')" class="px-3 py-1 text-xs font-bold rounded-xl transition ${
      currentFilter.plan === 'all'
        ? 'bg-purple-600 text-white shadow-sm shadow-purple-200'
        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
    }">
      كل الباقات (${subscriptions.length})
    </button>
  `;

  uniquePlans.forEach(plan => {
    const count = subscriptions.filter(s => s.subType === plan).length;
    const isSelected = currentFilter.plan === plan;
    html += `
      <button onclick="filterByPlan('${escapeHtml(plan)}')" class="px-3 py-1 text-xs font-bold rounded-xl transition whitespace-nowrap ${
        isSelected
          ? 'bg-purple-600 text-white shadow-sm shadow-purple-200'
          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
      }">
        ${escapeHtml(plan)} (${count})
      </button>
    `;
  });

  container.innerHTML = html;
}

function filterByPlan(planName) {
  currentFilter.plan = planName;
  document.getElementById('planFilter').value = planName;
  renderQuickPlanPills();
  renderSubscriptionsTable();
}

// ========================================================
// رسم جدول الاشتراكات والزبائن (Render Table)
// ========================================================
function renderSubscriptionsTable() {
  const tbody = document.getElementById('subscriptionsTableBody');
  const emptyState = document.getElementById('emptyState');
  const filteredBadge = document.getElementById('filteredCountBadge');

  // تصفية البيانات
  let filtered = subscriptions.filter(sub => {
    const statusInfo = getSubscriptionStatusInfo(sub.expireDate);

    // تصفية الحالة
    if (currentFilter.status !== 'all' && statusInfo.status !== currentFilter.status) {
      return false;
    }

    // تصفية نوع الاشتراك
    if (currentFilter.plan !== 'all' && sub.subType !== currentFilter.plan) {
      return false;
    }

    // البحث النصي (الاسم، الهاتف، نوع الاشتراك، الملاحظات)
    if (currentFilter.search) {
      const q = currentFilter.search;
      const matchName = sub.customerName?.toLowerCase().includes(q);
      const matchPhone = sub.customerPhone?.toLowerCase().includes(q);
      const matchType = sub.subType?.toLowerCase().includes(q);
      const matchNotes = sub.notes?.toLowerCase().includes(q);
      if (!matchName && !matchPhone && !matchType && !matchNotes) {
        return false;
      }
    }

    return true;
  });

  // الترتيب
  filtered.sort((a, b) => {
    if (currentFilter.sortBy === 'expire_asc') {
      return new Date(a.expireDate) - new Date(b.expireDate);
    } else if (currentFilter.sortBy === 'expire_desc') {
      return new Date(b.expireDate) - new Date(a.expireDate);
    } else if (currentFilter.sortBy === 'purchase_desc') {
      return new Date(b.purchaseDate) - new Date(a.purchaseDate);
    } else if (currentFilter.sortBy === 'name_asc') {
      return a.customerName.localeCompare(b.customerName, 'ar');
    }
    return 0;
  });

  filteredBadge.textContent = `${filtered.length} من إجمالي ${subscriptions.length}`;

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    emptyState.classList.remove('hidden');
    emptyState.classList.add('flex');
    return;
  }

  emptyState.classList.add('hidden');
  emptyState.classList.remove('flex');

  // بناء أسطر الجدول
  tbody.innerHTML = filtered.map((sub, index) => {
    const statusInfo = getSubscriptionStatusInfo(sub.expireDate);
    
    // تنسيق التواريخ للعرض العربي
    const pDate = new Date(sub.purchaseDate);
    const formattedPurchase = pDate.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }) + ' ' + pDate.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    const eDate = new Date(sub.expireDate);
    const formattedExpire = eDate.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }) + ' ' + eDate.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    // وصف المدة
    const durationLabel = getDurationArabicLabel(sub.durationValue, sub.durationUnit);

    return `
      <tr class="hover:bg-slate-50/80 transition duration-150 group">
        <!-- # الرقم -->
        <td class="py-3.5 px-4 text-center text-xs font-mono text-slate-400">
          ${index + 1}
        </td>

        <!-- اسم الزبون -->
        <td class="py-3.5 px-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-100 to-purple-100 border border-indigo-200 flex items-center justify-center font-bold text-indigo-700 text-xs shadow-sm">
              ${escapeHtml(sub.customerName.charAt(0))}
            </div>
            <div>
              <div class="font-bold text-slate-900 flex items-center gap-1.5">
                ${escapeHtml(sub.customerName)}
                ${sub.notes ? `<i class="fa-solid fa-note-sticky text-amber-500 text-[11px]" title="${escapeHtml(sub.notes)}"></i>` : ''}
              </div>
              ${sub.customerPhone ? `
                <div class="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500" dir="ltr">
                  <i class="fa-solid fa-phone text-[9px] text-slate-400"></i>
                  <span>${escapeHtml(sub.customerPhone)}</span>
                </div>
              ` : ''}
            </div>
          </div>
        </td>

        <!-- نوع الاشتراك -->
        <td class="py-3.5 px-4">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-purple-50 text-purple-700 border border-purple-100">
            <i class="fa-solid fa-circle-dot text-[7px] text-purple-500"></i>
            ${escapeHtml(sub.subType)}
          </span>
          ${sub.price ? `<span class="block text-[11px] text-slate-500 mt-1 font-semibold">${sub.price} دج</span>` : ''}
        </td>

        <!-- تاريخ الشراء -->
        <td class="py-3.5 px-4 text-xs text-slate-600 font-mono">
          ${formattedPurchase}
        </td>

        <!-- المدة -->
        <td class="py-3.5 px-4 text-xs font-semibold text-slate-700">
          <span class="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
            ${durationLabel}
          </span>
        </td>

        <!-- تاريخ الانتهاء -->
        <td class="py-3.5 px-4 text-xs font-mono font-bold ${statusInfo.color}">
          ${formattedExpire}
        </td>

        <!-- حالة الاشتراك والوقت المتبقي -->
        <td class="py-3.5 px-4 text-center">
          <div class="inline-flex flex-col items-center">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${statusInfo.badgeClass}">
              <i class="${statusInfo.icon} text-xs"></i>
              ${statusInfo.label}
            </span>
            <span class="text-[11px] text-slate-500 font-semibold mt-1">
              ${statusInfo.timeText}
            </span>
          </div>
        </td>

        <!-- الإجراءات -->
        <td class="py-3.5 px-4 text-center action-col">
          <div class="flex items-center justify-center gap-1.5">
            <!-- تجديد -->
            <button onclick="openRenewModal('${sub.id}')" title="تجديد الاشتراك" class="action-btn w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white transition flex items-center justify-center">
              <i class="fa-solid fa-arrows-rotate text-xs"></i>
            </button>

            <!-- تعديل -->
            <button onclick="openSubscriptionModal('${sub.id}')" title="تعديل البيانات" class="action-btn w-8 h-8 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition flex items-center justify-center">
              <i class="fa-regular fa-pen-to-square text-xs"></i>
            </button>

            <!-- حذف -->
            <button onclick="deleteSubscription('${sub.id}')" title="حذف الاشتراك" class="action-btn w-8 h-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition flex items-center justify-center">
              <i class="fa-regular fa-trash-can text-xs"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function getDurationArabicLabel(val, unit) {
  val = parseInt(val, 10);
  if (unit === 'hours') return `${val} ساعة`;
  if (unit === 'days') return `${val} يوم`;
  if (unit === 'months') {
    if (val === 1) return 'شهر واحد';
    if (val === 2) return 'شهران';
    if (val >= 3 && val <= 10) return `${val} أشهر`;
    return `${val} شهراً`;
  }
  if (unit === 'years') {
    if (val === 1) return 'سنة واحدة';
    if (val === 2) return 'سنتان';
    return `${val} سنوات`;
  }
  return `${val} ${unit}`;
}

// رندرة كامل التطبيق
function renderApp() {
  updateStatsCards();
  renderQuickPlanPills();
  renderSubscriptionsTable();
}

// ========================================================
// إدارة نافذة الإضافة والتعديل (Add / Edit Modal)
// ========================================================
function openSubscriptionModal(editId = null) {
  const modal = document.getElementById('subscriptionModal');
  const title = document.getElementById('modalTitle');
  const icon = document.getElementById('modalHeaderIcon');
  const form = document.getElementById('subscriptionForm');
  form.reset();

  if (editId) {
    const sub = subscriptions.find(s => s.id === editId);
    if (!sub) return;

    title.textContent = 'تعديل بيانات اشتراك الزبون';
    icon.className = 'fa-solid fa-user-pen';
    document.getElementById('editSubscriptionId').value = sub.id;
    document.getElementById('custName').value = sub.customerName;
    document.getElementById('custPhone').value = sub.customerPhone || '';
    document.getElementById('subTypeInput').value = sub.subType;
    document.getElementById('subPurchaseDate').value = sub.purchaseDate;
    document.getElementById('durationValue').value = sub.durationValue;
    document.getElementById('durationUnit').value = sub.durationUnit;
    document.getElementById('subExpireDate').value = sub.expireDate;
    document.getElementById('subPrice').value = sub.price || '';
    document.getElementById('paymentStatus').value = sub.paymentStatus || 'paid';
    document.getElementById('subNotes').value = sub.notes || '';
  } else {
    title.textContent = 'إضافة اشتراك جديد للزبون';
    icon.className = 'fa-solid fa-user-plus';
    document.getElementById('editSubscriptionId').value = '';
    
    // تعيين التاريخ والوقت الحالي تلقائياً
    const now = new Date();
    document.getElementById('subPurchaseDate').value = formatToDateTimeLocal(now);
    document.getElementById('durationValue').value = '1';
    document.getElementById('durationUnit').value = 'months';
    autoCalculateExpirationDate();
  }

  modal.classList.remove('hidden');
  setTimeout(() => modal.classList.add('modal-show'), 10);
  document.getElementById('custName').focus();
}

function closeSubscriptionModal() {
  const modal = document.getElementById('subscriptionModal');
  modal.classList.remove('modal-show');
  setTimeout(() => modal.classList.add('hidden'), 200);
}

function handleFormSubmit(e) {
  e.preventDefault();

  const editId = document.getElementById('editSubscriptionId').value;
  const customerName = document.getElementById('custName').value.trim();
  const customerPhone = document.getElementById('custPhone').value.trim();
  const subType = document.getElementById('subTypeInput').value.trim();
  const purchaseDate = document.getElementById('subPurchaseDate').value;
  const durationValue = parseInt(document.getElementById('durationValue').value, 10);
  const durationUnit = document.getElementById('durationUnit').value;
  const expireDate = document.getElementById('subExpireDate').value;
  const price = document.getElementById('subPrice').value;
  const paymentStatus = document.getElementById('paymentStatus').value;
  const notes = document.getElementById('subNotes').value.trim();

  if (!customerName || !subType || !purchaseDate || !expireDate) {
    showToast('يرجى ملء جميع الحقول الإلزامية المطلوبة', 'error');
    return;
  }

  if (editId) {
    // تعديل اشتراك موجود
    const index = subscriptions.findIndex(s => s.id === editId);
    if (index !== -1) {
      subscriptions[index] = {
        ...subscriptions[index],
        customerName,
        customerPhone,
        subType,
        purchaseDate,
        durationValue,
        durationUnit,
        expireDate,
        price,
        paymentStatus,
        notes,
        updatedAt: new Date().toISOString()
      };
      showToast(`تم تحديث اشتراك الزبون ${customerName} بنجاح`, 'success');
    }
  } else {
    // إضافة اشتراك جديد
    const newSubscription = {
      id: 'sub_' + Date.now(),
      customerName,
      customerPhone,
      subType,
      purchaseDate,
      durationValue,
      durationUnit,
      expireDate,
      price,
      paymentStatus,
      notes,
      createdAt: new Date().toISOString()
    };
    subscriptions.unshift(newSubscription);
    showToast(`تمت إضافة الزبون ${customerName} بنجاح`, 'success');
  }

  saveSubscriptions();
  populatePlanFilterDropdown();
  renderApp();
  closeSubscriptionModal();
}

// حذف اشتراك
function deleteSubscription(id) {
  const sub = subscriptions.find(s => s.id === id);
  if (!sub) return;

  if (confirm(`هل أنت متأكد من رغبتك في حذف اشتراك الزبون "${sub.customerName}" (${sub.subType})؟`)) {
    subscriptions = subscriptions.filter(s => s.id !== id);
    saveSubscriptions();
    populatePlanFilterDropdown();
    renderApp();
    showToast('تم حذف الاشتراك بنجاح', 'info');
  }
}

// ========================================================
// نافذة التجديد السريع (Quick Renewal Modal)
// ========================================================
let currentRenewSub = null;
let renewValue = 1;
let renewUnit = 'months';

function openRenewModal(id) {
  const sub = subscriptions.find(s => s.id === id);
  if (!sub) return;

  currentRenewSub = sub;
  document.getElementById('renewSubscriptionId').value = sub.id;
  document.getElementById('renewCustomerName').textContent = sub.customerName;
  document.getElementById('renewPlanName').textContent = sub.subType;
  
  const currExp = new Date(sub.expireDate);
  document.getElementById('renewCurrentExpire').textContent = currExp.toLocaleDateString('ar-EG') + ' ' + currExp.toLocaleTimeString('ar-EG', {hour:'2-digit', minute:'2-digit'});

  // افتراضياً تجديد لنفس المدة السابقة أو شهر
  renewValue = sub.durationValue || 1;
  renewUnit = sub.durationUnit || 'months';
  calculateRenewPreview();

  const modal = document.getElementById('renewModal');
  modal.classList.remove('hidden');
  setTimeout(() => modal.classList.add('modal-show'), 10);
}

function setRenewDuration(val, unit) {
  renewValue = val;
  renewUnit = unit;
  calculateRenewPreview();
}

function calculateRenewPreview() {
  if (!currentRenewSub) return;
  const now = new Date();
  const currentExpiry = new Date(currentRenewSub.expireDate);

  // إذا كان الاشتراك منتهياً نبدأ من تاريخ اللحظة الحالية
  // أما إذا كان لا يزال سارياً نمدد فوق موعد الانتهاء المتبقي
  const baseDate = currentExpiry > now ? currentExpiry : now;
  const newExpiry = calculateExpiryDate(baseDate, renewValue, renewUnit);

  document.getElementById('renewNewExpirePreview').textContent = 
    newExpiry.toLocaleDateString('ar-EG') + ' ' + newExpiry.toLocaleTimeString('ar-EG', {hour:'2-digit', minute:'2-digit'});
}

function confirmRenewSubscription() {
  if (!currentRenewSub) return;
  const now = new Date();
  const currentExpiry = new Date(currentRenewSub.expireDate);
  const baseDate = currentExpiry > now ? currentExpiry : now;
  const newExpiry = calculateExpiryDate(baseDate, renewValue, renewUnit);

  currentRenewSub.expireDate = formatToDateTimeLocal(newExpiry);
  currentRenewSub.durationValue = renewValue;
  currentRenewSub.durationUnit = renewUnit;
  currentRenewSub.updatedAt = new Date().toISOString();

  saveSubscriptions();
  renderApp();
  closeRenewModal();
  showToast(`تم تجديد اشتراك ${currentRenewSub.customerName} بنجاح!`, 'success');
}

function closeRenewModal() {
  const modal = document.getElementById('renewModal');
  modal.classList.remove('modal-show');
  setTimeout(() => modal.classList.add('hidden'), 200);
}

// ========================================================
// التصدير والاستيراد (Export / Import / CSV)
// ========================================================
function exportBackupJSON() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(subscriptions, null, 2));
  const downloadAnchor = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `subscriptions_backup_${dateStr}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast('تم تنزيل النسخة الاحتياطية بنجاح', 'success');
}

function handleImportBackup(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(evt) {
    try {
      const imported = JSON.parse(evt.target.result);
      if (Array.isArray(imported)) {
        if (confirm(`تم العثور على ${imported.length} اشتراك. هل تريد استبدال البيانات الحالية بالنسخة المستوردة؟`)) {
          subscriptions = imported;
          saveSubscriptions(true);
          populatePlanFilterDropdown();
          renderApp();
          showToast('تم استيراد البيانات بنجاح!', 'success');
        }
      } else {
        showToast('ملف غير صالح، يجب أن يحتوي على مصفوفة اشتراكات', 'error');
      }
    } catch (err) {
      showToast('حدث خطأ أثناء قراءة ملف النسخة الاحتياطية', 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

function exportToCSV() {
  if (subscriptions.length === 0) {
    showToast('لا توجد بيانات لتصديرها', 'error');
    return;
  }

  const headers = ['اسم الزبون', 'رقم الهاتف', 'نوع الاشتراك', 'تاريخ الشراء', 'المدة', 'تاريخ الانتهاء', 'الحالة', 'السعر', 'ملاحظات'];
  
  const rows = subscriptions.map(sub => {
    const statusInfo = getSubscriptionStatusInfo(sub.expireDate);
    const durationLabel = getDurationArabicLabel(sub.durationValue, sub.durationUnit);

    return [
      `"${sub.customerName || ''}"`,
      `"${sub.customerPhone || ''}"`,
      `"${sub.subType || ''}"`,
      `"${sub.purchaseDate || ''}"`,
      `"${durationLabel}"`,
      `"${sub.expireDate || ''}"`,
      `"${statusInfo.label}"`,
      `"${sub.price || 0}"`,
      `"${(sub.notes || '').replace(/"/g, '""')}"`
    ];
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `قائمة_اشتراكات_الزبائن_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  showToast('تم تصدير ملف Excel / CSV بنجاح', 'success');
}

// ========================================================
// أدوات المساعدة (Helpers & Toasts & Clock)
// ========================================================
function updateLiveClock() {
  const clockEl = document.getElementById('liveClock');
  if (clockEl) {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  const colors = {
    success: 'bg-emerald-600 text-white shadow-emerald-200',
    error: 'bg-rose-600 text-white shadow-rose-200',
    info: 'bg-purple-600 text-white shadow-purple-200'
  };

  const icons = {
    success: 'fa-solid fa-circle-check',
    error: 'fa-solid fa-circle-exclamation',
    info: 'fa-solid fa-circle-info'
  };

  toast.className = `flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-lg text-xs font-bold transition-all duration-300 transform translate-y-3 opacity-0 ${colors[type] || colors.info}`;
  toast.innerHTML = `
    <i class="${icons[type] || icons.info}"></i>
    <span>${escapeHtml(message)}</span>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.remove('translate-y-3', 'opacity-0');
  }, 10);

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
