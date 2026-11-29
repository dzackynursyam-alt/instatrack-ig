/**
 * Main Application Controller - InstaTrack (v2.0)
 */

const AppState = {
    data: null,
    activeTab: 'not_following_back',
    searchQuery: '',
    sortBy: 'newest', // newest, oldest, az, za
    hideWhitelisted: true,
    hideAlreadyUnfollowed: false,
    selectedSnapshotId: null,
    pageSize: 100,
    currentLimit: 100,
    growthChartInstance: null,
    isDemoMode: false
};

document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initEventListeners();
    renderSavedSnapshotsBadge();
});

// ================= MODE SIANG / MALAM (LIGHT / DARK THEME) =================
function initTheme() {
    const savedTheme = localStorage.getItem('instatrack_theme_v1') || 'dark';
    applyTheme(savedTheme);
}

function applyTheme(theme) {
    const isLight = theme === 'light';
    document.body.classList.toggle('light-mode', isLight);
    const icon = document.getElementById('themeIcon');
    const label = document.getElementById('themeLabel');
    if (icon) icon.textContent = isLight ? '🌙' : '☀️';
    if (label) label.textContent = isLight ? 'Mode Malam' : 'Mode Siang';
}

function toggleTheme() {
    const nextTheme = document.body.classList.contains('light-mode') ? 'dark' : 'light';
    localStorage.setItem('instatrack_theme_v1', nextTheme);
    applyTheme(nextTheme);
}
window.toggleTheme = toggleTheme;

