/**
 * تطبيق نظام إدارة اشتراكات الزبائن
 * Customer Subscriptions Manager
 */

// المفاتيح المستخدمة للتخزين المحلي (نحتفظ بنفس المفتاح لضمان عدم ضياع بيانات المستخدمين الحالية)
const STORAGE_KEY = 'customer_subscriptions_ig_v2';
const USER_MODIFIED_KEY = 'customer_subscriptions_user_modified';
const DELETED_KEY = 'customer_subscriptions_deleted_v1';
const CLOUD_CONFIG_KEY = 'submanager_cloud_config_v1';
const CLOUD_PENDING_KEY = 'submanager_cloud_pending_v1';
const LANG_KEY = 'submanager_lang_v1';
const GIST_FILENAME = 'submanager-subscriptions.json';
const GIST_DESCRIPTION = 'SubManager Cloud Sync (Private)';

// حالة التطبيق (State)
let currentLang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar';
let subscriptions = [];
let deletedIds = {};
let pendingUrlSubscriptions = null;
let activeCloudProviderTab = 'github';
let isCloudSyncing = false;
let cloudSyncTimer = null;
let currentFilter = {
  status: 'all',      // 'all' | 'active' | 'expiring_soon' | 'expired'
  plan: 'all',        // 'all' | 'Netflix 4K' | ...
  search: '',
  sortBy: 'expire_asc'
};

