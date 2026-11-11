// تسجيل الـ PWA للعمل بدون إنترنت
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('PWA SW registered!'))
      .catch(err => console.error('PWA SW failed', err));
}

document.addEventListener('DOMContentLoaded', () => {
    const fontInput = document.getElementById('fontInput');
    const fontContainer = document.getElementById('fontContainer');
    const previewText = document.getElementById('previewText');
    const searchFont = document.getElementById('searchFont'); 
    const fontSizeSlider = document.getElementById('fontSizeSlider');
    const letterSpacingSlider = document.getElementById('letterSpacingSlider');
    const lineHeightSlider = document.getElementById('lineHeightSlider');
    const textColorPicker = document.getElementById('textColorPicker');
    const bgColorPicker = document.getElementById('bgColorPicker');
    const alignBtns = document.querySelectorAll('.align-btn');
    const clearBtn = document.getElementById('clearBtn');
    const themeToggle = document.getElementById('themeToggle');
    const langToggle = document.getElementById('langToggle');
    const fileCount = document.getElementById('fileCount');
    const btnFolder = document.getElementById('btnFolder');
    const loadingObserver = document.getElementById('loadingObserver');
    const installAppBtn = document.getElementById('installAppBtn');
    
    // متغيرات القائمة الجانبية
    const openFavBtn = document.getElementById('openFavBtn');
    const closeFavBtn = document.getElementById('closeFavBtn');
    const favSidebar = document.getElementById('favSidebar');
    const favList = document.getElementById('favList');
    const exportFavBtn = document.getElementById('exportFavBtn');

    let deferredPrompt;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault(); deferredPrompt = e;
        installAppBtn.style.display = 'inline-block';
    });
    installAppBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            if (outcome === 'accepted') installAppBtn.style.display = 'none';
            deferredPrompt = null;
        }
    });

    const dict = {
        en: {
            folderBtn: "Select Font Folder", noFiles: "0 files selected", filesSelected: "files selected",
            previewLabel: "Preview Text:", searchLabel: "Search Fonts:", clear: "Clear All",
            size: "Size:", spacing: "Space:", height: "Line:", textCol: "Text", bgCol: "Bg",
            placeholder: "Type something...", searchPlaceholder: "Search by name...", loading: "Loading more...",
            favBtn: "⭐ Favorites", exportFav: "📥 Export Favs", installApp: "Install App 📱", favTitle: "Favorites ⭐", installFont: "⬇ Install", installAllFavs: "💻 Install all favorites", woffNote: "WOFF/WOFF2 can't be installed on the system"
        },
        ar: {
            folderBtn: "اختر المجلد", noFiles: "لم يتم الاختيار", filesSelected: "ملف",
            previewLabel: "نص المعاينة:", searchLabel: "البحث:", clear: "مسح الكل",
            size: "الحجم:", spacing: "التباعد:", height: "السطر:", textCol: "النص", bgCol: "الخلفية",
            placeholder: "اكتب شيئاً...", searchPlaceholder: "ابحث بالاسم...", loading: "جاري التحميل...",
            favBtn: "⭐ المفضلة", exportFav: "📥 التصدير", installApp: "تثبيت التطبيق 📱", favTitle: "المفضلة ⭐", installFont: "⬇ تثبيت", installAllFavs: "💻 تثبيت كل المفضلة", woffNote: "خطوط WOFF/WOFF2 لا يمكن تثبيتها على النظام"
        }
    };

    let currentLang = 'en';
    let currentAlign = 'left';
    let allFontFiles = [];     
    let filteredFiles = [];    
    let currentRenderIndex = 0; 
    const batchSize = 30;       
    let createdObjectUrls = []; 
    
    const fontSafeNameMap = new Map(); 
    const fontFileNameMap = new Map(); // لحفظ اسم الملف الأصلي بالامتداد
    const fontFileByFamily = new Map(); // safeFontFamily -> File (للتثبيت)

    // تحميل المفضلة من ذاكرة المتصفح (Persistence)
    let savedFavs = localStorage.getItem('fontview_favorites');
    let favoriteFonts = savedFavs ? new Set(JSON.parse(savedFavs)) : new Set();
    
    // إظهار المفضلة المحفوظة عند فتح التطبيق
    updateSidebarList();

    function saveFavorites() {
        localStorage.setItem('fontview_favorites', JSON.stringify(Array.from(favoriteFonts)));
    }

    // فتح وغلق القائمة الجانبية
    openFavBtn.addEventListener('click', () => favSidebar.classList.add('open'));
    closeFavBtn.addEventListener('click', () => favSidebar.classList.remove('open'));

    function applyFilters() {
        const searchTerm = searchFont.value.toLowerCase();
        filteredFiles = allFontFiles.filter(file => file.name.toLowerCase().includes(searchTerm));
        cleanupMemory();
        renderNextBatch();
    }

    langToggle.addEventListener('click', () => {
        currentLang = currentLang === 'en' ? 'ar' : 'en';
        document.documentElement.lang = currentLang;
        document.documentElement.dir = currentLang === 'en' ? 'ltr' : 'rtl';
        
        btnFolder.textContent = dict[currentLang].folderBtn;
        document.getElementById('lblText').textContent = dict[currentLang].previewLabel;
        document.getElementById('lblSearch').textContent = dict[currentLang].searchLabel;
        document.getElementById('lblSize').textContent = dict[currentLang].size;
        document.getElementById('lblSpacing').textContent = dict[currentLang].spacing;
        document.getElementById('lblLineHeight').textContent = dict[currentLang].height;
        document.getElementById('lblTextColor').textContent = dict[currentLang].textCol;
        document.getElementById('lblBgColor').textContent = dict[currentLang].bgCol;
        clearBtn.textContent = dict[currentLang].clear;
        exportFavBtn.textContent = dict[currentLang].exportFav;
        openFavBtn.textContent = dict[currentLang].favBtn;
        document.getElementById('lblSidebarTitle').textContent = dict[currentLang].favTitle;
        installAppBtn.textContent = dict[currentLang].installApp;
        document.getElementById('installAllFavsBtn').textContent = dict[currentLang].installAllFavs;
        document.querySelectorAll('.install-btn').forEach(b => b.textContent = dict[currentLang].installFont);
        previewText.placeholder = dict[currentLang].placeholder;
        searchFont.placeholder = dict[currentLang].searchPlaceholder;
        langToggle.textContent = currentLang === 'en' ? 'عربي' : 'English';
        
        updateFileCountDisplay();
        currentAlign = currentLang === 'en' ? 'left' : 'right';
        alignBtns.forEach(b => b.classList.remove('active'));
        document.querySelector(`[data-align="${currentAlign}"]`).classList.add('active');
        updatePreviews();
    });

    function updateFileCountDisplay() {
        fileCount.textContent = allFontFiles.length === 0 ? dict[currentLang].noFiles : `${allFontFiles.length} ${dict[currentLang].filesSelected}`;
    }

    themeToggle.addEventListener('click', () => {
        const isDark = document.body.getAttribute('data-theme') === 'dark';
        document.body.setAttribute('data-theme', isDark ? 'light' : 'dark');
        themeToggle.textContent = isDark ? '🌙' : '☀️';
        bgColorPicker.value = isDark ? '#ffffff' : '#1e1e1e';
        textColorPicker.value = isDark ? '#121212' : '#ffffff';
        updatePreviews();
    });

    function cleanupMemory() {
        createdObjectUrls.forEach(url => URL.revokeObjectURL(url));
        createdObjectUrls = [];
        fontContainer.innerHTML = '';
        currentRenderIndex = 0;
        loadingObserver.textContent = '';
    }

    fontInput.addEventListener('change', (e) => {
        allFontFiles = Array.from(e.target.files).filter(file => file.name.match(/\.(ttf|otf|woff|woff2)$/i));
        fontSafeNameMap.clear();
        fontFileNameMap.clear();
        fontFileByFamily.clear();
        updateFileCountDisplay();
        applyFilters();
    });

    searchFont.addEventListener('input', applyFilters);

    function renderNextBatch() {
        if (currentRenderIndex >= filteredFiles.length) { loadingObserver.textContent = ''; return; }
        loadingObserver.textContent = dict[currentLang].loading;
        const endIndex = Math.min(currentRenderIndex + batchSize, filteredFiles.length);
        const filesToRender = filteredFiles.slice(currentRenderIndex, endIndex);

        filesToRender.forEach((file, idx) => {
            const displayName = file.name.split('.').slice(0, -1).join('.');
            const format = file.name.split('.').pop().toUpperCase();
            const safeFontFamily = `CustomFont_${currentRenderIndex + idx}_${Math.random().toString(36).substr(2, 5)}`;
            
            fontSafeNameMap.set(displayName, safeFontFamily); 
            fontFileNameMap.set(displayName, file.name); // حفظ الاسم الأصلي بالامتداد
            fontFileByFamily.set(safeFontFamily, file);
            
            const fontUrl = URL.createObjectURL(file);
            createdObjectUrls.push(fontUrl); 
            
            const fontFace = new FontFace(safeFontFamily, `url(${fontUrl})`);
            fontFace.load().then((loadedFace) => {
                document.fonts.add(loadedFace);
                createFontCard(safeFontFamily, displayName, format, file.name); // تمرير اسم الملف الأصلي
            }).catch(() => {});
        });

        currentRenderIndex = endIndex;
        if (currentRenderIndex >= filteredFiles.length) loadingObserver.textContent = '';
        
        // تحديث الخطوط في القائمة الجانبية بعد تحميل الدفعة
        updateSidebarList();
    }

    const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && filteredFiles.length > 0 && currentRenderIndex < filteredFiles.length) renderNextBatch();
    }, { rootMargin: '100px' }); 
    observer.observe(loadingObserver);

    function createFontCard(safeFontFamily, displayName, format, originalFileName) {
        const card = document.createElement('div');
        card.className = 'font-card';
        const isFav = favoriteFonts.has(displayName) ? 'active' : '';
        const copyIcon = `<svg viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>`;

        // تم تغيير دالة النسخ لتنسخ originalFileName بدلاً من displayName
        card.innerHTML = `
            <div class="card-header">
                <div class="font-info">
                    <span class="font-name">${displayName}</span>
                    <span class="badge">${format}</span>
                </div>
                <div class="card-actions">
                    <button class="fav-btn ${isFav}" onclick="toggleFavorite('${displayName}', this)" title="Favorite">⭐</button>
                    <button class="copy-btn" onclick="copyFontName('${originalFileName}', this)">${copyIcon} Copy</button>
                    ${/\.(ttf|otf)$/i.test(originalFileName)
                        ? `<button type="button" class="install-btn" data-family="${safeFontFamily}">${dict[currentLang].installFont}</button>`
                        : `<span class="badge" title="${dict[currentLang].woffNote}">WOFF ✖</span>`}
                </div>
            </div>
            <div class="preview-container" style="background-color: ${bgColorPicker.value};">
                <div class="font-preview" style="font-family: '${safeFontFamily}', sans-serif; font-size: ${fontSizeSlider.value}px; text-align: ${currentAlign}; color: ${textColorPicker.value}; letter-spacing: ${letterSpacingSlider.value}px; line-height: ${lineHeightSlider.value};">
                    ${previewText.value || previewText.placeholder}
                </div>
            </div>
        `;
        fontContainer.appendChild(card);
    }

    function updatePreviews() {
        const text = previewText.value || previewText.placeholder;
        const size = fontSizeSlider.value;
        const spacing = letterSpacingSlider.value;
        const lineHeight = lineHeightSlider.value;
        const txtColor = textColorPicker.value;
        const bgColor = bgColorPicker.value;

        document.querySelectorAll('.font-preview').forEach(preview => {
            preview.textContent = text; preview.style.fontSize = `${size}px`;
            preview.style.textAlign = currentAlign; preview.style.letterSpacing = `${spacing}px`;
            preview.style.lineHeight = lineHeight; preview.style.color = txtColor;
        });
        document.querySelectorAll('.preview-container').forEach(c => c.style.backgroundColor = bgColor);
    }

    previewText.addEventListener('input', updatePreviews);
    fontSizeSlider.addEventListener('input', (e) => { document.getElementById('fontSizeDisplay').textContent = `${e.target.value}px`; updatePreviews(); });
    letterSpacingSlider.addEventListener('input', updatePreviews);
    lineHeightSlider.addEventListener('input', updatePreviews);
    textColorPicker.addEventListener('input', updatePreviews);
    bgColorPicker.addEventListener('input', updatePreviews);

    alignBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            alignBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            currentAlign = e.target.dataset.align;
            updatePreviews();
        });
    });

    window.toggleFavorite = function(name, btn) {
        if (favoriteFonts.has(name)) {
            favoriteFonts.delete(name);
            if(btn) btn.classList.remove('active');
        } else {
            favoriteFonts.add(name);
            if(btn) btn.classList.add('active');
        }
        saveFavorites(); // حفظ التعديلات
        updateSidebarList();
    };

    function updateSidebarList() {
        favList.innerHTML = '';
        if (favoriteFonts.size === 0) {
            favList.innerHTML = `<p style="color: var(--text-secondary); text-align: center; margin-top: 20px;">No favorites yet.</p>`;
            return;
        }
        favoriteFonts.forEach(name => {
            const safeName = fontSafeNameMap.get(name) || 'sans-serif'; 
            const exactFileName = fontFileNameMap.get(name) || name; // الاسم بالامتداد
            
            const item = document.createElement('div');
            item.className = 'fav-item';
            // إضافة زر النسخ في القائمة الجانبية
            item.innerHTML = `
                <div style="font-family: '${safeName}', sans-serif; font-size: 1.1rem; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${name}">${name}</div>
                <div style="display: flex; gap: 10px; align-items: center;">
                    <button class="copy-btn" onclick="copyFontName('${exactFileName}', this)" style="border:none; background:none; cursor:pointer; color:var(--text-secondary);" title="Copy Exact Name">
                        <svg viewBox="0 0 24 24" width="18" height="18" style="fill:currentColor"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>
                    </button>
                    <button class="close-sidebar" onclick="removeFavFromSidebar('${name}')" style="font-size: 1.2rem; color: #ff3b30; border:none; background:none; cursor:pointer;">✖</button>
                </div>
            `;
            favList.appendChild(item);
        });
    }

    window.removeFavFromSidebar = function(name) {
        favoriteFonts.delete(name);
        saveFavorites(); // حفظ التعديلات
        updateSidebarList();
        
        // تحديث النجمة في الواجهة الرئيسية إن كانت معروضة
        const cards = document.querySelectorAll('.font-card');
        cards.forEach(card => {
            const fontName = card.querySelector('.font-name').textContent;
            if (fontName === name) {
                card.querySelector('.fav-btn').classList.remove('active');
            }
        });
    };

    exportFavBtn.addEventListener('click', () => {
        if (favoriteFonts.size === 0) return;
        const textData = Array.from(favoriteFonts).join('\n');
        const blob = new Blob([textData], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'Fontview_Favorites.txt';
        a.click(); URL.revokeObjectURL(url);
    });

    clearBtn.addEventListener('click', () => {
        cleanupMemory();
        fontInput.value = ''; searchFont.value = '';
        allFontFiles = []; filteredFiles = []; 
        favoriteFonts.clear();
        saveFavorites(); // حذف المفضلة من الذاكرة أيضاً
        updateFileCountDisplay(); updateSidebarList();
    });

    // ================= تثبيت الخطوط على الجهاز =================
    // المتصفح لا يستطيع كتابة خطوط داخل النظام مباشرة، لذلك:
    // 1) زر "تثبيت" على كل كارت: ينزّل الملف ويعرض خطوات التثبيت الخاصة بنظامك.
    // 2) زر "تثبيت كل المفضلة": ينزّل ZIP فيه الخطوط + سكربت تثبيت تلقائي (Windows / macOS / Linux).
    const tr = (en, ar) => currentLang === 'en' ? en : ar;
    const installAllFavsBtn = document.getElementById('installAllFavsBtn');

    function triggerDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    function detectPlatform() {
        const ua = navigator.userAgent;
        if (/android/i.test(ua)) return 'android';
        if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
        if (/windows/i.test(ua)) return 'windows';
        if (/mac/i.test(ua)) return 'mac';
        return 'linux';
    }

    function showModal(title, lines) {
        const old = document.querySelector('.modal-overlay');
        if (old) old.remove();
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        const box = document.createElement('div');
        box.className = 'modal-box';
        box.setAttribute('role', 'dialog');
        const h = document.createElement('h3'); h.textContent = title;
        const ol = document.createElement('ol');
        lines.forEach(l => { const li = document.createElement('li'); li.textContent = l; ol.appendChild(li); });
        const ok = document.createElement('button');
        ok.type = 'button'; ok.className = 'btn-primary'; ok.textContent = tr('Got it', 'تمام');
        const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
        const onKey = (e) => { if (e.key === 'Escape') close(); };
        ok.addEventListener('click', close);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
        document.addEventListener('keydown', onKey);
        box.append(h, ol, ok);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        ok.focus();
    }

    function showSingleFontHelp(fileName) {
        const steps = {
            windows: [tr('Open the downloaded file from your Downloads folder.', 'افتح الملف الذي تم تنزيله من مجلد التنزيلات.'),
                      tr('Click "Install" at the top of the preview window (or right-click the file → Install).', 'اضغط زر "Install" أعلى نافذة المعاينة (أو كليك يمين على الملف ← Install).')],
            mac: [tr('Double-click the downloaded file.', 'اضغط مرتين على الملف الذي تم تنزيله.'),
                  tr('Click "Install Font" in the Font Book window.', 'اضغط "Install Font" في نافذة Font Book.')],
            linux: [tr('Copy the file to ~/.local/share/fonts', 'انسخ الملف إلى ~/.local/share/fonts'),
                    tr('Run: fc-cache -f (or open the file with your font manager).', 'نفّذ الأمر: fc-cache -f (أو افتح الملف ببرنامج إدارة الخطوط).')],
            ios: [tr('Open the file from Files, tap Share and open it with a font-installer app (e.g. AnyFont).', 'افتح الملف من تطبيق Files ثم Share وافتحه بتطبيق تثبيت خطوط (مثل AnyFont).'),
                  tr('Follow the app instructions to install the profile in Settings.', 'اتبع تعليمات التطبيق لتثبيت الخط من الإعدادات.')],
            android: [tr('Android has no built-in font installer. Use a font-installer app or a launcher that supports custom fonts.', 'أندرويد لا يحتوي على مثبّت خطوط مدمج. استخدم تطبيق تثبيت خطوط أو لانشر يدعم الخطوط المخصصة.')]
        };
        showModal(tr('Font downloaded: ', 'تم تنزيل الخط: ') + fileName, steps[detectPlatform()]);
    }

    fontContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('.install-btn');
        if (!btn) return;
        const file = fontFileByFamily.get(btn.dataset.family);
        if (!file) return;
        triggerDownload(file, file.name);
        showSingleFontHelp(file.name);
    });

    // ---------- ZIP بسيط (بدون ضغط) ----------
    const crcTable = (() => {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
        return t;
    })();
    function crc32(buf) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }
    function buildZip(entries) { // entries: [{name, data: Uint8Array, mode?: 0o755}]
        const enc = new TextEncoder();
        const chunks = [], central = [];
        let offset = 0;
        const d = new Date();
        const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
        const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
        entries.forEach(e => {
            const name = enc.encode(e.name), crc = crc32(e.data), size = e.data.length;
            const lh = new DataView(new ArrayBuffer(30));
            lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
            lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
            lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, name.length, true);
            chunks.push(new Uint8Array(lh.buffer), name, e.data);
            const ch = new DataView(new ArrayBuffer(46));
            ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, e.mode ? 0x0314 : 20, true); ch.setUint16(6, 20, true);
            ch.setUint16(8, 0x0800, true); ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true);
            ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
            ch.setUint16(28, name.length, true);
            if (e.mode) ch.setUint32(38, ((0o100000 | e.mode) << 16) >>> 0, true);
            ch.setUint32(42, offset, true);
            central.push(new Uint8Array(ch.buffer), name);
            offset += 30 + name.length + size;
        });
        const cdSize = central.reduce((n, c) => n + c.length, 0);
        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
        end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
        return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
    }

    // ---------- سكربتات التثبيت ----------
    const PS1 = [
        '$src  = Join-Path $PSScriptRoot "fonts"',
        '$dest = Join-Path $env:LOCALAPPDATA "Microsoft\\Windows\\Fonts"',
        '$reg  = "HKCU:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts"',
        'New-Item -ItemType Directory -Force -Path $dest | Out-Null',
        'Add-Type -Name Gdi -Namespace Fontview -MemberDefinition \'[DllImport("gdi32.dll")] public static extern int AddFontResource(string f);\'',
        '$count = 0',
        'Get-ChildItem -Path $src -File | Where-Object { $_.Extension -match "^\\.(ttf|otf)$" } | ForEach-Object {',
        '    $type = if ($_.Extension -ieq ".otf") { "OpenType" } else { "TrueType" }',
        '    $target = Join-Path $dest $_.Name',
        '    Copy-Item $_.FullName $target -Force',
        '    New-ItemProperty -Path $reg -Name ($_.BaseName + " ($type)") -Value $target -PropertyType String -Force | Out-Null',
        '    [Fontview.Gdi]::AddFontResource($target) | Out-Null',
        '    $count++',
        '}',
        'Write-Host "Installed $count font(s) for the current user."'
    ].join('\r\n');
    const BAT = ['@echo off', 'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-Fonts.ps1"', 'pause'].join('\r\n');
    const SH = [
        '#!/bin/bash',
        'cd "$(dirname "$0")"',
        'if [ "$(uname)" = "Darwin" ]; then D="$HOME/Library/Fonts"; else D="$HOME/.local/share/fonts"; fi',
        'mkdir -p "$D"',
        'find fonts -maxdepth 1 -type f \\( -iname "*.ttf" -o -iname "*.otf" \\) -exec cp {} "$D"/ \\;',
        'command -v fc-cache >/dev/null 2>&1 && fc-cache -f',
        'echo "Done. Fonts installed to $D"'
    ].join('\n') + '\n';

    installAllFavsBtn.addEventListener('click', async () => {
        const byName = new Map(allFontFiles.map(f => [f.name.replace(/\.[^.]+$/, ''), f]));
        const files = [];
        let skipped = 0;
        favoriteFonts.forEach(name => {
            const f = byName.get(name);
            if (f && /\.(ttf|otf)$/i.test(f.name)) files.push(f); else skipped++;
        });
        if (files.length === 0) {
            showModal(tr('Nothing to install', 'لا يوجد ما يمكن تثبيته'), [tr('Select your fonts folder first, then mark TTF/OTF fonts as favorites.', 'اختر مجلد الخطوط أولاً ثم أضف خطوط TTF/OTF إلى المفضلة.')]);
            return;
        }
        const enc = new TextEncoder();
        const entries = [];
        for (const f of files) entries.push({ name: 'fonts/' + f.name, data: new Uint8Array(await f.arrayBuffer()) });
        entries.push({ name: 'Install-Fonts.ps1', data: enc.encode(PS1) });
        entries.push({ name: 'Install-Windows.bat', data: enc.encode(BAT) });
        entries.push({ name: 'install-mac-linux.sh', data: enc.encode(SH), mode: 0o755 });
        triggerDownload(buildZip(entries), 'Fontview_Install.zip');

        const lines = [
            tr('Extract the ZIP file.', 'فك ضغط ملف ZIP.'),
            tr('Windows: double-click Install-Windows.bat', 'ويندوز: اضغط مرتين على Install-Windows.bat'),
            tr('macOS / Linux: open Terminal in the folder and run: bash install-mac-linux.sh', 'ماك / لينكس: افتح Terminal داخل المجلد ونفّذ: bash install-mac-linux.sh'),
            tr('Restart open apps (Photoshop, Word...) to see the fonts.', 'أعد تشغيل البرامج المفتوحة (فوتوشوب، وورد...) لتظهر الخطوط.')
        ];
        if (skipped) lines.push(`${skipped} ${tr('favorite(s) skipped (not in the selected folder, or WOFF)', 'من المفضلة تم تخطيها (ليست في المجلد المختار أو WOFF)')}`);
        showModal(`${files.length} ${tr('font(s) packed', 'خط في الحزمة')}`, lines);
    });

    window.copyFontName = function(name, btn) {
        navigator.clipboard.writeText(name).then(() => {
            const originalHtml = btn.innerHTML;
            btn.innerHTML = `<span>Copied!</span>`;
            btn.style.color = 'var(--accent-color)';
            setTimeout(() => { btn.innerHTML = originalHtml; btn.style.color = ''; }, 2000);
        });
    };
});