function initEventListeners() {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    const folderInput = document.getElementById('folderInput');
    const mergeFileInput = document.getElementById('mergeFileInput');
    const btnDemo = document.getElementById('btnLoadDemo');
    const btnReset = document.getElementById('btnResetData');
    const searchInput = document.getElementById('searchInput');
    const sortSelect = document.getElementById('sortSelect');
    const toggleHideWhitelist = document.getElementById('toggleHideWhitelist');
    const toggleHideUnfollowed = document.getElementById('toggleHideUnfollowed');
    const btnExportCsv = document.getElementById('btnExportCsv');
    const btnCopyUsernames = document.getElementById('btnCopyUsernames');
    const btnSaveSnapshot = document.getElementById('btnSaveSnapshot');
    const btnLoadMore = document.getElementById('btnLoadMore');

    // Drag and Drop events (Mendukung Drag & Drop File .ZIP/.JSON/.HTML MAUPUN Folder Hasil Ekstrak!)
    if (dropzone) {
        ['dragenter', 'dragover'].forEach(evt => {
            dropzone.addEventListener(evt, e => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.add('dropzone-active');
            });
        });

        ['dragleave', 'drop'].forEach(evt => {
            dropzone.addEventListener(evt, e => {
                e.preventDefault();
                e.stopPropagation();
                dropzone.classList.remove('dropzone-active');
            });
        });

        dropzone.addEventListener('drop', async e => {
            const files = await extractFilesFromDataTransfer(e.dataTransfer);
            if (files && files.length > 0) {
                await handleFilesUpload(files, false);
            }
        });
    }

    if (fileInput) {
        fileInput.addEventListener('change', async e => {
            if (e.target.files && e.target.files.length > 0) {
                await handleFilesUpload(e.target.files, false);
                fileInput.value = '';
            }
        });
    }

    if (folderInput) {
        folderInput.addEventListener('change', async e => {
            if (e.target.files && e.target.files.length > 0) {
                await handleFilesUpload(e.target.files, false);
                folderInput.value = '';
            }
        });
    }

    // Input untuk menggabungkan / menambah file yang kurang (misal tambah following.json atau followers_2.json)
    if (mergeFileInput) {
        mergeFileInput.addEventListener('change', async e => {
            if (e.target.files && e.target.files.length > 0) {
                await handleFilesUpload(e.target.files, true);
                mergeFileInput.value = '';
            }
        });
    }

    if (btnDemo) {
        btnDemo.addEventListener('click', () => {
            loadDemoData();
        });
    }

    if (btnReset) {
        btnReset.addEventListener('click', () => {
            AppState.data = null;
            AppState.isDemoMode = false;
            document.getElementById('dashboardSection').classList.add('hidden');
            document.getElementById('heroUploadSection').classList.remove('hidden');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    // Tab Navigation
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.getAttribute('data-tab');
            switchTab(tab);
        });
    });

    // Search & Filters
    if (searchInput) {
        searchInput.addEventListener('input', e => {
            AppState.searchQuery = e.target.value.toLowerCase().trim().replace(/^@/, '');
            AppState.currentLimit = AppState.pageSize;
            renderActiveTabContent();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener('change', e => {
            AppState.sortBy = e.target.value;
            renderActiveTabContent();
        });
    }

    if (toggleHideWhitelist) {
        toggleHideWhitelist.addEventListener('change', e => {
            AppState.hideWhitelisted = e.target.checked;
            updateSummaryStats();
            renderActiveTabContent();
        });
    }

    if (toggleHideUnfollowed) {
        toggleHideUnfollowed.addEventListener('change', e => {
            AppState.hideAlreadyUnfollowed = e.target.checked;
            renderActiveTabContent();
        });
    }

    if (btnExportCsv) {
        btnExportCsv.addEventListener('click', () => {
            exportCurrentTabToCsv();
        });
    }

    if (btnCopyUsernames) {
        btnCopyUsernames.addEventListener('click', () => {
            copyCurrentTabUsernames();
        });
    }

    if (btnSaveSnapshot) {
        btnSaveSnapshot.addEventListener('click', () => {
            saveCurrentSnapshotPrompt();
        });
    }

    if (btnLoadMore) {
        btnLoadMore.addEventListener('click', () => {
            AppState.currentLimit += AppState.pageSize;
            renderActiveTabContent();
        });
    }

    // Guide Modal (Cara Download Data IG)
    const btnOpenGuide = document.getElementById('btnOpenGuide');
    const btnCloseGuide = document.getElementById('btnCloseGuide');
    const guideModal = document.getElementById('guideModal');

    if (btnOpenGuide && guideModal) {
        btnOpenGuide.addEventListener('click', () => guideModal.classList.remove('hidden'));
    }
    if (btnCloseGuide && guideModal) {
        btnCloseGuide.addEventListener('click', () => guideModal.classList.add('hidden'));
    }
    if (guideModal) {
        guideModal.addEventListener('click', e => {
            if (e.target === guideModal) guideModal.classList.add('hidden');
        });
    }

    // Feature Guide Modal (Panduan Arti 5 Fitur)
    const btnOpenFeatureGuide = document.getElementById('btnOpenFeatureGuide');
    const btnCloseFeatureGuide = document.getElementById('btnCloseFeatureGuide');
    const featureGuideModal = document.getElementById('featureGuideModal');

    if (btnOpenFeatureGuide && featureGuideModal) {
        btnOpenFeatureGuide.addEventListener('click', () => featureGuideModal.classList.remove('hidden'));
    }
    if (btnCloseFeatureGuide && featureGuideModal) {
        btnCloseFeatureGuide.addEventListener('click', () => featureGuideModal.classList.add('hidden'));
    }
    if (featureGuideModal) {
        featureGuideModal.addEventListener('click', e => {
            if (e.target === featureGuideModal) featureGuideModal.classList.add('hidden');
        });
    }
}

window.openFeatureGuideModal = function () {
    const modal = document.getElementById('featureGuideModal');
    if (modal) modal.classList.remove('hidden');
};

window.previewFeatureInDemo = function (tabName) {
    AppState.activeTab = tabName;
    if (!AppState.data) {
        loadDemoData();
    } else {
        showDashboard();
    }
    switchTab(tabName);
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

/**
 * Ekstrak semua file secara rekursif jika pengguna melakukan Drag & Drop sebuah FOLDER ke dalam dropzone
 */
async function extractFilesFromDataTransfer(dataTransfer) {
    if (!dataTransfer) return [];
    const files = [];

    const readEntryRecursively = (entry, pathPrefix = '') => {
        return new Promise(resolve => {
            if (!entry) {
                resolve();
                return;
            }
            if (entry.isFile) {
                entry.file(file => {
                    try {
                        Object.defineProperty(file, 'webkitRelativePath', {
                            value: pathPrefix + file.name,
                            writable: false
                        });
                    } catch (e) {
                        // ignore
                    }
                    files.push(file);
                    resolve();
                }, () => resolve());
            } else if (entry.isDirectory) {
                const reader = entry.createReader();
                const readAllBatches = () => {
                    reader.readEntries(async entries => {
                        if (!entries || entries.length === 0) {
                            resolve();
                        } else {
                            for (const childEntry of entries) {
                                await readEntryRecursively(childEntry, `${pathPrefix}${entry.name}/`);
                            }
                            readAllBatches();
                        }
                    }, () => resolve());
                };
                readAllBatches();
            } else {
                resolve();
            }
        });
    };

    if (dataTransfer.items && dataTransfer.items.length > 0) {
        const entries = [];
        for (let i = 0; i < dataTransfer.items.length; i++) {
            const item = dataTransfer.items[i];
            if (typeof item.webkitGetAsEntry === 'function') {
                const entry = item.webkitGetAsEntry();
                if (entry) entries.push(entry);
            }
        }
        if (entries.length > 0) {
            for (const entry of entries) {
                await readEntryRecursively(entry, '');
            }
            if (files.length > 0) return files;
        }
    }

    return Array.from(dataTransfer.files || []);
}

async function handleFilesUpload(fileList, isMergeMode = false) {
    const loadingEl = document.getElementById('uploadLoading');
    const loadingText = document.getElementById('uploadLoadingText');
    const errorEl = document.getElementById('uploadError');
    const errorText = document.getElementById('uploadErrorText');

    if (errorEl) errorEl.classList.add('hidden');
    if (loadingEl) loadingEl.classList.remove('hidden');

    try {
        const existingBuckets = (isMergeMode && AppState.data && !AppState.isDemoMode)
            ? AppState.data.rawBuckets
            : null;

        const result = await InstagramParser.processUploadedFiles(
            fileList,
            existingBuckets,
            msg => {
                if (loadingText) loadingText.textContent = msg;
            }
        );

        AppState.data = result;
        AppState.isDemoMode = false;

        // Pilih snapshot terbaru secara otomatis untuk perbandingan jika ada
        const snapshots = StorageManager.getSnapshots();
        if (!AppState.selectedSnapshotId && snapshots.length > 0) {
            AppState.selectedSnapshotId = snapshots[0].id;
        }

        showDashboard();

        if (isMergeMode) {
            showToast(`Berhasil menggabungkan file! Total ${result.filesProcessed} file aktif.`, 'success');
        } else {
            showToast(`Berhasil membaca ${result.filesProcessed} file data Instagram!`, 'success');
        }
    } catch (err) {
        console.error(err);
        if (errorText) errorText.textContent = err.message || 'Terjadi kesalahan saat membaca file.';
        if (errorEl) errorEl.classList.remove('hidden');
        showToast(err.message || 'Gagal membaca file.', 'error');
    } finally {
        if (loadingEl) loadingEl.classList.add('hidden');
    }
}

function showDashboard() {
    document.getElementById('heroUploadSection').classList.add('hidden');
    document.getElementById('dashboardSection').classList.remove('hidden');

    const demoBadge = document.getElementById('demoModeBadge');
    if (demoBadge) {
        demoBadge.classList.toggle('hidden', !AppState.isDemoMode);
    }

    renderDiagnosticsPanel();
    updateSummaryStats();
    switchTab(AppState.activeTab || 'not_following_back');
}

/**
 * Menampilkan rincian file yang terbaca serta peringatan jika ada file yang belum lengkap
 */
function renderDiagnosticsPanel() {
    if (!AppState.data) return;
    const d = AppState.data;
    const diag = d.diagnostics;

    const pillList = document.getElementById('loadedFilesPillList');
    const warnContainer = document.getElementById('diagnosticsWarningsContainer');
    const statusBadge = document.getElementById('statusCompleteBadge');
    const dateRangeBadge = document.getElementById('dateRangeInfoBadge');

    if (statusBadge) {
        if (diag && !diag.isComplete) {
            statusBadge.className = 'px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold';
            statusBadge.textContent = '⚠️ Data Belum Lengkap (Perlu Tambah File)';
        } else {
            statusBadge.className = 'px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold';
            statusBadge.textContent = '✓ Data Followers & Following Lengkap';
        }
    }

    if (dateRangeBadge && diag) {
        if (diag.earliestTimestamp > 0 && diag.latestTimestamp > 0) {
            const startStr = new Date(diag.earliestTimestamp * 1000).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
            const endStr = new Date(diag.latestTimestamp * 1000).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
            dateRangeBadge.textContent = `Rentang Data: ${startStr} – ${endStr}`;
            dateRangeBadge.classList.remove('hidden');
        } else {
            dateRangeBadge.classList.add('hidden');
        }
    }

    if (pillList) {
        const logs = diag?.fileLogs || [];
        if (logs.length === 0) {
            pillList.innerHTML = `<span class="text-xs text-slate-400">Data Simulasi Aktif</span>`;
        } else {
            pillList.innerHTML = logs.map(f => {
                const rawInfo = (f.rawTotal && f.rawTotal !== f.count)
                    ? `${f.count.toLocaleString('id-ID')} aktif dari ${f.rawTotal.toLocaleString('id-ID')} baris`
                    : `${f.count.toLocaleString('id-ID')} akun`;
                const dateInfo = f.minTs > 0
                    ? ` • Sejak ${new Date(f.minTs * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}`
                    : '';
                return `
                <span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-300 font-medium flex items-center gap-1.5">
                    <span class="text-emerald-400">✓</span>
                    <span class="font-semibold text-white">${escapeHtml(f.name)}</span>
                    <span class="text-slate-400">(${rawInfo}${dateInfo})</span>
                </span>
                `;
            }).join('');
        }
    }

    if (warnContainer) {
        const warnings = diag?.warnings || [];
        if (warnings.length === 0) {
            warnContainer.classList.add('hidden');
            warnContainer.innerHTML = '';
        } else {
            warnContainer.classList.remove('hidden');
            warnContainer.innerHTML = warnings.map(w => {
                const isCrit = w.level === 'critical';
                const boxClass = isCrit
                    ? 'bg-rose-950/50 border-rose-500/50 text-rose-200'
                    : 'bg-amber-950/40 border-amber-500/40 text-amber-200';
                return `
                <div class="p-3.5 rounded-xl border ${boxClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p class="text-xs sm:text-sm font-bold">${isCrit ? '🚨' : '💡'} ${escapeHtml(w.title)}</p>
                        <p class="text-xs opacity-90 mt-0.5 leading-relaxed">${escapeHtml(w.message)}</p>
                    </div>
                    <label for="mergeFileInput" class="cursor-pointer shrink-0 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition text-center">
                        ➕ Tambah File Sekarang
                    </label>
                </div>
                `;
            }).join('');
        }
    }
}

function updateSummaryStats() {
    if (!AppState.data) return;
    const d = AppState.data;
    const whitelist = StorageManager.getWhitelist();
    const unfollowed = StorageManager.getUnfollowed();
    const deactivatedSet = StorageManager.getDeactivated();

    const filteredNotFollback = d.notFollowingBack.filter(u => {
        if (u.isDeletedAccount || deactivatedSet.has(u.username)) return false;
        if (AppState.hideWhitelisted && whitelist.has(u.username)) return false;
        return true;
    });
    const filteredNotFollbackCount = filteredNotFollback.length;

    // 1. Card Total Pengikut
    setText('statFollowers', d.followers.length.toLocaleString('id-ID'));
    setText('statFollowersSub', 'Akun yang mengikuti Anda');

    // 2. Card Total Mengikuti
    setText('statFollowing', d.following.length.toLocaleString('id-ID'));
    setText('statFollowingSub', 'Akun yang Anda ikuti');

    // 3. Card Not Following Back
    setText('statNotFollback', filteredNotFollbackCount.toLocaleString('id-ID'));
    setText('statNotFollbackSub', 'Tidak mengikuti Anda balik');

    // 4. Card Belum Anda Follback (Fans)
    setText('statFansCard', d.fans.length.toLocaleString('id-ID'));
    setText('statFansSub', 'Pengikut belum Anda ikuti');

    // 5. Card Mutual Friends & Rasio
    setText('statMutuals', d.mutuals.length.toLocaleString('id-ID'));
    const ratio = d.following.length > 0
        ? ((d.followers.length / d.following.length) * 100).toFixed(0) + '%'
        : '100%';
    setText('statRatio', `Saling Follow • Rasio ${ratio}`);

    // Tab Badges di Sidebar Kiri (Hanya angka pasti, bersih & tidak ambigu)
    setText('badgeNotFollback', filteredNotFollbackCount.toLocaleString('id-ID'));
    setText('badgeFans', d.fans.length.toLocaleString('id-ID'));
    setText('badgeMutuals', d.mutuals.length.toLocaleString('id-ID'));
    setText('badgePending', d.pendingRequests.length.toLocaleString('id-ID'));
    setText('badgeWhitelist', whitelist.size.toLocaleString('id-ID'));

    // Hitung jumlah yang baru unfollow dibandingkan snapshot terpilih (atau dari recently_unfollowed_profiles.json)
    const snapshots = StorageManager.getSnapshots();
    const activeSnap = snapshots.find(s => s.id === AppState.selectedSnapshotId) || snapshots[0];
    let recentUnfollowCount = 0;
    if (activeSnap) {
        const comp = StorageManager.compareWithSnapshot(d, activeSnap);
        recentUnfollowCount = comp.lostFollowers.length;
    }
    if (recentUnfollowCount === 0 && d.recentlyUnfollowed && d.recentlyUnfollowed.length > 0) {
        recentUnfollowCount = d.recentlyUnfollowed.length;
    }
    setText('badgeRecentUnfollow', recentUnfollowCount);

    // Info unfollowed checklist
    setText('unfollowedCounterText', `${unfollowed.size} ditandai selesai`);
}

function handleApplyProfileFacts() {
    if (!AppState.data) return;
    const inputFoll = document.getElementById('inputActualFollowers');
    const inputFwing = document.getElementById('inputActualFollowing');
    const foll = Number(inputFoll?.value) || AppState.data.followers.length;
    const fwing = Number(inputFwing?.value) || AppState.data.following.length;
    StorageManager.saveProfileFacts(foll, fwing);
    updateSummaryStats();
    renderActiveTabContent();
}
window.handleApplyProfileFacts = handleApplyProfileFacts;

function handleToggleDeactivated(username) {
    StorageManager.toggleDeactivated(username);
    updateSummaryStats();
    renderActiveTabContent();
}
window.handleToggleDeactivated = handleToggleDeactivated;

function handleSortWarningToTop() {
    AppState.sortBy = 'warning_first';
    const sortSelect = document.getElementById('sortSelect');
    if (sortSelect) sortSelect.value = 'warning_first';
    renderActiveTabContent();
}
window.handleSortWarningToTop = handleSortWarningToTop;

function switchTab(tabName) {
    AppState.activeTab = tabName;
    AppState.currentLimit = AppState.pageSize;

    // Update tombol tab aktif
    document.querySelectorAll('.tab-btn').forEach(btn => {
        const isTarget = btn.getAttribute('data-tab') === tabName;
        btn.classList.toggle('active', isTarget);
    });

    // Update kotak penjelasan fitur aktif di sidebar kanan
    const explanationBox = document.getElementById('activeFeatureExplanationBox');
    if (explanationBox) {
        const featureGuides = {
            not_following_back: '🚫 <strong>Not Following Back (Tidak Follback):</strong> Menampilkan daftar akun yang Anda ikuti (follow), tetapi mereka tidak mengikuti Anda balik.',
            fans: '🙌 <strong>Fans / Belum Anda Follback:</strong> Menampilkan daftar akun yang sudah mengikuti Anda (followers), namun belum Anda ikuti balik.',
            mutuals: '🤝 <strong>Mutual Friends:</strong> Menampilkan daftar akun yang saling mengikuti dengan Anda (Anda follow mereka & mereka follow Anda).',
            pending: '⏳ <strong>Pending Follow Requests:</strong> Menampilkan daftar akun private yang sudah Anda minta untuk ikuti, namun belum diterima.',
            recent_unfollowers: '📉 <strong>Recent Unfollowers:</strong> Menampilkan siapa saja akun yang baru berhenti mengikuti Anda sejak Snapshot riwayat terakhir.',
            insights: '📊 <strong>Statistik & Lainnya:</strong> Menampilkan grafik pertumbuhan followers bulanan, 12 followers pertama, Close Friends, dan akun diblokir.',
            whitelist: '★ <strong>Daftar Whitelist:</strong> Akun yang Anda kecualikan agar tidak muncul di daftar Not Following Back.'
        };
        explanationBox.innerHTML = featureGuides[tabName] || '';
    }

    // Tampilkan / sembunyikan panel khusus di sebelah kanan
    const userListPanel = document.getElementById('userListContainerPanel');
    const insightsPanel = document.getElementById('insightsPanel');
    const featureGuidePanel = document.getElementById('featureGuidePanel');
    const aboutMePanel = document.getElementById('aboutMePanel');
    const historyControls = document.getElementById('historyComparisonBanner');
    const notFollbackFilters = document.getElementById('notFollbackQuickFilters');

    if (tabName === 'about_me') {
        if (userListPanel) userListPanel.classList.add('hidden');
        if (insightsPanel) insightsPanel.classList.add('hidden');
        if (featureGuidePanel) featureGuidePanel.classList.add('hidden');
        if (historyControls) historyControls.classList.add('hidden');
        if (aboutMePanel) aboutMePanel.classList.remove('hidden');
    } else if (tabName === 'feature_guide') {
        if (userListPanel) userListPanel.classList.add('hidden');
        if (insightsPanel) insightsPanel.classList.add('hidden');
        if (aboutMePanel) aboutMePanel.classList.add('hidden');
        if (historyControls) historyControls.classList.add('hidden');
        if (featureGuidePanel) featureGuidePanel.classList.remove('hidden');
    } else if (tabName === 'insights') {
        if (userListPanel) userListPanel.classList.add('hidden');
        if (featureGuidePanel) featureGuidePanel.classList.add('hidden');
        if (aboutMePanel) aboutMePanel.classList.add('hidden');
        if (insightsPanel) insightsPanel.classList.remove('hidden');
        if (historyControls) historyControls.classList.add('hidden');
        renderInsightsTab();
    } else {
        if (userListPanel) userListPanel.classList.remove('hidden');
        if (insightsPanel) insightsPanel.classList.add('hidden');
        if (featureGuidePanel) featureGuidePanel.classList.add('hidden');
        if (aboutMePanel) aboutMePanel.classList.add('hidden');

        // Tampilkan filter khusus di tab Tidak Follback
        if (notFollbackFilters) {
            notFollbackFilters.classList.toggle('hidden', tabName !== 'not_following_back');
        }

        // Tampilkan kontrol riwayat di tab Baru Unfollow
        if (historyControls) {
            historyControls.classList.toggle('hidden', tabName !== 'recent_unfollowers');
            if (tabName === 'recent_unfollowers') {
                renderHistoryComparisonBanner();
            }
        }

        renderActiveTabContent();
    }
}

function getActiveTabUsers() {
    if (!AppState.data) return [];
    const d = AppState.data;
    const whitelist = StorageManager.getWhitelist();
    const unfollowed = StorageManager.getUnfollowed();
    const deactivatedSet = StorageManager.getDeactivated();

    let list = [];

    switch (AppState.activeTab) {
        case 'not_following_back':
            list = d.notFollowingBack.filter(u => {
                if (u.isDeletedAccount || deactivatedSet.has(u.username)) return false;
                if (AppState.hideWhitelisted && whitelist.has(u.username)) return false;
                if (AppState.hideAlreadyUnfollowed && unfollowed.has(u.username)) return false;
                return true;
            });
            break;
        case 'recent_unfollowers': {
            const snapshots = StorageManager.getSnapshots();
            const activeSnap = snapshots.find(s => s.id === AppState.selectedSnapshotId) || snapshots[0];
            if (activeSnap) {
                const comp = StorageManager.compareWithSnapshot(d, activeSnap);
                list = comp.lostFollowers;
            }
            if ((!list || list.length === 0) && d.recentlyUnfollowed && d.recentlyUnfollowed.length > 0) {
                list = d.recentlyUnfollowed.map(u => ({
                    ...u,
                    fromInstagramUnfollowedFile: true
                }));
            }
            break;
        }
        case 'fans':
            list = [...d.fans];
            break;
        case 'mutuals':
            list = [...d.mutuals];
            break;
        case 'pending':
            list = [...d.pendingRequests];
            break;
        case 'whitelist': {
            const allKnownMap = new Map();
            [...d.following, ...d.followers].forEach(u => allKnownMap.set(u.username, u));
            list = [...whitelist].map(uname => {
                return allKnownMap.get(uname) || {
                    username: uname,
                    href: `https://www.instagram.com/${uname}`,
                    timestamp: 0
                };
            });
            break;
        }
        default:
            list = [];
    }

    // Filter pencarian
    if (AppState.searchQuery) {
        list = list.filter(u => u.username.includes(AppState.searchQuery));
    }

    // Sorting
    list.sort((a, b) => {
        if (AppState.sortBy === 'warning_first') {
            const aWarn = a.isDeletedAccount ? 2 : (deactivatedSet.has(a.username) ? 1 : 0);
            const bWarn = b.isDeletedAccount ? 2 : (deactivatedSet.has(b.username) ? 1 : 0);
            if (bWarn !== aWarn) return bWarn - aWarn;
            return (b.timestamp || 0) - (a.timestamp || 0);
        }
        if (AppState.sortBy === 'newest') return (b.timestamp || 0) - (a.timestamp || 0);
        if (AppState.sortBy === 'oldest') return (a.timestamp || 0) - (b.timestamp || 0);
        if (AppState.sortBy === 'az') return a.username.localeCompare(b.username);
        if (AppState.sortBy === 'za') return b.username.localeCompare(a.username);
        return 0;
    });

    return list;
}

function formatRelativeTime(timestamp) {
    if (!timestamp) return '';
    const diffSec = Math.floor(Date.now() / 1000) - timestamp;
    if (diffSec < 60) return 'Baru saja';
    const days = Math.floor(diffSec / 86400);
    if (days === 0) return 'Hari ini';
    if (days < 30) return `${days} hari lalu`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} bln lalu`;
    const years = (days / 365).toFixed(1).replace('.0', '');
    return `${years} thn lalu`;
}

function renderActiveTabContent() {
    const grid = document.getElementById('userGrid');
    const emptyState = document.getElementById('emptyState');
    const emptyTitle = document.getElementById('emptyStateTitle');
    const emptyDesc = document.getElementById('emptyStateDesc');
    const loadMoreWrapper = document.getElementById('loadMoreWrapper');
    const countLabel = document.getElementById('currentTabCountLabel');

    const fullList = getActiveTabUsers();
    const visibleList = fullList.slice(0, AppState.currentLimit);

    const tabTitles = {
        not_following_back: 'Not Following Back (Tidak Follback)',
        recent_unfollowers: 'Recent Unfollowers (Baru Saja Unfollow Sejak Riwayat Terakhir)',
        fans: 'Fans / Belum Anda Follback',
        mutuals: 'Mutual Friends (Saling Mengikuti)',
        pending: 'Pending Follow Requests (Belum Diterima)',
        whitelist: 'Daftar Akun di Whitelist (Dikecualikan)'
    };

    if (countLabel) {
        countLabel.textContent = `${tabTitles[AppState.activeTab] || 'Daftar Akun'} — ${fullList.length.toLocaleString('id-ID')} akun`;
    }

    if (fullList.length === 0) {
        grid.innerHTML = '';
        grid.classList.add('hidden');
        emptyState.classList.remove('hidden');
        loadMoreWrapper.classList.add('hidden');

        if (AppState.activeTab === 'recent_unfollowers' && StorageManager.getSnapshots().length === 0) {
            emptyTitle.textContent = 'Belum Ada Riwayat Snapshot Tersimpan';
            emptyDesc.textContent = 'Klik tombol "Simpan Snapshot" di atas agar pada pengecekan berikutnya Anda bisa mendeteksi siapa yang baru saja unfollow Anda.';
        } else if (AppState.searchQuery) {
            emptyTitle.textContent = 'Tidak Ditemukan';
            emptyDesc.textContent = `Tidak ada username yang cocok dengan pencarian "${AppState.searchQuery}".`;
        } else {
            emptyTitle.textContent = 'Daftar Kosong';
            emptyDesc.textContent = 'Tidak ada akun dalam kategori ini.';
        }
        return;
    }

    emptyState.classList.add('hidden');
    grid.classList.remove('hidden');

    const whitelist = StorageManager.getWhitelist();
    const unfollowed = StorageManager.getUnfollowed();
    const deactivatedSet = StorageManager.getDeactivated();

    // Sembunyikan banner penjelasan tambahan agar tampilan daftar tetap ringkas
    const factBanner = document.getElementById('tabFactExplanationBanner');
    if (factBanner) {
        factBanner.classList.add('hidden');
        factBanner.innerHTML = '';
    }

    grid.innerHTML = visibleList.map(user => {
        const isWhitelisted = whitelist.has(user.username);
        const isUnfollowed = unfollowed.has(user.username);
        const initials = user.username.slice(0, 2).toUpperCase();
        const dateStr = user.timestamp
            ? new Date(user.timestamp * 1000).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
            : 'Tanggal tidak tercatat';
        const relTime = formatRelativeTime(user.timestamp);

        const datePrefix = AppState.activeTab === 'not_following_back' || AppState.activeTab === 'mutuals'
            ? 'Diikuti:'
            : AppState.activeTab === 'pending'
                ? 'Diminta:'
                : 'Sejak:';

        const extraBadge = AppState.activeTab === 'recent_unfollowers'
            ? (user.fromInstagramUnfollowedFile
                ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">Baru Anda Unfollow</span>`
                : user.stillFollowingThem
                    ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">Masih Anda Follow</span>`
                    : `<span class="text-[11px] px-2 py-0.5 rounded-full bg-slate-700 text-slate-300">Sudah Tidak Anda Follow</span>`)
            : '';

        const nonActiveNote = user.isDeletedAccount
            ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-700/80 text-slate-300 border border-slate-600 font-medium">Akun Nonaktif / Terhapus</span>`
            : '';

        const fullNameSpan = user.fullName
            ? `<span class="text-xs text-slate-300 font-medium truncate">(${escapeHtml(user.fullName)})</span>`
            : '';

        return `
        <div class="user-card rounded-2xl bg-slate-800/70 border border-slate-700/70 p-3.5 flex flex-col justify-between items-center text-center gap-3 ${isUnfollowed ? 'unfollowed-done' : ''}">
            <div class="flex flex-col items-center gap-2 w-full min-w-0">
                <div class="w-12 h-12 rounded-full bg-ig-gradient p-[2px] shrink-0">
                    <div class="w-full h-full bg-slate-900 rounded-full flex items-center justify-center text-xs font-bold text-white tracking-wider">
                        ${initials}
                    </div>
                </div>
                <div class="w-full min-w-0 space-y-1">
                    <a href="${user.href}" target="_blank" rel="noopener noreferrer" 
                       title="@${escapeHtml(user.username)}"
                       class="block font-semibold text-white hover:text-pink-400 transition truncate text-xs sm:text-sm">
                        @${escapeHtml(user.username)}
                    </a>
                    ${fullNameSpan ? `<p class="text-[11px] text-slate-300 truncate">${escapeHtml(user.fullName)}</p>` : ''}
                    <p class="text-[11px] text-slate-400 truncate">
                        ${dateStr}${relTime ? ` • ${relTime}` : ''}
                    </p>
                    ${(nonActiveNote || isWhitelisted || extraBadge) ? `
                    <div class="flex items-center justify-center gap-1 flex-wrap pt-0.5">
                        ${nonActiveNote}
                        ${isWhitelisted ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-medium">★ Whitelist</span>` : ''}
                        ${extraBadge}
                    </div>` : ''}
                </div>
            </div>

            <div class="flex items-center justify-center gap-1.5 w-full pt-2 border-t border-slate-700/60">
                <!-- Tombol Tandai Sudah Unfollow -->
                <button onclick="handleToggleUnfollowed('${escapeHtml(user.username)}')" 
                        title="${isUnfollowed ? 'Batalkan tanda sudah di-unfollow' : 'Tandai sudah di-unfollow'}"
                        class="px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                            isUnfollowed 
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' 
                                : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-white hover:border-slate-500'
                        }">
                    ✓
                </button>

                <!-- Tombol Whitelist -->
                <button onclick="handleToggleWhitelist('${escapeHtml(user.username)}')"
                        title="${isWhitelisted ? 'Hapus dari Whitelist' : 'Masukkan ke Whitelist (Jangan anggap unfollower)'}"
                        class="px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                            isWhitelisted
                                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                                : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-amber-300 hover:border-amber-500/40'
                        }">
                    ★
                </button>

                <!-- Tombol Buka Profil IG -->
                <a href="${user.href}" target="_blank" rel="noopener noreferrer"
                   title="Buka profil di Instagram"
                   class="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-700/70 hover:bg-pink-600 text-white text-xs font-semibold transition flex items-center justify-center gap-1">
                    <span>Profil</span>
                    <span class="text-[10px]">↗</span>
                </a>
            </div>
        </div>
        `;
    }).join('');

    // Tampilkan tombol Load More jika masih ada sisa
    if (fullList.length > AppState.currentLimit) {
        loadMoreWrapper.classList.remove('hidden');
        setText('loadMoreRemainingText', `Menampilkan ${visibleList.length} dari ${fullList.length} akun`);
    } else {
        loadMoreWrapper.classList.add('hidden');
    }
}