// قاموس اللغتين (العربية / الإنجليزية)
const I18N = {
  ar: {
    pageTitle: 'نظام إدارة اشتراكات الزبائن | SubManager',
    langSwitchBtn: 'English',
    appTitle: 'إدارة اشتراكات الزبائن',
    appSubtitle: 'متابعة دقيقة لمواعيد انتهاء الاشتراكات وحالة العملاء',
    currentTime: 'الوقت الحالي',
    cloudSyncIdle: 'المزامنة التلقائية',
    cloudSyncing: 'جاري المزامنة...',
    cloudSyncError: 'تعذر المزامنة',
    cloudSyncConnected: 'متصل ✓',
    cloudSyncTitle: 'المزامنة التلقائية السحابية بين الهاتف والحاسوب',
    copySyncLink: 'نسخ رابط المزامنة',
    copyLinkTitle: 'نسخ رابط يحتوي على جميع اشتراكاتك لفتحه في جهاز آخر',
    exportBackup: 'تصدير نسخة',
    exportTitle: 'تصدير نسخة احتياطية',
    importBackup: 'استيراد',
    importTitle: 'استيراد بيانات',
    newSubscription: 'اشتراك جديد',
    statsHeading: 'خانات الاشتراكات وحالتها',
    statsHint: 'انقر على أي خانة لتصفية المشتركين فوراً',
    statTotalLabel: 'إجمالي الاشتراكات',
    statTotalSub: 'كل الاشتراكات المسجلة',
    statActiveLabel: 'سارية ونشطة',
    statActiveSub: 'اشتراكات صالحة ومستمرة',
    statExpiringLabel: 'قربت على الانتهاء (≤ 3 أيام)',
    statExpiringSub: 'تحتاج متابعة وتجديد قريباً',
    statExpiredLabel: 'اشتراكات منتهية',
    statExpiredSub: 'اشتراكات بحاجة للتجديد',
    plansLabel: 'خانات الباقات:',
    allPlansCount: 'كل الباقات ({count})',
    searchPlaceholder: 'ابحث باسم الزبون، رقم الهاتف، نوع الاشتراك، أو الملاحظات...',
    filterTypeLabel: 'النوع:',
    allTypes: 'كل الأنواع',
    filterStatusLabel: 'الحالة:',
    allStatuses: 'كل الحالات',
    statusActiveOpt: 'نشط وساري',
    statusExpiringOpt: 'قارب على الانتهاء (≤ 3 أيام)',
    statusExpiredOpt: 'منتهي الصلاحية',
    sortLabel: 'ترتيب:',
    sortExpireAsc: 'موعد الانتهاء (الأقرب أولاً)',
    sortExpireDesc: 'موعد الانتهاء (الأبعد أولاً)',
    sortPurchaseDesc: 'تاريخ الشراء (الأحدث أولاً)',
    sortNameAsc: 'اسم الزبون (أ - ي)',
    printTitle: 'طباعة الجدول',
    exportCsvTitle: 'تصدير كملف Excel / CSV',
    tableTitle: 'قائمة الزبائن والاشتراكات',
    filteredCount: '{filtered} من إجمالي {total}',
    realtimeHint: 'تحديث الحسابات والمواعيد فوري في الوقت الفعلي',
    colCustomer: 'اسم الزبون',
    colPlan: 'نوع الاشتراك',
    colPurchaseDate: 'تاريخ ووقت الشراء',
    colDuration: 'المدة',
    colExpireDate: 'تاريخ ووقت الانتهاء',
    colStatus: 'حالة الاشتراك / المتبقي',
    colActions: 'الإجراءات',
    emptyTitle: 'لا توجد اشتراكات مطابقة',
    emptyDesc: 'لم يتم العثور على أي زبائن مسجلين بهذه المعايير، يمكنك إضافة اشتراك جديد أو تغيير خيارات البحث.',
    emptyBtn: '+ إضافة اشتراك جديد',
    footerNote: 'البيانات محفوظة محلياً في متصفحك، ويمكنك نقلها لأي جهاز عبر المزامنة السحابية أو الرابط أو النسخة الاحتياطية',
    footerCopy: 'نظام إدارة اشتراكات الزبائن © 2026',
    currency: 'دج',
    actRenew: 'تجديد الاشتراك',
    actEdit: 'تعديل البيانات',
    actDelete: 'حذف الاشتراك',
    addModalTitle: 'إضافة اشتراك جديد للزبون',
    editModalTitle: 'تعديل بيانات اشتراك الزبون',
    subModalSubtitle: 'سجل بيانات الزبون والمدة ليتم حساب موعد الانتهاء فوراً',
    labelCustName: 'اسم الزبون',
    phCustName: 'مثال: أحمد محمد',
    labelCustPhone: 'رقم الهاتف (اختياري)',
    phCustPhone: 'مثال: 0550123456',
    labelSubType: 'نوع الاشتراك',
    phSubType: 'اختر من القائمة أو اكتب نوعاً جديداً...',
    labelPurchaseDate: 'تاريخ وتوقيت الشراء والبدء',
    btnNow: 'اللحظة الحالية',
    labelDuration: 'مدة الاشتراك',
    durationHint: 'اختر مدة سريعة أو حدد يدوياً:',
    quick1Month: '1 شهر',
    quick3Months: '3 أشهر',
    quick6Months: '6 أشهر',
    quick1Year: 'سنة كاملة',
    labelAmount: 'الرقم / المقدار:',
    labelUnit: 'الوحدة:',
    unitDays: 'يوم',
    unitMonths: 'شهر (30 يوم)',
    unitYears: 'سنة (365 يوم)',
    unitHours: 'ساعات (تجريبي)',
    labelExpireDate: 'تاريخ ووقت الانتهاء (محسوب تلقائياً)',
    badgeAutoCalc: 'حساب فوري',
    expireHint: 'يتم احتساب وقت الانتهاء تلقائياً، ويمكنك تعديله يدوياً إذا أردت وقتاً مخصصاً.',
    labelPrice: 'السعر / المبلغ المدفوع (اختياري)',
    phPrice: 'مثال: 1500',
    labelPaymentStatus: 'حالة الدفع',
    payPaid: 'مدفوع بالكامل',
    payPartial: 'مدفوع جزئياً',
    payUnpaid: 'غير مدفوع (مؤجل)',
    labelNotes: 'ملاحظات إضافية أو بيانات الحساب (اختياري)',
    phNotes: 'بريد الحساب، كلمة السر، اسم الشاشة/الملف، أو أي ملاحظة هامة...',
    btnCancel: 'إلغاء',
    btnSaveSub: 'حفظ الاشتراك',
    renewModalTitle: 'تجديد اشتراك الزبون',
    renewPlanLabel: 'نوع الاشتراك:',
    renewCurrentExpLabel: 'تاريخ الانتهاء الحالي:',
    renewChooseDuration: 'اختر مدة التمديد الجديدة:',
    renewPlus1M: '+ 1 شهر',
    renewPlus3M: '+ 3 أشهر',
    renewPlus1Y: '+ 1 سنة',
    renewNewExpLabel: 'تاريخ الانتهاء الجديد بعد التجديد:',
    renewNote: 'إذا كان الاشتراك منتهياً سيبدأ التجديد من الآن، أما إن كان سارياً فسيتم التمديد فوق تاريخ الانتهاء المتبقي.',
    btnConfirmRenew: 'تأكيد التجديد الآن',
    syncConflictTitle: 'استيراد اشتراكات من الرابط',
    syncConflictSubtitle: 'يوجد اشتراكات محفوظة مسبقاً على هذا الجهاز',
    syncConflictDesc: 'الرابط الذي فتحته يحتوي على ({incoming}) اشتراك، بينما يوجد على هذا المتصفح ({local}) اشتراك محفوظ مسبقاً. اختر كيف تريد المتابعة:',
    syncReplaceBtn: 'فتح اشتراكات الرابط (استبدال بيانات هذا الجهاز)',
    syncMergeBtn: 'دمج القائمتين معاً بدون حذف أي اشتراك',
    syncKeepBtn: 'الإبقاء على اشتراكات هذا الجهاز فقط',
    cloudModalTitle: 'المزامنة التلقائية السحابية',
    cloudModalSubtitle: 'مزامنة فورية بين الهاتف والحاسوب بنفس الرابط العادي',
    cloudSyncNow: 'مزامنة الآن',
    cloudDisconnect: 'فصل المزامنة',
    tabGithub: 'GitHub Gist (موصى به)',
    tabFirebase: 'Firebase DB',
    githubInstructionsHtml: '<p class="font-bold text-indigo-900">خطوات الربط مرة واحدة فقط (بحسابك في GitHub):</p><ol class="list-decimal list-inside space-y-1 text-[11px] text-slate-600"><li>افتح رابط إنشاء الرمز الجاهز: <a href="https://github.com/settings/tokens/new?scopes=gist&description=SubManager+Sync" target="_blank" class="text-indigo-600 font-bold underline hover:text-indigo-800">إنشاء GitHub Token (صلاحية gist فقط)</a></li><li>اضغط <strong>Generate token</strong> في الأسفل ثم انسخ الرمز.</li><li>الصق الرمز هنا على الهاتف، ثم الصق <strong>نفس الرمز</strong> مرة واحدة على الحاسوب.</li></ol><p class="text-[11px] text-indigo-700 font-semibold pt-1">تُحفظ بياناتك في Private Gist سري لا يراه أحد غيرك، وتتزامن تلقائياً بين الجهازين!</p>',
    toggleTokenTitle: 'إظهار / إخفاء',
    firebaseHintHtml: 'أدخل رابط قاعدة بيانات <strong>Firebase Realtime Database</strong> الخاصة بك (ينتهي بـ <span class="font-mono" dir="ltr">.firebaseio.com</span>).',
    firebaseUrlLabel: 'رابط قاعدة البيانات (Database URL)',
    firebaseSecretLabel: 'رمز المصادقة / Auth Secret (اختياري)',
    phFirebaseSecret: 'اتركه فارغاً إذا كانت القواعد مهيأة بدونه',
    btnClose: 'إغلاق',
    btnSaveCloudSync: 'حفظ وتفعيل المزامنة الآن',
    cloudConnectedGh: 'متصل بحساب GitHub ({user})',
    cloudConnectedFb: 'متصل بقاعدة بيانات Firebase',
    cloudLastSync: 'آخر مزامنة: {time}',
    cloudReady: 'جاهز',
    statusExpired: 'منتهي',
    statusExpiring: 'أوشك على الانتهاء',
    statusActive: 'ساري ونشط',
    endedToday: 'انتهى اليوم منذ {h} س',
    endedYesterday: 'انتهى أمس',
    endedDaysAgo: 'منتهي منذ {d} يوم',
    remDaysHours: 'باقي {d} يوم و {h} س',
    remHoursMins: 'باقي {h} ساعة و {m} د',
    remMinsOnly: 'باقي {m} دقيقة فقط!',
    connectingLabel: 'جاري الربط والمزامنة...',
    toastUrlLoaded: 'تم فتح {count} اشتراك من الرابط بنجاح!',
    toastUrlDecodeErr: 'تعذر قراءة بيانات الاشتراكات من الرابط',
    toastSaveErr: 'خطأ في حفظ البيانات في المتصفح',
    toastSyncReplaced: 'تم استبدال القائمة بـ {count} اشتراك من الرابط',
    toastSyncMerged: 'تم دمج الاشتراكات بنجاح (إضافة {count} اشتراك جديد)',
    toastSyncKept: 'تم الاحتفاظ باشتراكات هذا الجهاز',
    toastLinkCopied: 'تم نسخ رابط المزامنة! افتحه على الحاسوب أو الهاتف لفتح نفس الاشتراكات.',
    toastCopyFallback: 'انسخ الرابط مباشرة من شريط العنوان في المتصفح',
    toastSyncSuccess: 'تمت المزامنة بنجاح ({count} اشتراك)',
    toastTokenInvalid: 'رمز GitHub غير صالح أو لا يملك صلاحية gist',
    toastCloudOffline: 'تعذر الاتصال بالسحابة، بياناتك محفوظة محلياً بأمان',
    toastEnterToken: 'يرجى إدخال GitHub Token أولاً',
    toastGhCreated: 'تم إنشاء مساحة المزامنة السرية لحساب {user} بنجاح!',
    toastGhLinked: 'تم الربط ومزامنة اشتراكاتك من حساب {user} بنجاح!',
    toastInvalidFb: 'يرجى إدخال رابط Firebase صحيح يبدأ بـ https://',
    toastFbLinked: 'تم الربط والمزامنة مع Firebase بنجاح!',
    toastConnectFail: 'فشل الربط! تأكد من الاتصال بالإنترنت وصحة البيانات',
    confirmDisconnect: 'هل تريد فصل المزامنة السحابية عن هذا الجهاز؟ (ستبقى اشتراكاتك محفوظة محلياً)',
    toastDisconnected: 'تم فصل المزامنة السحابية عن هذا الجهاز',
    toastRequiredFields: 'يرجى ملء جميع الحقول الإلزامية المطلوبة',
    toastUpdatedSub: 'تم تحديث اشتراك الزبون {name} بنجاح',
    toastAddedSub: 'تمت إضافة الزبون {name} بنجاح',
    confirmDeleteSub: 'هل أنت متأكد من رغبتك في حذف اشتراك الزبون "{name}" ({plan})؟',
    toastDeletedSub: 'تم حذف الاشتراك بنجاح',
    toastRenewedSub: 'تم تجديد اشتراك {name} بنجاح!',
    toastExportBackup: 'تم تنزيل النسخة الاحتياطية بنجاح',
    confirmImportBackup: 'تم العثور على {count} اشتراك. هل تريد استبدال البيانات الحالية بالنسخة المستوردة؟',
    toastImportSuccess: 'تم استيراد البيانات بنجاح!',
    toastImportInvalid: 'ملف غير صالح، يجب أن يحتوي على مصفوفة اشتراكات',
    toastImportErr: 'حدث خطأ أثناء قراءة ملف النسخة الاحتياطية',
    toastNoCsvData: 'لا توجد بيانات لتصديرها',
    toastCsvSuccess: 'تم تصدير ملف Excel / CSV بنجاح',
    csvHeaders: ['اسم الزبون', 'رقم الهاتف', 'نوع الاشتراك', 'تاريخ الشراء', 'المدة', 'تاريخ الانتهاء', 'الحالة', 'السعر', 'ملاحظات'],
    csvFilenamePrefix: 'قائمة_اشتراكات_الزبائن'
  },
  en: {
    pageTitle: 'Customer Subscriptions Manager | SubManager',
    langSwitchBtn: 'العربية',
    appTitle: 'Customer Subscriptions',
    appSubtitle: 'Track subscription expiry dates and customer status accurately',
    currentTime: 'Current Time',
    cloudSyncIdle: 'Auto Cloud Sync',
    cloudSyncing: 'Syncing...',
    cloudSyncError: 'Sync Failed',
    cloudSyncConnected: 'Connected ✓',
    cloudSyncTitle: 'Automatic cloud sync between phone and PC',
    copySyncLink: 'Copy Sync Link',
    copyLinkTitle: 'Copy a link containing all your subscriptions to open on another device',
    exportBackup: 'Export',
    exportTitle: 'Export backup JSON',
    importBackup: 'Import',
    importTitle: 'Import backup JSON',
    newSubscription: 'New Subscription',
    statsHeading: 'Subscriptions Overview',
    statsHint: 'Click any card to filter immediately',
    statTotalLabel: 'Total Subscriptions',
    statTotalSub: 'All recorded customers',
    statActiveLabel: 'Active',
    statActiveSub: 'Valid & active subscriptions',
    statExpiringLabel: 'Expiring Soon (≤ 3 days)',
    statExpiringSub: 'Needs follow-up & renewal soon',
    statExpiredLabel: 'Expired',
    statExpiredSub: 'Subscriptions needing renewal',
    plansLabel: 'Plans:',
    allPlansCount: 'All Plans ({count})',
    searchPlaceholder: 'Search by customer name, phone, plan type, or notes...',
    filterTypeLabel: 'Plan:',
    allTypes: 'All Plans',
    filterStatusLabel: 'Status:',
    allStatuses: 'All Statuses',
    statusActiveOpt: 'Active',
    statusExpiringOpt: 'Expiring Soon (≤ 3 days)',
    statusExpiredOpt: 'Expired',
    sortLabel: 'Sort:',
    sortExpireAsc: 'Expiry Date (Soonest first)',
    sortExpireDesc: 'Expiry Date (Latest first)',
    sortPurchaseDesc: 'Purchase Date (Newest first)',
    sortNameAsc: 'Customer Name (A - Z)',
    printTitle: 'Print table',
    exportCsvTitle: 'Export to Excel / CSV',
    tableTitle: 'Customers & Subscriptions',
    filteredCount: '{filtered} of {total} total',
    realtimeHint: 'Real-time expiry & countdown updates',
    colCustomer: 'Customer',
    colPlan: 'Plan',
    colPurchaseDate: 'Purchase Date',
    colDuration: 'Duration',
    colExpireDate: 'Expiry Date',
    colStatus: 'Status / Remaining',
    colActions: 'Actions',
    emptyTitle: 'No matching subscriptions',
    emptyDesc: 'No customers matched these filters. Try adding a new subscription or clearing your search.',
    emptyBtn: '+ Add New Subscription',
    footerNote: 'Data is saved locally in your browser and can sync across devices via Cloud Sync, link, or backup file.',
    footerCopy: 'Customer Subscriptions Manager © 2026',
    currency: 'DZD',
    actRenew: 'Renew Subscription',
    actEdit: 'Edit Details',
    actDelete: 'Delete Subscription',
    addModalTitle: 'Add New Customer Subscription',
    editModalTitle: 'Edit Customer Subscription',
    subModalSubtitle: 'Enter customer details and duration to auto-calculate the expiry date',
    labelCustName: 'Customer Name',
    phCustName: 'e.g. Ahmed Mohamed',
    labelCustPhone: 'Phone Number (optional)',
    phCustPhone: 'e.g. 0550123456',
    labelSubType: 'Subscription Plan',
    phSubType: 'Choose from list or type a custom plan...',
    labelPurchaseDate: 'Purchase & Start Date/Time',
    btnNow: 'Right Now',
    labelDuration: 'Duration',
    durationHint: 'Choose a preset or enter manually:',
    quick1Month: '1 Month',
    quick3Months: '3 Months',
    quick6Months: '6 Months',
    quick1Year: '1 Year',
    labelAmount: 'Amount:',
    labelUnit: 'Unit:',
    unitDays: 'Day(s)',
    unitMonths: 'Month(s) (30d)',
    unitYears: 'Year(s) (365d)',
    unitHours: 'Hour(s) (Trial)',
    labelExpireDate: 'Expiration Date & Time (Auto-calculated)',
    badgeAutoCalc: 'Instant',
    expireHint: 'Calculated automatically, and you can also adjust it manually if needed.',
    labelPrice: 'Price / Paid Amount (optional)',
    phPrice: 'e.g. 1500',
    labelPaymentStatus: 'Payment Status',
    payPaid: 'Fully Paid',
    payPartial: 'Partially Paid',
    payUnpaid: 'Unpaid (Pending)',
    labelNotes: 'Extra Notes or Account Info (optional)',
    phNotes: 'Account email, password, profile/screen name, or important notes...',
    btnCancel: 'Cancel',
    btnSaveSub: 'Save Subscription',
    renewModalTitle: 'Renew Customer Subscription',
    renewPlanLabel: 'Plan:',
    renewCurrentExpLabel: 'Current Expiry:',
    renewChooseDuration: 'Select extension duration:',
    renewPlus1M: '+ 1 Month',
    renewPlus3M: '+ 3 Months',
    renewPlus1Y: '+ 1 Year',
    renewNewExpLabel: 'New Expiry Date After Renewal:',
    renewNote: 'If expired, renewal starts from now; if still active, time is added on top of the remaining duration.',
    btnConfirmRenew: 'Confirm Renewal',
    syncConflictTitle: 'Import Subscriptions from Link',
    syncConflictSubtitle: 'Existing saved subscriptions found on this device',
    syncConflictDesc: 'This link contains ({incoming}) subscriptions, while this browser already has ({local}) saved subscriptions. How would you like to proceed?',
    syncReplaceBtn: 'Load link subscriptions (replace this device)',
    syncMergeBtn: 'Merge both lists without losing any data',
    syncKeepBtn: 'Keep only this device data',
    cloudModalTitle: 'Automatic Cloud Sync',
    cloudModalSubtitle: 'Real-time sync between phone & PC using the same plain URL',
    cloudSyncNow: 'Sync Now',
    cloudDisconnect: 'Disconnect',
    tabGithub: 'GitHub Gist (Recommended)',
    tabFirebase: 'Firebase DB',
    githubInstructionsHtml: '<p class="font-bold text-indigo-900">One-time setup (with your GitHub account):</p><ol class="list-decimal list-inside space-y-1 text-[11px] text-slate-600"><li>Open the pre-configured token link: <a href="https://github.com/settings/tokens/new?scopes=gist&description=SubManager+Sync" target="_blank" class="text-indigo-600 font-bold underline hover:text-indigo-800">Create GitHub Token (gist scope only)</a></li><li>Click <strong>Generate token</strong> at the bottom and copy it.</li><li>Paste the token here on your phone, then paste the <strong>same token</strong> once on your PC.</li></ol><p class="text-[11px] text-indigo-700 font-semibold pt-1">Your data is saved in a Private Gist visible only to you and syncs automatically!</p>',
    toggleTokenTitle: 'Show / Hide',
    firebaseHintHtml: 'Enter your <strong>Firebase Realtime Database</strong> URL (ends with <span class="font-mono" dir="ltr">.firebaseio.com</span>).',
    firebaseUrlLabel: 'Database URL',
    firebaseSecretLabel: 'Auth Secret (optional)',
    phFirebaseSecret: 'Leave blank if database rules do not require a secret',
    btnClose: 'Close',
    btnSaveCloudSync: 'Save & Enable Sync',
    cloudConnectedGh: 'Connected to GitHub ({user})',
    cloudConnectedFb: 'Connected to Firebase DB',
    cloudLastSync: 'Last sync: {time}',
    cloudReady: 'Ready',
    statusExpired: 'Expired',
    statusExpiring: 'Expiring Soon',
    statusActive: 'Active',
    endedToday: 'Ended today ({h}h ago)',
    endedYesterday: 'Ended yesterday',
    endedDaysAgo: 'Expired {d}d ago',
    remDaysHours: '{d}d {h}h left',
    remHoursMins: '{h}h {m}m left',
    remMinsOnly: '{m}m left!',
    connectingLabel: 'Connecting & syncing...',
    toastUrlLoaded: 'Loaded {count} subscriptions from link!',
    toastUrlDecodeErr: 'Could not read subscriptions from link',
    toastSaveErr: 'Error saving data in browser',
    toastSyncReplaced: 'Replaced list with {count} subscriptions from link',
    toastSyncMerged: 'Merged subscriptions successfully ({count} new added)',
    toastSyncKept: 'Kept existing data on this device',
    toastLinkCopied: 'Sync link copied! Open it on your PC or phone to load the same subscriptions.',
    toastCopyFallback: 'Copy the URL directly from your browser address bar',
    toastSyncSuccess: 'Synced successfully ({count} subscriptions)',
    toastTokenInvalid: 'Invalid GitHub token or missing gist scope',
    toastCloudOffline: 'Cloud unreachable; data is safely saved locally',
    toastEnterToken: 'Please enter a GitHub Token first',
    toastGhCreated: 'Created private sync Gist for {user}!',
    toastGhLinked: 'Connected and synced subscriptions from {user}!',
    toastInvalidFb: 'Please enter a valid Firebase URL starting with https://',
    toastFbLinked: 'Connected and synced with Firebase!',
    toastConnectFail: 'Connection failed! Check internet and credentials',
    confirmDisconnect: 'Disconnect cloud sync from this device? (Your local subscriptions will remain saved)',
    toastDisconnected: 'Cloud sync disconnected from this device',
    toastRequiredFields: 'Please fill in all required fields',
    toastUpdatedSub: 'Updated {name}\'s subscription',
    toastAddedSub: 'Added customer {name} successfully',
    confirmDeleteSub: 'Are you sure you want to delete "{name}" ({plan})?',
    toastDeletedSub: 'Subscription deleted',
    toastRenewedSub: 'Renewed {name}\'s subscription!',
    toastExportBackup: 'Backup downloaded successfully',
    confirmImportBackup: 'Found {count} subscriptions. Replace current data with the imported backup?',
    toastImportSuccess: 'Data imported successfully!',
    toastImportInvalid: 'Invalid file; must contain a subscriptions array',
    toastImportErr: 'Error reading backup file',
    toastNoCsvData: 'No data to export',
    toastCsvSuccess: 'Exported Excel / CSV file successfully',
    csvHeaders: ['Customer Name', 'Phone', 'Plan', 'Purchase Date', 'Duration', 'Expiry Date', 'Status', 'Price', 'Notes'],
    csvFilenamePrefix: 'customer_subscriptions'
  }
};

