/**
 * Instagram Data Export Parser (v2.1 - Ultra Accurate & Full Raw Inspector)
 * Mendukung:
 * 1. File .ZIP langsung dari Instagram (tanpa perlu ekstrak manual, semua bahasa)
 * 2. Upload Folder langsung (webkitdirectory) maupun Drag & Drop Folder
 * 3. Upload bertahap / penggabungan beberapa file .JSON atau .HTML (Merge Mode)
 * 4. Multi-part followers (followers_1, followers_2, pengikut_1, pengikut_2, dst.)
 * 5. Pelacakan Baris Mentah (Raw Count) vs Akun Aktif vs Akun Nonaktif/Terhapus (Deactivated)
 * 6. Deteksi Otomatis Kesehatan & Kelengkapan Data (Data Health Check)
 */

const RESERVED_IG_PATHS = new Set([
    '_u', 'p', 'reel', 'reels', 'stories', 'explore', 'accounts',
    'about', 'legal', 'privacy', 'help', 'developer', 'directory',
    'tv', 'challenge', 'direct', 'ar', 'blog', 'press', 'api'
]);

const InstagramParser = {
    /**
     * Buat penampung data mentah kosong
     */
    createEmptyRawBuckets() {
        return {
            followers: [],
            following: [],
            pending_sent: [],
            recent_follow_requests: [],
            pending_received: [],
            close_friends: [],
            blocked: [],
            restricted: [],
            recently_unfollowed: [],
            hide_story: [],
            deactivated_followers: 0,
            deactivated_following: 0,
            fileLogs: [],     // File yang berhasil diekstrak
            ignoredFiles: []  // File di dalam ZIP/Folder yang dilewati (untuk transparansi diagnostik)
        };
    },

    /**
     * Perbaiki encoding UTF-8 Instagram (Mojibake \u00f0\u009d... -> Unicode asli)
     */
    decodeInstagramText(str) {
        if (!str || typeof str !== 'string') return '';
        try {
            if (/[\u0080-\u00ff]/.test(str)) {
                return decodeURIComponent(escape(str)).trim();
            }
        } catch (e) {
            // fallback ke string asli jika bukan mojibake
        }
        return str.trim();
    },

    /**
     * Validasi apakah string adalah format username Instagram yang sah
     * Catatan: Akun yang sudah dihapus kadang punya username seperti `__deleted__...` (bisa >30 karakter)
     */
    isValidUsername(str) {
        if (!str || typeof str !== 'string') return false;
        const clean = str.trim().replace(/^@/, '').toLowerCase();
        if (!clean || clean.length > 55) return false;
        if (RESERVED_IG_PATHS.has(clean)) return false;
        return /^[a-z0-9._-]+$/.test(clean);
    },

    /**
     * Bersihkan username
     */
    normalizeUsername(str) {
        if (!str || typeof str !== 'string') return '';
        return str.trim().replace(/^@/, '').toLowerCase();
    },

    /**
     * Ekstrak username dari URL profil Instagram (mendukung /_u/username, query string, trailing slash)
     */
    extractUsernameFromUrl(url) {
        if (!url || typeof url !== 'string') return '';
        try {
            const noQuery = url.split('?')[0].split('#')[0].replace(/\/+$/, '');
            const match = noQuery.match(/instagram\.com\/(?:_u\/)?([^\/]+)$/i);
            if (match && match[1]) {
                const candidate = this.normalizeUsername(decodeURIComponent(match[1]));
                if (this.isValidUsername(candidate)) {
                    return candidate;
                }
            }
            const parts = noQuery.split('/');
            const last = this.normalizeUsername(parts[parts.length - 1]);
            if (this.isValidUsername(last)) {
                return last;
            }
        } catch (e) {
            // ignore
        }
        return '';
    },

    /**
     * Normalisasi satu objek item dari JSON Instagram
     * Mengembalikan { users: [...], emptyOrDeactivatedCount: number }
     */
    parseEntryItems(item, sourceFileName = '') {
        if (!item || typeof item !== 'object') {
            return { users: [], emptyCount: 0 };
        }

        const users = [];
        let emptyCount = 0;

        // Format Baru Instagram (2025-2026): `label_values` (digunakan pada pending_follow_requests.json,
        // recently_unfollowed_profiles.json, blocked_profiles.json, hide_story_from.json, recent_follow_requests.json)
        if (Array.isArray(item.label_values) && item.label_values.length > 0) {
            let username = '';
            let fullName = '';
            let href = '';
            const timestamp = Number(item.timestamp) || 0;

            for (const lv of item.label_values) {
                if (!lv || typeof lv !== 'object') continue;
                const label = (lv.label || '').toLowerCase().trim();
                const rawVal = typeof lv.value === 'string' ? lv.value.trim() : '';
                if (!rawVal) continue;

                if (
                    label === 'nama pengguna' ||
                    label === 'username' ||
                    label === 'user name' ||
                    label === 'pengguna'
                ) {
                    const candidate = this.normalizeUsername(rawVal);
                    if (this.isValidUsername(candidate)) {
                        username = candidate;
                    }
                } else if (label === 'nama' || label === 'name' || label === 'full name' || label === 'nama lengkap') {
                    fullName = this.decodeInstagramText(rawVal);
                } else if (label === 'url' || label === 'link' || label === 'tautan') {
                    href = rawVal;
                }
            }

            const hrefUsername = href ? this.extractUsernameFromUrl(href) : '';
            if (!username && hrefUsername) {
                username = hrefUsername;
            }

            // Fallback: jika label menggunakan bahasa lain, cari item label_values yang cocok dengan format username
            if (!username) {
                for (const lv of item.label_values) {
                    const label = (lv?.label || '').toLowerCase().trim();
                    if (label === 'nama' || label === 'name' || label === 'url') continue;
                    const candidate = this.normalizeUsername(lv?.value || '');
                    if (this.isValidUsername(candidate)) {
                        username = candidate;
                        break;
                    }
                }
            }

            if (username && this.isValidUsername(username)) {
                users.push({
                    username,
                    fullName: fullName && fullName !== username ? fullName : '',
                    altUsername: hrefUsername && hrefUsername !== username ? hrefUsername : '',
                    isDeletedAccount: username.startsWith('__deleted__'),
                    href: `https://www.instagram.com/${username}`,
                    timestamp,
                    sourceFile: sourceFileName
                });
            } else {
                emptyCount++;
            }

            return { users, emptyCount };
        }

        const stringList = Array.isArray(item.string_list_data) && item.string_list_data.length > 0
            ? item.string_list_data
            : [null];

        for (const stringData of stringList) {
            let username = '';
            let href = '';
            let timestamp = 0;

            if (stringData && typeof stringData === 'object') {
                if (stringData.href && typeof stringData.href === 'string') {
                    href = stringData.href.trim();
                }
                if (stringData.timestamp !== undefined && stringData.timestamp !== null) {
                    timestamp = Number(stringData.timestamp) || 0;
                }
                if (stringData.value && typeof stringData.value === 'string') {
                    const candidate = this.normalizeUsername(stringData.value);
                    if (this.isValidUsername(candidate)) {
                        username = candidate;
                    }
                }
            }

            // Pada format terbaru Instagram (2024-2026), following.json & blocked_profiles.json
            // meletakkan username di `item.title` sementara `string_list_data[0].value` kosong
            if (!username && item.title && typeof item.title === 'string') {
                const titleCandidate = this.normalizeUsername(item.title);
                if (this.isValidUsername(titleCandidate)) {
                    username = titleCandidate;
                }
            }

            // Ekstrak juga username dari href sebagai pencocok cadangan (jika value/title berbeda dengan URL)
            const hrefUsername = href ? this.extractUsernameFromUrl(href) : '';
            if (!username && hrefUsername) {
                username = hrefUsername;
            }

            // Fallback properti langsung
            if (!username && item.username && typeof item.username === 'string') {
                const directCandidate = this.normalizeUsername(item.username);
                if (this.isValidUsername(directCandidate)) {
                    username = directCandidate;
                }
            }
            if (!username && item.value && typeof item.value === 'string') {
                const valCandidate = this.normalizeUsername(item.value);
                if (this.isValidUsername(valCandidate)) {
                    username = valCandidate;
                }
            }

            if (!timestamp && item.timestamp) {
                timestamp = Number(item.timestamp) || 0;
            }

            if (username && this.isValidUsername(username)) {
                users.push({
                    username,
                    fullName: '',
                    altUsername: hrefUsername && hrefUsername !== username ? hrefUsername : '',
                    isDeletedAccount: username.startsWith('__deleted__'),
                    href: `https://www.instagram.com/${username}`,
                    timestamp,
                    sourceFile: sourceFileName
                });
            } else if (stringData || item.title !== undefined || item.timestamp !== undefined) {
                // Entri ada di JSON Instagram tetapi username kosong (biasanya akun sudah dihapus/deactivated)
                emptyCount++;
            }
        }

        return { users, emptyCount };
    },

    /**
     * Ekstrak daftar akun secara rekursif dari struktur JSON Instagram apa pun
     */
    extractUsersFromJson(jsonData, sourceFileName = '') {
        let rawList = [];

        if (Array.isArray(jsonData)) {
            rawList = jsonData;
        } else if (jsonData && typeof jsonData === 'object') {
            for (const key of Object.keys(jsonData)) {
                const val = jsonData[key];
                if (Array.isArray(val)) {
                    rawList = rawList.concat(val);
                }
            }
        }

        const users = [];
        let emptyOrDeactivated = 0;

        for (const item of rawList) {
            const { users: parsedUsers, emptyCount } = this.parseEntryItems(item, sourceFileName);
            if (parsedUsers.length > 0) {
                users.push(...parsedUsers);
            }
            emptyOrDeactivated += emptyCount;
        }

        return {
            users,
            rawTotal: rawList.length,
            emptyOrDeactivated
        };
    },

    /**
     * Konversi teks tanggal dari file HTML Instagram (Indonesia / Inggris) ke Unix Timestamp
     */
    parseInstagramHtmlDate(text) {
        if (!text || typeof text !== 'string') return 0;
        let clean = text.trim();
        if (!clean) return 0;

        const idMonths = {
            'januari': 'January', 'februari': 'February', 'maret': 'March',
            'april': 'April', 'mei': 'May', 'juni': 'June', 'juli': 'July',
            'agustus': 'August', 'september': 'September', 'oktober': 'October',
            'november': 'November', 'desember': 'December',
            'agu': 'Aug', 'okt': 'Oct', 'des': 'Dec'
        };

        for (const [idM, enM] of Object.entries(idMonths)) {
            const regex = new RegExp(`\\b${idM}\\b`, 'gi');
            clean = clean.replace(regex, enM);
        }

        const parsed = Date.parse(clean);
        if (!isNaN(parsed) && parsed > 946684800000) {
            return Math.floor(parsed / 1000);
        }
        return 0;
    },

    /**
     * Parser mendalam untuk file HTML export Instagram (followers_1.html, following.html, dll.)
     */
    extractUsersFromHtml(htmlString, sourceFileName = '') {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlString, 'text/html');
        const links = doc.querySelectorAll('a[href*="instagram.com"]');
        const users = [];
        let emptyOrDeactivated = 0;

        links.forEach(a => {
            const href = a.getAttribute('href') || '';
            let username = this.extractUsernameFromUrl(href);

            if (!username) {
                const textCandidate = this.normalizeUsername(a.textContent || '');
                if (this.isValidUsername(textCandidate)) {
                    username = textCandidate;
                }
            }

            const cardBox = a.closest('.uiBoxWhite, ._a6-g, div');
            if (!username && cardBox) {
                const h2 = cardBox.querySelector('h2');
                if (h2) {
                    const h2Candidate = this.normalizeUsername(h2.textContent || '');
                    if (this.isValidUsername(h2Candidate)) {
                        username = h2Candidate;
                    }
                }
            }

            if (!username || !this.isValidUsername(username)) {
                emptyOrDeactivated++;
                return;
            }

            let timestamp = 0;
            const parentDiv = a.parentElement;
            if (parentDiv && parentDiv.nextElementSibling) {
                timestamp = this.parseInstagramHtmlDate(parentDiv.nextElementSibling.textContent);
            }
            if (!timestamp && parentDiv && parentDiv.parentElement) {
                const divs = parentDiv.parentElement.querySelectorAll('div');
                for (const d of divs) {
                    if (d !== parentDiv && !d.querySelector('a')) {
                        const ts = this.parseInstagramHtmlDate(d.textContent);
                        if (ts > 0) {
                            timestamp = ts;
                            break;
                        }
                    }
                }
            }

            users.push({
                username,
                href: `https://www.instagram.com/${username}`,
                timestamp,
                sourceFile: sourceFileName
            });
        });

        return {
            users,
            rawTotal: links.length,
            emptyOrDeactivated
        };
    },

    /**
     * Deteksi kategori file secara cerdas berdasarkan struktur key JSON maupun nama file.
     * Perbaikan v2.1: Tidak lagi gagal ketika nama file menggunakan underscore seperti `pengikut_1.json`
     * dan tidak salah membaca `following_hashtags.json` sebagai `following`.
     */
    classifyFile(filePath, jsonContent = null) {
        const lower = filePath.toLowerCase().replace(/\\/g, '/');
        const baseName = lower.split('/').pop() || '';

        // 1. Abaikan file yang PASTI bukan daftar relasi akun (misal hashtags, synced contacts, navigation)
        if (
            baseName === 'start_here.html' ||
            baseName === 'index.html' ||
            baseName.includes('hashtag') ||
            baseName.includes('tagar') ||
            baseName.includes('removed_suggestions') ||
            baseName.includes('dismissed_suggested') ||
            baseName.includes('synced_contacts') ||
            lower.includes('ads_and_topics') ||
            lower.includes('logged_information') ||
            lower.includes('personal_information') ||
            lower.includes('security_and_login') ||
            lower.includes('threads')
        ) {
            return null;
        }

        // 2. Cek berdasarkan properti kunci di dalam JSON (Paling Akurat)
        if (jsonContent && typeof jsonContent === 'object' && !Array.isArray(jsonContent)) {
            if ('relationships_following' in jsonContent) return 'following';
            if ('relationships_followers' in jsonContent) return 'followers';
            if ('relationships_follow_requests_sent' in jsonContent) return 'pending_sent';
            if ('relationships_permanent_follow_requests' in jsonContent) return 'recent_follow_requests';
            if ('relationships_follow_requests_received' in jsonContent) return 'pending_received';
            if ('relationships_close_friends' in jsonContent) return 'close_friends';
            if ('relationships_blocked_users' in jsonContent) return 'blocked';
            if ('relationships_restricted_users' in jsonContent) return 'restricted';
            if ('relationships_unfollowed_users' in jsonContent) return 'recently_unfollowed';
            if ('relationships_hide_stories_from' in jsonContent) return 'hide_story';
            if ('relationships_following_hashtags' in jsonContent) return null;
        }

        // 3. Cek berdasarkan nama file (tanpa bug word-boundary `_`)
        if (baseName.includes('recently_unfollowed') || baseName.includes('unfollowed_users') || baseName.includes('baru_di-unfollow')) {
            return 'recently_unfollowed';
        }
        if (baseName.includes('requests_you\'ve_received') || baseName.includes('requests_received') || baseName.includes('permintaan_masuk')) {
            return 'pending_received';
        }
        if (baseName.includes('recent_follow_requests')) {
            return 'recent_follow_requests';
        }
        if (baseName.includes('pending_follow') || baseName.includes('follow_requests_sent')) {
            return 'pending_sent';
        }
        if (baseName.includes('close_friends') || baseName.includes('teman_dekat')) {
            return 'close_friends';
        }
        if (baseName.includes('blocked_profiles') || baseName.includes('blocked_accounts') || baseName.includes('blocked_users') || baseName.includes('diblokir')) {
            return 'blocked';
        }
        if (baseName.includes('restricted_profiles') || baseName.includes('restricted_accounts') || baseName.includes('restricted_users') || baseName.includes('dibatasi')) {
            return 'restricted';
        }
        if (baseName.includes('hide_story') || baseName.includes('sembunyikan_cerita')) {
            return 'hide_story';
        }

        // Bersihkan kata `followers_and_following` dari nama file jika ada
        const cleanBase = baseName.replace(/followers_and_following/g, '');

        // Deteksi file followers (followers_1.json, followers.html, pengikut_1.json, followers (1).json, dll.)
        if (/(^|[^a-z])(followers|pengikut)([^a-z]|$)/.test(cleanBase)) {
            return 'followers';
        }

        // Deteksi file following (following.json, following_1.html, mengikuti.json, diikuti.json, dll.)
        if (/(^|[^a-z])(following|mengikuti|diikuti)([^a-z]|$)/.test(cleanBase)) {
            return 'following';
        }

        // 4. Fallback cerdas jika file JSON berupa Array langsung di dalam folder followers_and_following
        if (Array.isArray(jsonContent) && jsonContent.length > 0 && lower.includes('followers_and_following')) {
            const firstItem = jsonContent[0];
            if (firstItem && (Array.isArray(firstItem.string_list_data) || firstItem.title)) {
                const firstHref = firstItem?.string_list_data?.[0]?.href || '';
                if (firstHref.includes('/_u/') || (firstItem.title && !firstItem?.string_list_data?.[0]?.value)) {
                    return 'following';
                }
                return 'followers';
            }
        }

        return null;
    },

    /**
     * Hapus duplikat username dalam satu kategori (pertahankan yang punya timestamp valid)
     */
    deduplicateUsers(userList) {
        const map = new Map();
        for (const u of userList) {
            if (!u || !u.username) continue;
            if (!map.has(u.username)) {
                map.set(u.username, u);
            } else {
                const existing = map.get(u.username);
                if (!existing.timestamp && u.timestamp) {
                    map.set(u.username, { ...existing, ...u });
                } else if (!existing.fullName && u.fullName) {
                    existing.fullName = u.fullName;
                }
            }
        }
        return Array.from(map.values());
    },

    /**
     * Proses kumpulan file dan gabungkan ke dalam existingBuckets (jika mode tambah file)
     */
    async processUploadedFiles(fileList, existingBuckets = null, onProgress = null) {
        const rawBuckets = existingBuckets ? {
            followers: [...(existingBuckets.followers || [])],
            following: [...(existingBuckets.following || [])],
            pending_sent: [...(existingBuckets.pending_sent || [])],
            recent_follow_requests: [...(existingBuckets.recent_follow_requests || [])],
            pending_received: [...(existingBuckets.pending_received || [])],
            close_friends: [...(existingBuckets.close_friends || [])],
            blocked: [...(existingBuckets.blocked || [])],
            restricted: [...(existingBuckets.restricted || [])],
            recently_unfollowed: [...(existingBuckets.recently_unfollowed || [])],
            hide_story: [...(existingBuckets.hide_story || [])],
            deactivated_followers: existingBuckets.deactivated_followers || 0,
            deactivated_following: existingBuckets.deactivated_following || 0,
            fileLogs: [...(existingBuckets.fileLogs || [])],
            ignoredFiles: [...(existingBuckets.ignoredFiles || [])]
        } : this.createEmptyRawBuckets();

        const filesArray = Array.from(fileList);

        const recordExtracted = (shortName, category, extractionResult) => {
            const { users, rawTotal, emptyOrDeactivated } = extractionResult;
            if (rawBuckets[category]) {
                rawBuckets[category].push(...users);
            }
            if (category === 'followers') {
                rawBuckets.deactivated_followers += emptyOrDeactivated;
            } else if (category === 'following') {
                rawBuckets.deactivated_following += emptyOrDeactivated;
            }

            // Cari rentang tanggal di file ini
            const timestamps = users.map(u => u.timestamp).filter(t => t > 0);
            const minTs = timestamps.length > 0 ? Math.min(...timestamps) : 0;
            const maxTs = timestamps.length > 0 ? Math.max(...timestamps) : 0;

            rawBuckets.fileLogs.push({
                name: shortName,
                category,
                rawTotal,
                count: users.length,
                emptyOrDeactivated,
                minTs,
                maxTs
            });
        };

        for (let i = 0; i < filesArray.length; i++) {
            const file = filesArray[i];
            const relativeOrName = file.webkitRelativePath || file.name;
            const lowerName = relativeOrName.toLowerCase();

            if (onProgress) {
                onProgress(`Memeriksa ${file.name} (${i + 1}/${filesArray.length})...`);
            }

            if (lowerName.endsWith('.zip')) {
                if (typeof JSZip === 'undefined') {
                    throw new Error('Library JSZip belum dimuat. Pastikan koneksi internet aktif.');
                }
                const zip = await JSZip.loadAsync(file);
                const zipEntries = Object.keys(zip.files);

                for (const relativePath of zipEntries) {
                    const zipEntry = zip.files[relativePath];
                    if (zipEntry.dir) continue;

                    const lowerPath = relativePath.toLowerCase();
                    if (!lowerPath.endsWith('.json') && !lowerPath.endsWith('.html') && !lowerPath.endsWith('.htm')) continue;
                    if (lowerPath.includes('__macosx') || lowerPath.split('/').pop().startsWith('._')) continue;

                    const shortName = relativePath.split('/').pop();
                    const quickCategory = this.classifyFile(relativePath);
                    const isInsideConnections = lowerPath.includes('followers_and_following') || lowerPath.includes('connections');

                    if (lowerPath.endsWith('.json')) {
                        if (!quickCategory && !isInsideConnections && zipEntries.length > 40) continue;
                        try {
                            const content = await zipEntry.async('string');
                            const parsedJson = JSON.parse(content);
                            const category = this.classifyFile(relativePath, parsedJson);
                            if (category && rawBuckets[category]) {
                                const extraction = this.extractUsersFromJson(parsedJson, shortName);
                                if (extraction.users.length > 0 || extraction.rawTotal > 0) {
                                    recordExtracted(shortName, category, extraction);
                                }
                            } else if (isInsideConnections) {
                                rawBuckets.ignoredFiles.push(shortName);
                            }
                        } catch (e) {
                            console.warn('Gagal parse JSON di dalam ZIP:', relativePath, e);
                        }
                    } else if (lowerPath.endsWith('.html') || lowerPath.endsWith('.htm')) {
                        if (!quickCategory && !isInsideConnections) continue;
                        try {
                            const content = await zipEntry.async('string');
                            let category = quickCategory;
                            if (!category && isInsideConnections) {
                                const lowerHtml = content.slice(0, 2500).toLowerCase();
                                if (lowerHtml.includes('>following<') || lowerHtml.includes('>mengikuti<') || lowerHtml.includes('/_u/')) {
                                    category = 'following';
                                } else if (lowerHtml.includes('>followers<') || lowerHtml.includes('>pengikut<')) {
                                    category = 'followers';
                                }
                            }
                            if (category && rawBuckets[category]) {
                                const extraction = this.extractUsersFromHtml(content, shortName);
                                if (extraction.users.length > 0) {
                                    recordExtracted(shortName, category, extraction);
                                }
                            } else if (isInsideConnections) {
                                rawBuckets.ignoredFiles.push(shortName);
                            }
                        } catch (e) {
                            console.warn('Gagal parse HTML di dalam ZIP:', relativePath, e);
                        }
                    }
                }
            } else if (lowerName.endsWith('.json')) {
                try {
                    const content = await file.text();
                    const parsedJson = JSON.parse(content);
                    let category = this.classifyFile(relativeOrName, parsedJson);

                    if (!category && Array.isArray(parsedJson) && parsedJson.length > 0) {
                        const firstItem = parsedJson[0];
                        const firstHref = firstItem?.string_list_data?.[0]?.href || '';
                        if (firstHref.includes('/_u/') || (firstItem.title && !firstItem?.string_list_data?.[0]?.value)) {
                            category = 'following';
                        } else {
                            category = 'followers';
                        }
                    }

                    if (category && rawBuckets[category]) {
                        const extraction = this.extractUsersFromJson(parsedJson, file.name);
                        recordExtracted(file.name, category, extraction);
                    } else {
                        rawBuckets.ignoredFiles.push(file.name);
                    }
                } catch (e) {
                    console.warn('Gagal membaca file JSON:', file.name, e);
                }
            } else if (lowerName.endsWith('.html') || lowerName.endsWith('.htm')) {
                let category = this.classifyFile(relativeOrName);
                const content = await file.text();

                if (!category) {
                    const lowerHtml = content.slice(0, 2500).toLowerCase();
                    if (lowerHtml.includes('>following<') || lowerHtml.includes('>mengikuti<') || lowerHtml.includes('/_u/')) {
                        category = 'following';
                    } else if (lowerHtml.includes('>followers<') || lowerHtml.includes('>pengikut<')) {
                        category = 'followers';
                    }
                }

                if (category && rawBuckets[category]) {
                    const extraction = this.extractUsersFromHtml(content, file.name);
                    if (extraction.users.length > 0) {
                        recordExtracted(file.name, category, extraction);
                    }
                } else {
                    rawBuckets.ignoredFiles.push(file.name);
                }
            }
        }

        const followers = this.deduplicateUsers(rawBuckets.followers);
        const following = this.deduplicateUsers(rawBuckets.following);
        const pendingRequests = this.deduplicateUsers(rawBuckets.pending_sent);
        const receivedRequests = this.deduplicateUsers(rawBuckets.pending_received);
        const closeFriends = this.deduplicateUsers(rawBuckets.close_friends);
        const blockedUsers = this.deduplicateUsers([...rawBuckets.blocked, ...rawBuckets.restricted]);
        const recentlyUnfollowed = this.deduplicateUsers(rawBuckets.recently_unfollowed);
        const hideStoryUsers = this.deduplicateUsers(rawBuckets.hide_story);

        if (
            followers.length === 0 &&
            following.length === 0 &&
            pendingRequests.length === 0 &&
            closeFriends.length === 0 &&
            blockedUsers.length === 0
        ) {
            throw new Error(
                'Tidak ditemukan data Followers maupun Following di file yang Anda pilih. Pastikan Anda mengunggah file .ZIP asli dari Instagram, memilih folder followers_and_following, atau memilih file followers_1.json & following.json.'
            );
        }

        return this.buildAnalysisResult({
            followers,
            following,
            pendingRequests,
            receivedRequests,
            closeFriends,
            blockedUsers,
            recentlyUnfollowed,
            hideStoryUsers,
            filesProcessed: rawBuckets.fileLogs.length,
            rawBuckets
        });
    },

    /**
     * Hitung seluruh relasi & jalankan pemeriksaan kualitas data (Diagnostics)
     */
    buildAnalysisResult({
        followers = [],
        following = [],
        pendingRequests = [],
        receivedRequests = [],
        closeFriends = [],
        blockedUsers = [],
        recentlyUnfollowed = [],
        hideStoryUsers = [],
        filesProcessed = 1,
        rawBuckets = null
    }) {
        const followerSet = new Set();
        followers.forEach(u => {
            followerSet.add(u.username);
            if (u.altUsername) followerSet.add(u.altUsername);
        });

        const followingSet = new Set();
        following.forEach(u => {
            followingSet.add(u.username);
            if (u.altUsername) followingSet.add(u.altUsername);
        });

        // 1. Tidak Follback (Sembunyikan akun yang sudah terhapus/nonaktif permanen __deleted__...)
        const notFollowingBack = following.filter(
            u => !u.isDeletedAccount &&
                 !u.username.startsWith('__deleted__') &&
                 !followerSet.has(u.username) &&
                 (!u.altUsername || !followerSet.has(u.altUsername))
        );

        // 2. Fans / Belum Anda Follback (Mereka follow Anda, tapi Anda belum follow balik)
        const fans = followers.filter(
            u => !followingSet.has(u.username) && (!u.altUsername || !followingSet.has(u.altUsername))
        );

        // 3. Mutual Friends (Saling follow)
        const mutuals = following.filter(
            u => followerSet.has(u.username) || (u.altUsername && followerSet.has(u.altUsername))
        );

        // Pastikan daftar Pending Follow Requests hanya menampilkan yang belum masuk ke Following
        const filteredPendingRequests = pendingRequests.filter(
            u => !followingSet.has(u.username) && (!u.altUsername || !followingSet.has(u.altUsername))
        );

        // 4. First / Oldest Followers (Diurutkan dari timestamp paling lama)
        const followersWithTime = followers.filter(u => u.timestamp > 0);
        const oldestFollowers = [...followersWithTime].sort((a, b) => a.timestamp - b.timestamp);

        // 5. Analisis Diagnostik Kelengkapan File
        const diagnostics = this.analyzeDiagnostics({
            followers,
            following,
            notFollowingBack,
            rawBuckets
        });

        return {
            followers,
            following,
            notFollowingBack,
            fans,
            mutuals,
            pendingRequests: filteredPendingRequests,
            receivedRequests,
            closeFriends,
            blockedUsers,
            recentlyUnfollowed,
            hideStoryUsers,
            oldestFollowers,
            filesProcessed,
            rawBuckets: rawBuckets || this.createEmptyRawBuckets(),
            diagnostics
        };
    },

    /**
     * Deteksi cerdas apabila ada file yang kurang atau rentang tanggal dari Instagram tidak "Sepanjang Waktu"
     */
    analyzeDiagnostics({ followers, following, notFollowingBack = [], rawBuckets }) {
        const warnings = [];
        const fileLogs = rawBuckets?.fileLogs || [];

        const hasFollowers = followers.length > 0;
        const hasFollowing = following.length > 0;

        if (!hasFollowers && hasFollowing) {
            warnings.push({
                level: 'critical',
                title: 'File Followers (followers_1.json / .html) Belum Diunggah!',
                message: 'Anda baru mengunggah daftar Following. Tanpa daftar Followers, semua akun yang Anda ikuti akan dianggap "Tidak Follback". Klik tombol "+ Tambah File" di atas lalu pilih file followers_1.json.'
            });
        } else if (hasFollowers && !hasFollowing) {
            warnings.push({
                level: 'critical',
                title: 'File Following (following.json / .html) Belum Diunggah!',
                message: 'Anda baru mengunggah daftar Followers. Untuk mendeteksi siapa yang Tidak Follback, klik tombol "+ Tambah File" di atas lalu pilih file following.json.'
            });
        }

        // Cek apakah user punya tepat kelipatan ~1000 followers di followers_1.json tetapi belum upload followers_2.json
        const followerFiles = fileLogs.filter(f => f.category === 'followers');
        if (followerFiles.length === 1 && followers.length >= 990 && followers.length <= 1010) {
            warnings.push({
                level: 'warning',
                title: 'Kemungkinan Ada File followers_2.json yang Belum Diunggah',
                message: `Jumlah followers di ${followerFiles[0].name} mencapai ${followers.length} akun (batas 1.000 akun per file dari Instagram). Cek folder Anda, jika ada file followers_2.json dst., klik "+ Tambah File" agar semua followers terbaca.`
            });
        }

        // Cek rentang tanggal pada masing-masing kategori (Followers vs Following)
        const followerTimestamps = followers.map(u => u.timestamp).filter(t => t > 0);
        const followingTimestamps = following.map(u => u.timestamp).filter(t => t > 0);
        const allTimestamps = [...followerTimestamps, ...followingTimestamps];

        let earliestTimestamp = allTimestamps.length > 0 ? Math.min(...allTimestamps) : 0;
        let latestTimestamp = allTimestamps.length > 0 ? Math.max(...allTimestamps) : 0;

        const minFollowerTs = followerTimestamps.length > 0 ? Math.min(...followerTimestamps) : 0;
        const maxFollowerTs = followerTimestamps.length > 0 ? Math.max(...followerTimestamps) : 0;
        const minFollowingTs = followingTimestamps.length > 0 ? Math.min(...followingTimestamps) : 0;
        const maxFollowingTs = followingTimestamps.length > 0 ? Math.max(...followingTimestamps) : 0;

        if (minFollowerTs > 0 && maxFollowerTs > 0) {
            const spanDays = (maxFollowerTs - minFollowerTs) / 86400;
            const nowSec = Math.floor(Date.now() / 1000);
            const ageFromNowDays = (nowSec - minFollowerTs) / 86400;

            // Jika seluruh data di dalam file followers_1.json berumur <= 370 hari (sekitar 1 tahun terakhir)
            if (spanDays <= 370 || ageFromNowDays <= 375) {
                const earliestDateStr = new Date(minFollowerTs * 1000).toLocaleDateString('id-ID', {
                    day: 'numeric', month: 'long', year: 'numeric'
                });
                warnings.push({
                    level: 'warning',
                    title: `Penyebab Data Tidak Sama dengan Profil IG: Rentang Tanggal File Hanya Mulai ${earliestDateStr}`,
                    message: `Di dalam file yang Anda unduh dari Instagram, data tertua hanya tercatat mulai ${earliestDateStr} (~1 tahun terakhir). Saat mengunduh data di Instagram, pilihan bawaan (default) Instagram adalah "Tahun Lalu (Last Year)". Jika akun IG Anda dibuat sebelum ${earliestDateStr}, ulangi unduh di Instagram dan pastikan memilih Rentang Tanggal: "Sepanjang Waktu (All Time)".`
                });
            }
        }

        const totalRawFollowers = followerFiles.reduce((acc, f) => acc + (f.rawTotal || f.count), 0);
        const followingFiles = fileLogs.filter(f => f.category === 'following');
        const totalRawFollowing = followingFiles.reduce((acc, f) => acc + (f.rawTotal || f.count), 0);

        return {
            isComplete: hasFollowers && hasFollowing && warnings.filter(w => w.level === 'critical').length === 0,
            warnings,
            fileLogs,
            ignoredFiles: rawBuckets?.ignoredFiles || [],
            earliestTimestamp,
            latestTimestamp,
            minFollowerTs,
            maxFollowerTs,
            minFollowingTs,
            maxFollowingTs,
            totalRawFollowers,
            totalRawFollowing,
            deactivatedFollowers: rawBuckets?.deactivated_followers || 0,
            deactivatedFollowing: rawBuckets?.deactivated_following || 0
        };
    }
};

window.InstagramParser = InstagramParser;