// Global Handlers untuk tombol di dalam kartu user
window.handleToggleWhitelist = function (username) {
    const added = StorageManager.toggleWhitelist(username);
    updateSummaryStats();
    renderActiveTabContent();
    showToast(
        added ? `@${username} ditambahkan ke Whitelist` : `@${username} dihapus dari Whitelist`,
        'info'
    );
};

window.handleToggleUnfollowed = function (username) {
    StorageManager.toggleUnfollowed(username);
    updateSummaryStats();
    renderActiveTabContent();
};

window.handleClearUnfollowedMarks = function () {
    StorageManager.clearUnfollowed();
    updateSummaryStats();
    renderActiveTabContent();
    showToast('Semua tanda selesai di-unfollow telah direset.', 'info');
};

// ================= RIWAYAT & SNAPSHOT PERBANDINGAN =================
function renderSavedSnapshotsBadge() {
    const snapshots = StorageManager.getSnapshots();
    const el = document.getElementById('savedHistoryInfoHero');
    if (el) {
        if (snapshots.length > 0) {
            const latest = snapshots[0];
            el.innerHTML = `<span class="text-emerald-400 font-medium">● ${snapshots.length} Riwayat Tersimpan di Browser</span> (Terakhir: ${escapeHtml(latest.label)} — ${latest.counts.followers} followers)`;
        } else {
            el.innerHTML = `Belum ada riwayat snapshot tersimpan di browser ini.`;
        }
    }
}