function t(key, params = {}) {
  const dict = I18N[currentLang] || I18N.ar;
  let str = dict[key] !== undefined ? dict[key] : (I18N.ar[key] || key);
  if (typeof str !== 'string') return str;
  Object.keys(params).forEach(k => {
    str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), params[k]);
  });
  return str;
}

function getDateLocale() {
  return currentLang === 'en' ? 'en-US' : 'ar-EG';
}

function applyLanguage(lang) {
  currentLang = lang === 'en' ? 'en' : 'ar';
  localStorage.setItem(LANG_KEY, currentLang);

  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('pageTitle');

  const langBtnText = document.getElementById('langToggleText');
  if (langBtnText) langBtnText.textContent = t('langSwitchBtn');

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });

  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });

  updateCloudSyncUI();
  updateLiveClock();
  populatePlanFilterDropdown();
  renderApp();

  if (currentRenewSub) {
    const currExp = new Date(currentRenewSub.expireDate);
    const locale = getDateLocale();
    document.getElementById('renewCurrentExpire').textContent =
      currExp.toLocaleDateString(locale) + ' ' + currExp.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    calculateRenewPreview();
  }
}

function toggleLanguage() {
  applyLanguage(currentLang === 'ar' ? 'en' : 'ar');
}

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
  applyLanguage(currentLang);
  await loadSubscriptions();
  updateCloudSyncUI();
  updateLiveClock();
  setInterval(updateLiveClock, 1000);

  // مزامنة تلقائية عند فتح الصفحة أو العودة إليها أو كل 30 ثانية
  if (getCloudConfig()) {
    syncWithCloud(false);
  }
  setInterval(() => {
    if (getCloudConfig()) syncWithCloud(false);
  }, 30000);
  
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

// تحديث رابط المتصفح ليتضمن أحدث الاشتراكات عند عدم استخدام المزامنة السحابية
async function syncUrlHash() {
  if (getCloudConfig()) return;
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

function isLocalUserModified() {
  return localStorage.getItem(USER_MODIFIED_KEY) !== 'false';
}

function loadDeletedIds() {
  try {
    const raw = localStorage.getItem(DELETED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    // تنظيف سجلات الحذف الأقدم من 90 يوماً
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const cleaned = {};
    Object.keys(parsed).forEach(k => {
      if (typeof parsed[k] === 'number' && parsed[k] > cutoff) {
        cleaned[k] = parsed[k];
      }
    });
    return cleaned;
  } catch {
    return {};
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
      showToast(t('toastUrlLoaded', { count: urlSubs.length }), 'success');
      return;
    }

    if (areSubscriptionsEqual(subscriptions, urlSubs)) {
      return;
    }

    // يوجد بيانات مختلفة على الجهازين: نعرض خيارات الاستبدال أو الدمج للمستخدم
    pendingUrlSubscriptions = urlSubs;
    const desc = document.getElementById('syncConflictDesc');
    if (desc) {
      desc.textContent = t('syncConflictDesc', { incoming: urlSubs.length, local: subscriptions.length });
    }
    openSyncConflictModal();
  } catch (e) {
    console.error('Error decoding URL subscriptions:', e);
    showToast(t('toastUrlDecodeErr'), 'error');
    await syncUrlHash();
  }
}

// تحميل البيانات من LocalStorage ومن الرابط
async function loadSubscriptions() {
  let hasExistingUserData = false;
  deletedIds = loadDeletedIds();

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
          saveSubscriptions(true, { skipCloudPush: true });
        } catch {
          subscriptions = DEFAULT_SAMPLE_DATA();
          saveSubscriptions(false, { skipCloudPush: true });
        }
      } else {
        subscriptions = DEFAULT_SAMPLE_DATA();
        saveSubscriptions(false, { skipCloudPush: true });
      }
    }
  } catch (e) {
    console.error('Error loading subscriptions:', e);
    subscriptions = DEFAULT_SAMPLE_DATA();
    saveSubscriptions(false, { skipCloudPush: true });
  }

  await checkAndApplyUrlData(hasExistingUserData);
  populatePlanFilterDropdown();
  renderQuickPlanPills();
  renderApp();
}