function renderHistoryComparisonBanner() {
    const selectEl = document.getElementById('snapshotSelect');
    const summaryEl = document.getElementById('snapshotComparisonSummary');
    const newFollowersContainer = document.getElementById('newFollowersDetectedBox');
    const snapshots = StorageManager.getSnapshots();

    if (!selectEl) return;

    if (snapshots.length === 0) {
        selectEl.innerHTML = `<option value="">-- Belum ada snapshot tersimpan --</option>`;
        if (summaryEl) summaryEl.textContent = 'Simpan snapshot hari ini agar Anda bisa membandingkan perubahan followers di masa mendatang.';
        if (newFollowersContainer) newFollowersContainer.classList.add('hidden');
        return;
    }

    if (!AppState.selectedSnapshotId || !snapshots.some(s => s.id === AppState.selectedSnapshotId)) {
        AppState.selectedSnapshotId = snapshots[0].id;
    }

    selectEl.innerHTML = snapshots.map(s => {
        const selected = s.id === AppState.selectedSnapshotId ? 'selected' : '';
        return `<option value="${s.id}" ${selected}>${escapeHtml(s.label)} (${s.counts.followers} Followers)</option>`;
    }).join('');

    selectEl.onchange = e => {
        AppState.selectedSnapshotId = e.target.value;
        updateSummaryStats();
        renderHistoryComparisonBanner();
        renderActiveTabContent();
    };

    const activeSnap = snapshots.find(s => s.id === AppState.selectedSnapshotId);
    if (activeSnap && AppState.data) {
        const comp = StorageManager.compareWithSnapshot(AppState.data, activeSnap);
        summaryEl.innerHTML = `Dibandingkan dengan <strong>${escapeHtml(activeSnap.label)}</strong>: <span class="text-rose-400 font-semibold">${comp.lostFollowers.length} akun berhenti mengikuti Anda</span> dan <span class="text-emerald-400 font-semibold">+${comp.newFollowers.length} followers baru</span>.`;

        if (newFollowersContainer) {
            if (comp.newFollowers.length > 0) {
                newFollowersContainer.classList.remove('hidden');
                const badges = comp.newFollowers.slice(0, 20).map(u =>
                    `<a href="${u.href}" target="_blank" class="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs hover:bg-emerald-500/30 transition">@${escapeHtml(u.username)}</a>`
                ).join('');
                const more = comp.newFollowers.length > 20 ? `<span class="text-xs text-slate-400">+${comp.newFollowers.length - 20} lainnya</span>` : '';
                document.getElementById('newFollowersBadgeList').innerHTML = badges + more;
            } else {
                newFollowersContainer.classList.add('hidden');
            }
        }
    }
}

function saveCurrentSnapshotPrompt() {
    if (!AppState.data) return;
    const defaultName = `Cek ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    const snap = StorageManager.saveSnapshot(defaultName, AppState.data);
    if (snap) {
        AppState.selectedSnapshotId = snap.id;
        renderSavedSnapshotsBadge();
        updateSummaryStats();
        if (AppState.activeTab === 'recent_unfollowers') {
            renderHistoryComparisonBanner();
            renderActiveTabContent();
        }
        showToast(`Snapshot "${snap.label}" berhasil disimpan di browser!`, 'success');
    }
}

window.handleDeleteSelectedSnapshot = function () {
    if (!AppState.selectedSnapshotId) return;
    const remaining = StorageManager.deleteSnapshot(AppState.selectedSnapshotId);
    AppState.selectedSnapshotId = remaining.length > 0 ? remaining[0].id : null;
    renderSavedSnapshotsBadge();
    updateSummaryStats();
    renderHistoryComparisonBanner();
    renderActiveTabContent();
    showToast('Snapshot riwayat dihapus.', 'info');
};

// ================= INSIGHTS, GRAFIK, & OLDEST FOLLOWERS =================
function renderInsightsTab() {
    if (!AppState.data) return;
    const d = AppState.data;

    // 1. Render Top 12 Oldest Followers (Followers Pertama)
    const oldestContainer = document.getElementById('oldestFollowersList');
    if (oldestContainer) {
        if (d.oldestFollowers.length === 0) {
            oldestContainer.innerHTML = `<p class="text-sm text-slate-400 col-span-full">Data timestamp tidak tersedia pada file ini.</p>`;
        } else {
            oldestContainer.innerHTML = d.oldestFollowers.slice(0, 12).map((u, idx) => {
                const dateStr = new Date(u.timestamp * 1000).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'short', year: 'numeric'
                });
                return `
                <a href="${u.href}" target="_blank" rel="noopener noreferrer"
                   class="flex items-center justify-between p-3 rounded-xl bg-slate-900/70 border border-slate-700/70 hover:border-pink-500/50 transition">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="w-7 h-7 rounded-lg bg-pink-500/20 border border-pink-500/30 text-pink-300 text-xs font-bold flex items-center justify-center shrink-0">
                            #${idx + 1}
                        </span>
                        <div class="min-w-0">
                            <p class="text-sm font-semibold text-white truncate">@${escapeHtml(u.username)}</p>
                            <p class="text-xs text-slate-400">Follow sejak ${dateStr}</p>
                        </div>
                    </div>
                    <span class="text-slate-400 text-xs">↗</span>
                </a>
                `;
            }).join('');
        }
    }

    // 2. Render Kategori Tambahan dari ZIP Instagram
    renderSimplePillList('closeFriendsList', d.closeFriends, 'Tidak ada data Close Friends di file yang diunggah.');
    renderSimplePillList('blockedUsersList', d.blockedUsers, 'Tidak ada data Akun Diblokir/Dibatasi di file yang diunggah.');
    renderSimplePillList('recentlyUnfollowedList', d.recentlyUnfollowed || [], 'Tidak ada data Recently Unfollowed di file yang diunggah.');

    const combinedExtra = [...(d.hideStoryUsers || []), ...(d.receivedRequests || [])];
    renderSimplePillList('hideStoryAndReceivedList', combinedExtra, 'Tidak ada data Hide Story / Permintaan Masuk di file yang diunggah.');

    // 3. Render Follower Growth Chart
    renderFollowerGrowthChart(d.followers);
}

function renderSimplePillList(containerId, list, emptyMsg) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!list || list.length === 0) {
        el.innerHTML = `<p class="text-xs text-slate-400 italic">${emptyMsg}</p>`;
        return;
    }
    el.innerHTML = list.map(u => `
        <a href="${u.href}" target="_blank" rel="noopener noreferrer"
           class="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-pink-500/40 text-xs text-slate-200 flex items-center gap-1.5 transition">
            <span>@${escapeHtml(u.username)}</span>
            <span class="text-slate-500">↗</span>
        </a>
    `).join('');
}

function renderFollowerGrowthChart(followers) {
    const ctx = document.getElementById('growthChartCanvas');
    if (!ctx || typeof Chart === 'undefined') return;

    if (AppState.growthChartInstance) {
        AppState.growthChartInstance.destroy();
    }

    const withTime = followers.filter(u => u.timestamp > 0);
    if (withTime.length === 0) return;

    const monthBuckets = new Map();
    const sorted = [...withTime].sort((a, b) => a.timestamp - b.timestamp);

    for (const u of sorted) {
        const dt = new Date(u.timestamp * 1000);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        monthBuckets.set(key, (monthBuckets.get(key) || 0) + 1);
    }

    const allKeys = Array.from(monthBuckets.keys());
    const recentKeys = allKeys.slice(-18);

    const labels = recentKeys.map(k => {
        const [yr, mo] = k.split('-');
        const date = new Date(Number(yr), Number(mo) - 1, 1);
        return date.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
    });

    const dataPoints = recentKeys.map(k => monthBuckets.get(k));

    AppState.growthChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Followers Baru per Bulan',
                data: dataPoints,
                backgroundColor: 'rgba(236, 72, 153, 0.55)',
                borderColor: 'rgba(236, 72, 153, 1)',
                borderWidth: 1,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: '#cbd5e1' }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#94a3b8' },
                    grid: { color: 'rgba(51, 65, 85, 0.3)' }
                },
                y: {
                    beginAtZero: true,
                    ticks: { color: '#94a3b8', precision: 0 },
                    grid: { color: 'rgba(51, 65, 85, 0.3)' }
                }
            }
        }
    });
}

// ================= SALIN USERNAME & EXPORT CSV =================
async function copyCurrentTabUsernames() {
    if (!AppState.data) return;
    const list = getActiveTabUsers();
    if (list.length === 0) {
        showToast('Tidak ada username pada tab ini untuk disalin.', 'info');
        return;
    }
    const text = list.map(u => `@${u.username}`).join('\n');
    try {
        await navigator.clipboard.writeText(text);
        showToast(`Berhasil menyalin ${list.length} username ke clipboard!`, 'success');
    } catch (e) {
        showToast('Gagal menyalin ke clipboard.', 'error');
    }
}

function exportCurrentTabToCsv() {
    if (!AppState.data) return;
    const list = getActiveTabUsers();
    if (list.length === 0) {
        showToast('Tidak ada data pada tab ini untuk diekspor.', 'info');
        return;
    }

    const headers = ['No', 'Username', 'Link Profil Instagram', 'Tanggal Interaksi', 'Status Whitelist', 'Sudah Di-unfollow'];
    const whitelist = StorageManager.getWhitelist();
    const unfollowed = StorageManager.getUnfollowed();

    const rows = list.map((u, i) => {
        const dateStr = u.timestamp ? new Date(u.timestamp * 1000).toISOString().split('T')[0] : '-';
        return [
            i + 1,
            u.username,
            u.href,
            dateStr,
            whitelist.has(u.username) ? 'Ya' : 'Tidak',
            unfollowed.has(u.username) ? 'Sudah' : 'Belum'
        ].map(val => `"${String(val).replace(/"/g, '""')}"`).join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `instatrack_${AppState.activeTab}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(`Berhasil mengunduh ${list.length} akun ke file CSV!`, 'success');
}