// حفظ البيانات في LocalStorage وتحديث الرابط أو المزامنة السحابية
function saveSubscriptions(isUserModified = true, options = {}) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subscriptions));
    localStorage.setItem(USER_MODIFIED_KEY, isUserModified ? 'true' : 'false');
    localStorage.setItem(DELETED_KEY, JSON.stringify(deletedIds));
    syncUrlHash();

    if (isUserModified && !options.skipCloudPush && getCloudConfig()) {
      localStorage.setItem(CLOUD_PENDING_KEY, 'true');
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = setTimeout(() => {
        syncWithCloud(false);
      }, 250);
    }
  } catch (e) {
    showToast(t('toastSaveErr'), 'error');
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

function applyReplacedSubscriptions(newList) {
  const nowTs = Date.now();
  const nextIds = new Set(newList.map(item => item.id));
  subscriptions.forEach(oldItem => {
    if (!nextIds.has(oldItem.id)) {
      deletedIds[oldItem.id] = nowTs;
    }
  });
  newList.forEach(item => {
    if (item && item.id) delete deletedIds[item.id];
  });
  subscriptions = newList;
}

function resolveSyncConflict(action) {
  if (action === 'replace' && Array.isArray(pendingUrlSubscriptions)) {
    applyReplacedSubscriptions(pendingUrlSubscriptions);
    saveSubscriptions(true);
    showToast(t('toastSyncReplaced', { count: subscriptions.length }), 'success');
  } else if (action === 'merge' && Array.isArray(pendingUrlSubscriptions)) {
    const mapById = new Map(subscriptions.map(item => [item.id, item]));
    let added = 0;
    pendingUrlSubscriptions.forEach(item => {
      if (item && item.id) delete deletedIds[item.id];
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
    showToast(t('toastSyncMerged', { count: added }), 'success');
  } else {
    syncUrlHash();
    showToast(t('toastSyncKept'), 'info');
  }

  pendingUrlSubscriptions = null;
  closeSyncConflictModal();
  populatePlanFilterDropdown();
  renderApp();
}

async function copySyncLink() {
  const encoded = await encodeSubscriptionsForUrl(subscriptions);
  const url = `${window.location.origin}${window.location.pathname}#data=${encoded}`;
  if (!getCloudConfig() && window.location.hash !== `#data=${encoded}`) {
    history.replaceState(null, '', `#data=${encoded}`);
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast(t('toastLinkCopied'), 'success');
  } catch {
    const tempInput = document.createElement('textarea');
    tempInput.value = url;
    tempInput.style.position = 'fixed';
    tempInput.style.opacity = '0';
    document.body.appendChild(tempInput);
    tempInput.select();
    try {
      document.execCommand('copy');
      showToast(t('toastLinkCopied'), 'success');
    } catch {
      showToast(t('toastCopyFallback'), 'info');
    }
    tempInput.remove();
  }
}

// ========================================================
// المزامنة التلقائية السحابية (GitHub Gist / Firebase RTDB)
// ========================================================
function getCloudConfig() {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    if (!cfg || !cfg.provider) return null;
    if (cfg.provider === 'github' && cfg.token) return cfg;
    if (cfg.provider === 'firebase' && cfg.firebaseUrl) return cfg;
    return null;
  } catch {
    return null;
  }
}

function saveCloudConfig(cfg) {
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cfg));
  updateCloudSyncUI();
}