// ================= DATA SIMULASI (DEMO MODE) =================
function loadDemoData() {
    const now = Math.floor(Date.now() / 1000);
    const day = 86400;

    const mutualNames = [
        'andika.pratama', 'siti_nurhaliza_id', 'budi.santoso99', 'citra.lestari_', 'diana_putri.official',
        'eko_wijaya.dev', 'fajar_nugroho', 'gita.gutawa.fan', 'hendra_setiawan', 'indah_permata.sari',
        'joko_anwar_kw', 'kartika.dewi', 'lukman_hakim', 'maya.estiningtyas', 'nanda_pratama',
        'olivia.zalianty', 'putra_mahkota', 'qory_gore_gaming', 'rina_nose_kw', 'satria_baja_hitam',
        'tiara_andini_fans', 'umar_bakri', 'vina_panduwinata', 'wahyu_kadeo', 'yuni_shara_id', 'zaskia_adyamecca'
    ];

    const notFollowingBackNames = [
        'selebgram_sombong', 'teman_lama_lupa', 'olshop_sepatu_murah', 'alumni_sma_hits', 'mantan_tersayang_',
        'fotografer_jalanan', 'kafe_kopi_senja', 'influencer_lifestyle', 'rekan_kerja_divisi_lain', 'akun_meme_receh',
        'brand_baju_lokal', 'portal_berita_cepat', 'gamer_pro_indo', 'musisi_indie_bandung', 'traveler_nusantara',
        'kuliner_jakarta_selatan', 'komunitas_lari_pagi', 'arsitek_muda_id'
    ];

    const fansNames = [
        'penggemar_rahasia_01', 'adik_kelas_sma', 'toko_casing_hp', 'bot_peningkat_followers', 'kenalan_seminar_2025',
        'tetangga_komplek', 'kucing_oren_lucu', 'desainer_grafis_freelance', 'pecinta_tanaman_hias', 'mahasiswa_semester_akhir'
    ];

    const pendingNames = [
        'akun_private_misterius', 'gebetan_kampus_sebelah', 'kolektor_jam_antik', 'komunitas_rahasia_id'
    ];

    const closeFriendNames = ['andika.pratama', 'siti_nurhaliza_id', 'budi.santoso99', 'citra.lestari_', 'diana_putri.official'];
    const blockedNames = ['mantan_toxic_banget', 'spammer_judol_88', 'penipu_giveaway_iphone'];
    const recentlyUnfollowedNames = ['akun_gosip_viral', 'toko_peninggi_badan'];

    const makeUser = (uname, daysAgo, sourceFile) => ({
        username: uname,
        href: `https://www.instagram.com/${uname}`,
        timestamp: now - (daysAgo * day),
        sourceFile
    });

    const followers = [
        ...mutualNames.map((n, i) => makeUser(n, 30 + i * 18, 'followers_1.json')),
        ...fansNames.map((n, i) => makeUser(n, 5 + i * 12, 'followers_1.json'))
    ];

    const following = [
        ...mutualNames.map((n, i) => makeUser(n, 28 + i * 18, 'following.json')),
        ...notFollowingBackNames.map((n, i) => makeUser(n, 10 + i * 15, 'following.json'))
    ];

    const pendingRequests = pendingNames.map((n, i) => makeUser(n, 14 + i * 20, 'pending_follow_requests.json'));
    const closeFriends = closeFriendNames.map((n, i) => makeUser(n, 200 + i * 10, 'close_friends.json'));
    const blockedUsers = blockedNames.map((n, i) => makeUser(n, 90 + i * 30, 'blocked_profiles.json'));
    const recentlyUnfollowed = recentlyUnfollowedNames.map((n, i) => makeUser(n, 3 + i * 5, 'recently_unfollowed_profiles.json'));

    if (StorageManager.getSnapshots().length === 0) {
        const simulatedOldFollowers = [
            ...followers.slice(2),
            makeUser('teman_lama_lupa', 120, 'followers_1.json'),
            makeUser('mantan_tersayang_', 200, 'followers_1.json'),
            makeUser('selebgram_sombong', 150, 'followers_1.json'),
            makeUser('rekan_kerja_divisi_lain', 80, 'followers_1.json')
        ];
        StorageManager.saveSnapshot('Simulasi Data Bulan Lalu (Demo)', {
            followers: simulatedOldFollowers,
            following,
            notFollowingBack: []
        });
        renderSavedSnapshotsBadge();
    }

    const snapshots = StorageManager.getSnapshots();
    AppState.selectedSnapshotId = snapshots.length > 0 ? snapshots[0].id : null;

    const rawBuckets = InstagramParser.createEmptyRawBuckets();
    rawBuckets.fileLogs = [
        { name: 'followers_1.json (Simulasi)', category: 'followers', count: followers.length },
        { name: 'following.json (Simulasi)', category: 'following', count: following.length },
        { name: 'pending_follow_requests.json', category: 'pending_sent', count: pendingRequests.length },
        { name: 'close_friends.json', category: 'close_friends', count: closeFriends.length },
        { name: 'blocked_profiles.json', category: 'blocked', count: blockedUsers.length }
    ];

    AppState.data = InstagramParser.buildAnalysisResult({
        followers,
        following,
        pendingRequests,
        closeFriends,
        blockedUsers,
        recentlyUnfollowed,
        filesProcessed: 5,
        rawBuckets
    });
    AppState.isDemoMode = true;

    showDashboard();
    showToast('Data Simulasi berhasil dimuat! Silakan jelajahi semua tab.', 'success');
}

// ================= HELPERS =================
function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const colors = {
        success: 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200',
        info: 'bg-slate-900/95 border-pink-500/40 text-slate-100',
        error: 'bg-rose-950/90 border-rose-500/50 text-rose-200'
    };

    const toast = document.createElement('div');
    toast.className = `px-4 py-3 rounded-xl border shadow-xl backdrop-blur-md text-xs sm:text-sm font-medium transition-all duration-300 flex items-center gap-2 ${colors[type] || colors.info}`;
    toast.innerHTML = `<span>✦</span> <span>${escapeHtml(message)}</span>`;

    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

// ================= FITUR UNIK: KARTU INSTAGRAM WRAPPED & SKOR KESEHATAN AKUN (PNG) =================
let currentWrappedTheme = 'dark_neon';

function openWrappedModal() {
    if (!AppState.data) {
        showToast('Unggah file Instagram terlebih dahulu untuk membuat Kartu Wrapped.', 'error');
        return;
    }
    const modal = document.getElementById('wrappedModal');
    if (modal) modal.classList.remove('hidden');
    renderWrappedCanvas();
}
window.openWrappedModal = openWrappedModal;

function closeWrappedModal() {
    const modal = document.getElementById('wrappedModal');
    if (modal) modal.classList.add('hidden');
}
window.closeWrappedModal = closeWrappedModal;

function setWrappedTheme(theme) {
    currentWrappedTheme = theme;
    document.querySelectorAll('.wrapped-theme-btn').forEach(btn => {
        const isActive = btn.getAttribute('data-wrapped-theme') === theme;
        btn.classList.toggle('border-pink-500', isActive);
        btn.classList.toggle('border-slate-700', !isActive);
    });
    renderWrappedCanvas();
}
window.setWrappedTheme = setWrappedTheme;