function updateCloudSyncUI(syncState = 'idle') {
  const cfg = getCloudConfig();
  const dot = document.getElementById('cloudSyncDot');
  const btnText = document.getElementById('cloudSyncBtnText');
  const btn = document.getElementById('btnCloudSync');
  const banner = document.getElementById('cloudStatusBanner');
  const connectedLabel = document.getElementById('cloudConnectedLabel');
  const lastSyncLabel = document.getElementById('cloudLastSyncLabel');

  if (!dot || !btnText || !btn) return;

  if (!cfg) {
    dot.className = 'w-2 h-2 rounded-full bg-slate-400';
    btnText.textContent = t('cloudSyncIdle');
    btn.className = 'px-3 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition shadow-sm flex items-center gap-1.5';
    if (banner) banner.classList.add('hidden');
    return;
  }

  if (syncState === 'syncing') {
    dot.className = 'w-2 h-2 rounded-full bg-amber-500 animate-ping';
    btnText.textContent = t('cloudSyncing');
  } else if (syncState === 'error') {
    dot.className = 'w-2 h-2 rounded-full bg-rose-500';
    btnText.textContent = t('cloudSyncError');
  } else {
    dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
    btnText.textContent = t('cloudSyncConnected');
  }

  btn.className = 'px-3 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition shadow-sm flex items-center gap-1.5';

  if (banner) {
    banner.classList.remove('hidden');
    if (connectedLabel) {
      connectedLabel.textContent = cfg.provider === 'github'
        ? t('cloudConnectedGh', { user: cfg.username || 'Private Gist' })
        : t('cloudConnectedFb');
    }
    if (lastSyncLabel) {
      if (cfg.lastSyncedAt) {
        const d = new Date(cfg.lastSyncedAt);
        lastSyncLabel.textContent = t('cloudLastSync', {
          time: d.toLocaleTimeString(getDateLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
      } else {
        lastSyncLabel.textContent = t('cloudReady');
      }
    }
  }
}

function openCloudSyncModal() {
  const cfg = getCloudConfig();
  if (cfg) {
    switchCloudProviderTab(cfg.provider);
    if (cfg.provider === 'github') {
      document.getElementById('cloudGithubToken').value = cfg.token || '';
    } else {
      document.getElementById('cloudFirebaseUrl').value = cfg.firebaseUrl || '';
      document.getElementById('cloudFirebaseSecret').value = cfg.firebaseSecret || '';
    }
  } else {
    switchCloudProviderTab('github');
  }
  updateCloudSyncUI();
  const modal = document.getElementById('cloudSyncModal');
  modal.classList.remove('hidden');
  setTimeout(() => modal.classList.add('modal-show'), 10);
}

function closeCloudSyncModal() {
  const modal = document.getElementById('cloudSyncModal');
  modal.classList.remove('modal-show');
  setTimeout(() => modal.classList.add('hidden'), 200);
}

function switchCloudProviderTab(provider) {
  activeCloudProviderTab = provider;
  const tabGh = document.getElementById('tabProviderGithub');
  const tabFb = document.getElementById('tabProviderFirebase');
  const panelGh = document.getElementById('panelGithubSync');
  const panelFb = document.getElementById('panelFirebaseSync');

  if (provider === 'github') {
    tabGh.className = 'py-2 px-3 text-xs font-bold rounded-lg bg-white text-indigo-700 shadow-sm transition flex items-center justify-center gap-1.5';
    tabFb.className = 'py-2 px-3 text-xs font-bold rounded-lg text-slate-600 hover:text-slate-800 transition flex items-center justify-center gap-1.5';
    panelGh.classList.remove('hidden');
    panelFb.classList.add('hidden');
  } else {
    tabFb.className = 'py-2 px-3 text-xs font-bold rounded-lg bg-white text-indigo-700 shadow-sm transition flex items-center justify-center gap-1.5';
    tabGh.className = 'py-2 px-3 text-xs font-bold rounded-lg text-slate-600 hover:text-slate-800 transition flex items-center justify-center gap-1.5';
    panelFb.classList.remove('hidden');
    panelGh.classList.add('hidden');
  }
}

function toggleTokenVisibility() {
  const input = document.getElementById('cloudGithubToken');
  const icon = document.getElementById('tokenEyeIcon');
  if (input.type === 'password') {
    input.type = 'text';
    icon.className = 'fa-regular fa-eye-slash';
  } else {
    input.type = 'password';
    icon.className = 'fa-regular fa-eye';
  }
}

async function githubApiFetch(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    cache: 'no-store',
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`GitHub API ${res.status}: ${errText}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function findOrCreateSyncGist(token) {
  const user = await githubApiFetch('https://api.github.com/user', token);
  const gists = await githubApiFetch('https://api.github.com/gists?per_page=100', token);
  const existing = gists.find(g => g.files && g.files[GIST_FILENAME]);
  if (existing) {
    return { gistId: existing.id, username: user.login, isNew: false };
  }

  const initialPayload = {
    subscriptions: isLocalUserModified() ? subscriptions : [],
    deletedIds: isLocalUserModified() ? deletedIds : {},
    updatedAt: new Date().toISOString()
  };

  const created = await githubApiFetch('https://api.github.com/gists', token, {
    method: 'POST',
    body: JSON.stringify({
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(initialPayload, null, 2)
        }
      }
    })
  });

  return { gistId: created.id, username: user.login, isNew: true };
}

function normalizeRemotePayload(raw) {
  if (!raw || typeof raw !== 'object') {
    return { subscriptions: [], deletedIds: {} };
  }
  if (Array.isArray(raw)) {
    return { subscriptions: raw, deletedIds: {} };
  }
  return {
    subscriptions: Array.isArray(raw.subscriptions) ? raw.subscriptions : [],
    deletedIds: (raw.deletedIds && typeof raw.deletedIds === 'object') ? raw.deletedIds : {}
  };
}

async function pullRemoteCloudData(cfg) {
  if (cfg.provider === 'github') {
    let gist;
    try {
      gist = await githubApiFetch(`https://api.github.com/gists/${cfg.gistId}`, cfg.token);
    } catch (e) {
      if (e.status === 404) {
        const recreated = await findOrCreateSyncGist(cfg.token);
        cfg.gistId = recreated.gistId;
        saveCloudConfig(cfg);
        gist = await githubApiFetch(`https://api.github.com/gists/${cfg.gistId}`, cfg.token);
      } else {
        throw e;
      }
    }
    const fileObj = gist.files && gist.files[GIST_FILENAME];
    if (!fileObj || !fileObj.content) return { subscriptions: [], deletedIds: {} };
    try {
      return normalizeRemotePayload(JSON.parse(fileObj.content));
    } catch {
      return { subscriptions: [], deletedIds: {} };
    }
  }

  if (cfg.provider === 'firebase') {
    const base = cfg.firebaseUrl.replace(/\/+$/, '');
    const authParam = cfg.firebaseSecret ? `?auth=${encodeURIComponent(cfg.firebaseSecret)}` : '';
    const res = await fetch(`${base}/submanager_data.json${authParam}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Firebase GET ${res.status}`);
    const data = await res.json();
    return normalizeRemotePayload(data);
  }

  return { subscriptions: [], deletedIds: {} };
}

async function pushRemoteCloudData(cfg, payload) {
  if (cfg.provider === 'github') {
    await githubApiFetch(`https://api.github.com/gists/${cfg.gistId}`, cfg.token, {
      method: 'PATCH',
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(payload, null, 2)
          }
        }
      })
    });
    return;
  }

  if (cfg.provider === 'firebase') {
    const base = cfg.firebaseUrl.replace(/\/+$/, '');
    const authParam = cfg.firebaseSecret ? `?auth=${encodeURIComponent(cfg.firebaseSecret)}` : '';
    const res = await fetch(`${base}/submanager_data.json${authParam}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`Firebase PUT ${res.status}`);
  }
}

function mergeCloudAndLocal(localSubs, localDeleted, remoteSubs, remoteDeleted, localModified) {
  const effectiveLocalSubs = localModified ? localSubs : [];
  const effectiveLocalDeleted = localModified ? localDeleted : {};

  const mergedDeleted = { ...effectiveLocalDeleted };
  Object.keys(remoteDeleted || {}).forEach(id => {
    const t = remoteDeleted[id];
    if (typeof t === 'number' && (!mergedDeleted[id] || t > mergedDeleted[id])) {
      mergedDeleted[id] = t;
    }
  });

  const byId = new Map();
  const consider = (item) => {
    if (!item || !item.id || !item.customerName) return;
    const itemTime = new Date(item.updatedAt || item.createdAt || 0).getTime() || 0;
    const delTime = mergedDeleted[item.id] || 0;
    if (delTime > 0 && delTime >= itemTime) {
      return;
    }
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    } else {
      const prev = byId.get(item.id);
      const prevTime = new Date(prev.updatedAt || prev.createdAt || 0).getTime() || 0;
      if (itemTime > prevTime) {
        byId.set(item.id, item);
      }
    }
  };

  effectiveLocalSubs.forEach(consider);
  (remoteSubs || []).forEach(consider);

  return {
    subscriptions: Array.from(byId.values()),
    deletedIds: mergedDeleted
  };
}

async function syncWithCloud(showFeedback = false) {
  const cfg = getCloudConfig();
  if (!cfg || isCloudSyncing) return;

  isCloudSyncing = true;
  updateCloudSyncUI('syncing');

  try {
    const remote = await pullRemoteCloudData(cfg);
    const localMod = isLocalUserModified();
    const merged = mergeCloudAndLocal(subscriptions, deletedIds, remote.subscriptions, remote.deletedIds, localMod);

    const localChanged = !areSubscriptionsEqual(subscriptions, merged.subscriptions) ||
      JSON.stringify(deletedIds) !== JSON.stringify(merged.deletedIds) ||
      (!localMod && merged.subscriptions.length > 0);

    if (localChanged) {
      subscriptions = merged.subscriptions;
      deletedIds = merged.deletedIds;
      saveSubscriptions(true, { skipCloudPush: true });
      populatePlanFilterDropdown();
      renderApp();
    }

    const hasPending = localStorage.getItem(CLOUD_PENDING_KEY) === 'true';
    const remoteDiffers = !areSubscriptionsEqual(remote.subscriptions, merged.subscriptions) ||
      JSON.stringify(remote.deletedIds || {}) !== JSON.stringify(merged.deletedIds);

    if (hasPending || remoteDiffers) {
      await pushRemoteCloudData(cfg, {
        subscriptions: merged.subscriptions,
        deletedIds: merged.deletedIds,
        updatedAt: new Date().toISOString()
      });
    }

    localStorage.removeItem(CLOUD_PENDING_KEY);
    cfg.lastSyncedAt = new Date().toISOString();
    saveCloudConfig(cfg);
    updateCloudSyncUI('idle');

    // تنظيف هاش الرابط بعد المزامنة السحابية ليبقى الرابط نظيفاً
    if (window.location.hash.includes('data=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (showFeedback) {
      showToast(t('toastSyncSuccess', { count: subscriptions.length }), 'success');
    }
  } catch (e) {
    console.error('Cloud sync error:', e);
    updateCloudSyncUI('error');
    if (showFeedback) {
      if (e.status === 401 || e.status === 403) {
        showToast(t('toastTokenInvalid'), 'error');
      } else {
        showToast(t('toastCloudOffline'), 'error');
      }
    }
  } finally {
    isCloudSyncing = false;
  }
}

async function saveAndConnectCloudSync() {
  const btn = document.getElementById('btnSaveCloudSync');
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i><span>${escapeHtml(t('connectingLabel'))}</span>`;

  try {
    if (activeCloudProviderTab === 'github') {
      const token = document.getElementById('cloudGithubToken').value.trim();
      if (!token) {
        showToast(t('toastEnterToken'), 'error');
        return;
      }
      const { gistId, username, isNew } = await findOrCreateSyncGist(token);
      saveCloudConfig({
        provider: 'github',
        token,
        gistId,
        username,
        lastSyncedAt: null
      });
      await syncWithCloud(false);
      showToast(
        isNew
          ? t('toastGhCreated', { user: username })
          : t('toastGhLinked', { user: username }),
        'success'
      );
      closeCloudSyncModal();
    } else {
      const firebaseUrl = document.getElementById('cloudFirebaseUrl').value.trim().replace(/\/+$/, '');
      const firebaseSecret = document.getElementById('cloudFirebaseSecret').value.trim();
      if (!firebaseUrl || !firebaseUrl.startsWith('https://')) {
        showToast(t('toastInvalidFb'), 'error');
        return;
      }
      saveCloudConfig({
        provider: 'firebase',
        firebaseUrl,
        firebaseSecret,
        lastSyncedAt: null
      });
      await syncWithCloud(false);
      showToast(t('toastFbLinked'), 'success');
      closeCloudSyncModal();
    }
  } catch (e) {
    console.error('Connect cloud error:', e);
    if (e.status === 401 || e.status === 403) {
      showToast(t('toastTokenInvalid'), 'error');
    } else {
      showToast(t('toastConnectFail'), 'error');
    }
  } finally {
    btn.disabled = false;
    btn.innerHTML = origHtml;
  }
}

function disconnectCloudSync() {
  if (!confirm(t('confirmDisconnect'))) return;
  localStorage.removeItem(CLOUD_CONFIG_KEY);
  localStorage.removeItem(CLOUD_PENDING_KEY);
  updateCloudSyncUI();
  syncUrlHash();
  closeCloudSyncModal();
  showToast(t('toastDisconnected'), 'info');
}

// تهيئة جميع مستمعي الأحداث
function initEventListeners() {
  // زر تبديل اللغة (عربي / إنجليزي)
  const btnToggleLang = document.getElementById('btnToggleLang');
  if (btnToggleLang) {
    btnToggleLang.addEventListener('click', toggleLanguage);
  }

  // زر المزامنة السحابية التلقائية
  const btnCloudSync = document.getElementById('btnCloudSync');
  if (btnCloudSync) {
    btnCloudSync.addEventListener('click', openCloudSyncModal);
  }

  // مزامنة عند عودة المستخدم للتبويب أو عودة الإنترنت
  window.addEventListener('focus', () => {
    if (getCloudConfig()) syncWithCloud(false);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && getCloudConfig()) syncWithCloud(false);
  });
  window.addEventListener('online', () => {
    if (getCloudConfig()) syncWithCloud(false);
  });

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
    if (e.target.id === 'cloudSyncModal') closeCloudSyncModal();
  });

  // إغلاق بالـ Escape
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSubscriptionModal();
      closeRenewModal();
      resolveSyncConflict('cancel');
      closeCloudSyncModal();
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
      timeAgo = t('endedToday', { h: passedHours });
    } else if (passedDays === 1) {
      timeAgo = t('endedYesterday');
    } else {
      timeAgo = t('endedDaysAgo', { d: passedDays });
    }

    return {
      status: 'expired',
      label: t('statusExpired'),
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
    timeText = t('remDaysHours', { d: remainingDays, h: remainingHours });
  } else if (remainingHours > 0) {
    timeText = t('remHoursMins', { h: remainingHours, m: remainingMinutes });
  } else {
    timeText = t('remMinsOnly', { m: remainingMinutes });
  }

  // إذا كان متبقي 3 أيام أو أقل (72 ساعة)
  if (diffMs <= 3 * 24 * 60 * 60 * 1000) {
    return {
      status: 'expiring_soon',
      label: t('statusExpiring'),
      timeText: timeText,
      badgeClass: 'badge-expiring',
      icon: 'fa-solid fa-hourglass-half',
      color: 'text-amber-600'
    };
  }

  // نشط وساري
  return {
    status: 'active',
    label: t('statusActive'),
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
  
  planSelect.innerHTML = `<option value="all">${escapeHtml(t('allTypes'))}</option>`;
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
      ${escapeHtml(t('allPlansCount', { count: subscriptions.length }))}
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
      return a.customerName.localeCompare(b.customerName, currentLang === 'en' ? 'en' : 'ar');
    }
    return 0;
  });

  filteredBadge.textContent = t('filteredCount', { filtered: filtered.length, total: subscriptions.length });

  if (filtered.length === 0) {
    tbody.innerHTML = '';
    emptyState.classList.remove('hidden');
    emptyState.classList.add('flex');
    return;
  }

  emptyState.classList.add('hidden');
  emptyState.classList.remove('flex');

  const locale = getDateLocale();

  // بناء أسطر الجدول
  tbody.innerHTML = filtered.map((sub, index) => {
    const statusInfo = getSubscriptionStatusInfo(sub.expireDate);
    
    // تنسيق التواريخ حسب اللغة المختارة
    const pDate = new Date(sub.purchaseDate);
    const formattedPurchase = pDate.toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }) + ' ' + pDate.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

    const eDate = new Date(sub.expireDate);
    const formattedExpire = eDate.toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }) + ' ' + eDate.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

    // وصف المدة
    const durationLabel = getDurationLabel(sub.durationValue, sub.durationUnit);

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
          ${sub.price ? `<span class="block text-[11px] text-slate-500 mt-1 font-semibold">${sub.price} ${escapeHtml(t('currency'))}</span>` : ''}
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
            <button onclick="openRenewModal('${sub.id}')" title="${escapeHtml(t('actRenew'))}" class="action-btn w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white transition flex items-center justify-center">
              <i class="fa-solid fa-arrows-rotate text-xs"></i>
            </button>

            <!-- تعديل -->
            <button onclick="openSubscriptionModal('${sub.id}')" title="${escapeHtml(t('actEdit'))}" class="action-btn w-8 h-8 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white transition flex items-center justify-center">
              <i class="fa-regular fa-pen-to-square text-xs"></i>
            </button>

            <!-- حذف -->
            <button onclick="deleteSubscription('${sub.id}')" title="${escapeHtml(t('actDelete'))}" class="action-btn w-8 h-8 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition flex items-center justify-center">
              <i class="fa-regular fa-trash-can text-xs"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function getDurationLabel(val, unit) {
  val = parseInt(val, 10);
  if (currentLang === 'en') {
    if (unit === 'hours') return val === 1 ? '1 hour' : `${val} hours`;
    if (unit === 'days') return val === 1 ? '1 day' : `${val} days`;
    if (unit === 'months') return val === 1 ? '1 month' : `${val} months`;
    if (unit === 'years') return val === 1 ? '1 year' : `${val} years`;
    return `${val} ${unit}`;
  }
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

    title.textContent = t('editModalTitle');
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
    title.textContent = t('addModalTitle');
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
    showToast(t('toastRequiredFields'), 'error');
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
      showToast(t('toastUpdatedSub', { name: customerName }), 'success');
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
    showToast(t('toastAddedSub', { name: customerName }), 'success');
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

  if (confirm(t('confirmDeleteSub', { name: sub.customerName, plan: sub.subType }))) {
    deletedIds[id] = Date.now();
    subscriptions = subscriptions.filter(s => s.id !== id);
    saveSubscriptions(true);
    populatePlanFilterDropdown();
    renderApp();
    showToast(t('toastDeletedSub'), 'info');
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
  const locale = getDateLocale();
  document.getElementById('renewCurrentExpire').textContent = currExp.toLocaleDateString(locale) + ' ' + currExp.toLocaleTimeString(locale, {hour:'2-digit', minute:'2-digit'});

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
  const locale = getDateLocale();

  document.getElementById('renewNewExpirePreview').textContent = 
    newExpiry.toLocaleDateString(locale) + ' ' + newExpiry.toLocaleTimeString(locale, {hour:'2-digit', minute:'2-digit'});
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
  showToast(t('toastRenewedSub', { name: currentRenewSub.customerName }), 'success');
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
  showToast(t('toastExportBackup'), 'success');
}

function handleImportBackup(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(evt) {
    try {
      const imported = JSON.parse(evt.target.result);
      if (Array.isArray(imported)) {
        if (confirm(t('confirmImportBackup', { count: imported.length }))) {
          applyReplacedSubscriptions(imported);
          saveSubscriptions(true);
          populatePlanFilterDropdown();
          renderApp();
          showToast(t('toastImportSuccess'), 'success');
        }
      } else {
        showToast(t('toastImportInvalid'), 'error');
      }
    } catch (err) {
      showToast(t('toastImportErr'), 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

function exportToCSV() {
  if (subscriptions.length === 0) {
    showToast(t('toastNoCsvData'), 'error');
    return;
  }

  const headers = t('csvHeaders');
  
  const rows = subscriptions.map(sub => {
    const statusInfo = getSubscriptionStatusInfo(sub.expireDate);
    const durationLabel = getDurationLabel(sub.durationValue, sub.durationUnit);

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
  link.setAttribute('download', `${t('csvFilenamePrefix')}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  showToast(t('toastCsvSuccess'), 'success');
}

// ========================================================
// أدوات المساعدة (Helpers & Toasts & Clock)
// ========================================================
function updateLiveClock() {
  const clockEl = document.getElementById('liveClock');
  if (clockEl) {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString(getDateLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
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