function computeWrappedStats() {
    const d = AppState.data;
    const whitelist = StorageManager.getWhitelist();
    const deactivatedSet = StorageManager.getDeactivated();

    const followersCount = d.followers.length;
    const followingCount = d.following.length;
    const mutualsCount = d.mutuals.length;
    const fansCount = d.fans.length;
    const nfbCount = d.notFollowingBack.filter(u => !u.isDeletedAccount && !deactivatedSet.has(u.username) && (!AppState.hideWhitelisted || !whitelist.has(u.username))).length;

    const mutualRate = followingCount > 0 ? Math.round((mutualsCount / followingCount) * 100) : 100;
    const ratioPct = followingCount > 0 ? Math.round((followersCount / followingCount) * 100) : 100;

    // Hitung Skor Kesehatan Akun (0 - 100)
    const ratioScore = Math.min(40, Math.round((ratioPct / 100) * 35));
    const mutualScore = Math.min(45, Math.round((mutualRate / 100) * 45));
    const cleanBonus = nfbCount <= 50 ? 15 : nfbCount <= 120 ? 10 : 5;
    const healthScore = Math.min(100, Math.max(30, ratioScore + mutualScore + cleanBonus));

    let grade = 'B';
    let persona = 'Social Explorer';
    if (healthScore >= 90) { grade = 'A+'; persona = 'Loyal & Magnetik'; }
    else if (healthScore >= 82) { grade = 'A'; persona = 'Lingkaran Sehat & Solid'; }
    else if (healthScore >= 72) { grade = 'B+'; persona = 'Aktif & Berkembang'; }
    else if (healthScore >= 60) { grade = 'B'; persona = 'Butuh Sedikit Bersih-Bersih'; }
    else { grade = 'C'; persona = 'Waktunya Rapikan Following'; }

    // Pengikut Pertama / Paling Setia (OG Follower)
    const oldest = d.oldestFollowers && d.oldestFollowers.length > 0 ? d.oldestFollowers[0] : null;
    const ogText = oldest
        ? `@${oldest.username} (${new Date(oldest.timestamp * 1000).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })})`
        : '-';

    // Bulan Paling Ramai Followers Baru
    const monthCounts = {};
    d.followers.forEach(u => {
        if (!u.timestamp) return;
        const dt = new Date(u.timestamp * 1000);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        monthCounts[key] = (monthCounts[key] || 0) + 1;
    });
    let peakMonth = '-';
    let peakCount = 0;
    for (const [k, v] of Object.entries(monthCounts)) {
        if (v > peakCount) {
            peakCount = v;
            const [yr, mo] = k.split('-');
            const label = new Date(Number(yr), Number(mo) - 1, 1).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
            peakMonth = `${label} (+${v})`;
        }
    }

    // Hitung Estimasi Umur Akun IG (berdasarkan aktivitas follow/followers tertua)
    const allTs = [
        ...d.followers.map(u => u.timestamp).filter(t => t > 0),
        ...d.following.map(u => u.timestamp).filter(t => t > 0)
    ];
    let accountAgeText = '-';
    if (allTs.length > 0) {
        const earliestTs = Math.min(...allTs);
        const startDate = new Date(earliestTs * 1000);
        const now = new Date();
        let years = now.getFullYear() - startDate.getFullYear();
        let months = now.getMonth() - startDate.getMonth();
        if (months < 0) {
            years--;
            months += 12;
        }
        const sinceStr = startDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
        if (years > 0 && months > 0) {
            accountAgeText = `${years} Thn ${months} Bln (Sejak ${sinceStr})`;
        } else if (years > 0) {
            accountAgeText = `${years} Tahun (Sejak ${sinceStr})`;
        } else {
            accountAgeText = `${Math.max(1, months)} Bulan (Sejak ${sinceStr})`;
        }
    }

    return {
        followersCount,
        followingCount,
        mutualsCount,
        fansCount,
        nfbCount,
        mutualRate,
        ratioPct,
        healthScore,
        grade,
        persona,
        ogText,
        peakMonth,
        accountAgeText
    };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function renderWrappedCanvas() {
    if (!AppState.data) return;
    const canvas = document.getElementById('wrappedCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const stats = computeWrappedStats();

    const rawHandle = (document.getElementById('wrappedUsernameInput')?.value || '').trim().replace(/^@/, '');
    const displayHandle = rawHandle ? `@${rawHandle}` : 'Instagram Relationship Wrapped';

    // Update teks ringkasan di sebelah kanan modal
    const summaryEl = document.getElementById('wrappedSummaryInsights');
    if (summaryEl) {
        summaryEl.innerHTML = `
            <p class="font-bold text-pink-400">✨ Ringkasan Skor Akun Anda:</p>
            <p>• <strong>Skor Kesehatan:</strong> ${stats.healthScore}/100 (<strong>Grade ${stats.grade}</strong> — ${stats.persona})</p>
            <p>• <strong>Umur Akun IG:</strong> ${escapeHtml(stats.accountAgeText)}</p>
            <p>• <strong>Loyalitas Mutual:</strong> ${stats.mutualRate}% akun yang Anda ikuti juga mengikuti Anda balik.</p>
            <p>• <strong>Pengikut Terlama (OG):</strong> ${escapeHtml(stats.ogText)}</p>
            <p>• <strong>Bulan Paling Ramai:</strong> ${escapeHtml(stats.peakMonth)}</p>
        `;
    }

    // Tema warna Canvas
    const themes = {
        dark_neon: {
            bg1: '#090d16', bg2: '#1a1033',
            cardBg: 'rgba(15, 23, 42, 0.85)', cardBorder: 'rgba(236, 72, 153, 0.35)',
            title: '#ffffff', sub: '#94a3b8', accent: '#f472b6', barBg: '#1e293b'
        },
        ig_sunset: {
            bg1: '#4c1d95', bg2: '#be185d',
            cardBg: 'rgba(15, 10, 30, 0.55)', cardBorder: 'rgba(255, 255, 255, 0.25)',
            title: '#ffffff', sub: '#fbcfe8', accent: '#fde047', barBg: 'rgba(255,255,255,0.2)'
        },
        clean_light: {
            bg1: '#f8fafc', bg2: '#fce7f3',
            cardBg: 'rgba(255, 255, 255, 0.92)', cardBorder: '#cbd5e1',
            title: '#0f172a', sub: '#475569', accent: '#db2777', barBg: '#e2e8f0'
        }
    };
    const T = themes[currentWrappedTheme] || themes.dark_neon;

    // 1. Background Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, T.bg1);
    bgGrad.addColorStop(1, T.bg2);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Dekorasi glow lingkaran
    const glow = ctx.createRadialGradient(W * 0.85, H * 0.12, 20, W * 0.85, H * 0.12, 380);
    glow.addColorStop(0, 'rgba(236, 72, 153, 0.28)');
    glow.addColorStop(1, 'rgba(236, 72, 153, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 2. Header Brand & Handle
    ctx.fillStyle = T.accent;
    ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('INSTATRACK • WRAPPED', 72, 108);

    ctx.fillStyle = T.title;
    ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(displayHandle.slice(0, 26), 72, 182);

    ctx.fillStyle = T.sub;
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    const todayLabel = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    ctx.fillText(`Rapor Kesehatan Relasi Akun • ${todayLabel}`, 72, 228);

    // 3. Kotak Skor Utama & Grade
    drawRoundedRect(ctx, 72, 275, W - 144, 240, 36);
    ctx.fillStyle = T.cardBg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = T.cardBorder;
    ctx.stroke();

    // Badge Grade di Kiri
    const gradeGrad = ctx.createLinearGradient(110, 315, 280, 475);
    gradeGrad.addColorStop(0, '#833ab4');
    gradeGrad.addColorStop(0.5, '#fd1d1d');
    gradeGrad.addColorStop(1, '#fcb045');
    drawRoundedRect(ctx, 110, 315, 165, 160, 28);
    ctx.fillStyle = gradeGrad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 78px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(stats.grade, 192, 422);
    ctx.textAlign = 'left';

    ctx.fillStyle = T.sub;
    ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SKOR KESEHATAN AKUN', 310, 355);

    ctx.fillStyle = T.title;
    ctx.font = '800 62px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${stats.healthScore} / 100`, 310, 425);

    ctx.fillStyle = T.accent;
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`"${stats.persona}"`, 310, 472);

    // 4. Grid 4 Stat Utama
    const statItems = [
        { label: 'TOTAL PENGIKUT', val: stats.followersCount.toLocaleString('id-ID'), color: T.title },
        { label: 'TOTAL MENGIKUTI', val: stats.followingCount.toLocaleString('id-ID'), color: T.title },
        { label: 'MUTUAL FRIENDS', val: stats.mutualsCount.toLocaleString('id-ID'), color: '#10b981' },
        { label: 'NOT FOLLOWING BACK', val: stats.nfbCount.toLocaleString('id-ID'), color: '#f43f5e' }
    ];

    const boxW = (W - 144 - 28) / 2;
    const boxH = 165;
    statItems.forEach((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const bx = 72 + col * (boxW + 28);
        const by = 550 + row * (boxH + 28);

        drawRoundedRect(ctx, bx, by, boxW, boxH, 28);
        ctx.fillStyle = T.cardBg;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = T.cardBorder;
        ctx.stroke();

        ctx.fillStyle = T.sub;
        ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(item.label, bx + 32, by + 56);

        ctx.fillStyle = item.color;
        ctx.font = '800 58px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(item.val, bx + 32, by + 130);
    });

    // 5. Progress Bar Loyalitas Mutual
    const barBoxY = 930;
    drawRoundedRect(ctx, 72, barBoxY, W - 144, 130, 28);
    ctx.fillStyle = T.cardBg;
    ctx.fill();
    ctx.strokeStyle = T.cardBorder;
    ctx.stroke();

    ctx.fillStyle = T.title;
    ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Tingkat Loyalitas Mutual: ${stats.mutualRate}%`, 108, barBoxY + 48);

    drawRoundedRect(ctx, 108, barBoxY + 70, W - 216, 30, 15);
    ctx.fillStyle = T.barBg;
    ctx.fill();

    const fillW = Math.max(32, ((W - 216) * stats.mutualRate) / 100);
    drawRoundedRect(ctx, 108, barBoxY + 70, fillW, 30, 15);
    ctx.fillStyle = gradeGrad;
    ctx.fill();

    // 6. Highlight Umur Akun IG, OG Follower & Peak Month
    const footBoxY = 1084;
    drawRoundedRect(ctx, 72, footBoxY, W - 144, 186, 28);
    ctx.fillStyle = T.cardBg;
    ctx.fill();
    ctx.strokeStyle = T.cardBorder;
    ctx.stroke();

    ctx.fillStyle = T.sub;
    ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('⏳ Umur Akun IG:', 108, footBoxY + 52);
    ctx.fillStyle = T.title;
    ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(stats.accountAgeText.slice(0, 34), 430, footBoxY + 52);

    ctx.fillStyle = T.sub;
    ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('👑 Pengikut Terlama (OG):', 108, footBoxY + 102);
    ctx.fillStyle = T.title;
    ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(stats.ogText.slice(0, 34), 430, footBoxY + 102);

    ctx.fillStyle = T.sub;
    ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('🔥 Bulan Paling Ramai:', 108, footBoxY + 152);
    ctx.fillStyle = T.accent;
    ctx.font = '700 25px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(stats.peakMonth, 430, footBoxY + 152);

    // 7. Footer Watermark
    ctx.fillStyle = T.sub;
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Dibuat 100% Lokal & Aman Tanpa Login — InstaTrack', W / 2, H - 32);
    ctx.textAlign = 'left';
}
window.renderWrappedCanvas = renderWrappedCanvas;

function downloadWrappedPng() {
    const canvas = document.getElementById('wrappedCanvas');
    if (!canvas) return;
    const rawHandle = (document.getElementById('wrappedUsernameInput')?.value || '').trim().replace(/^@/, '');
    const fileName = rawHandle ? `InstaTrack-Wrapped-${rawHandle}.png` : 'InstaTrack-Wrapped.png';

    const link = document.createElement('a');
    link.download = fileName;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast(`Kartu Wrapped berhasil diunduh (${fileName})!`, 'success');
}
window.downloadWrappedPng = downloadWrappedPng;
