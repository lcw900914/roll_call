/**
 * Smart Roll Call System - Logic Module
 * Final Modular Edition: Refined Import, Serial Numbers, and Management.
 */

const AppState = {
    currentUser: null,
    classesCache: [],
    currentClassId: null,
    studentsCache: [],
    rollCall: {
        active: false,
        index: -1,
        records: []
    }
};

// --- AUTH MODULE ---
const Auth = {
    async checkStatus() {
        try {
            const res = await fetch('/auth/status');
            const data = await res.json();
            if (data.authenticated) {
                AppState.currentUser = data.user;
                UI.hideLogin();
                UI.showDashboard();
                UI.updateUserInfo();
                DataService.loadClasses();
                Auth.checkPasswordRequirement();
            } else {
                UI.showLogin();
            }
        } catch (e) {
            UI.showLogin();
            console.error("Auth status check failed", e);
        }
    },

    openProfile() {
        if (!AppState.currentUser) return;
        document.getElementById('prof-username').innerText = AppState.currentUser.username;
        document.getElementById('prof-role').innerText = AppState.currentUser.role_display;
        UI.openModal('profileModal');
        DataService.loadPersonalAttendance('prof-records-container');
    },

    async changePasswordFromProfile() {
        const newPwd = document.getElementById('prof-new-password').value;
        if (!newPwd) return alert('請輸入新密碼');
        try {
            const res = await fetch('/auth/change_password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ new_password: newPwd })
            });
            const data = await res.json();
            alert(data.message);
            if (data.success) {
                document.getElementById('prof-new-password').value = '';
            }
        } catch (e) { alert("變更失敗"); }
    },

    async login() {
        const username = document.getElementById('login-username').value;
        const pwd = document.getElementById('login-password').value;
        if (!username || !pwd) return alert("請輸入帳號與密碼");

        try {
            const res = await fetch('/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password: pwd })
            });
            const data = await res.json();
            if (data.success) {
                AppState.currentUser = data.user;
                UI.hideLogin();
                UI.showDashboard();
                UI.updateUserInfo();
                DataService.loadClasses();
                Auth.checkPasswordRequirement();
            } else {
                document.getElementById('login-error').innerText = data.message;
            }
        } catch (e) { alert("登入連線失敗"); }
    },

    async logout() {
        await fetch('/auth/logout', { method: 'POST' });
        window.location.reload();
    },

    checkPasswordRequirement() {
        if (AppState.currentUser && AppState.currentUser.must_change_password) {
            UI.openModal('passwordModal');
            const cancelBtn = document.getElementById('pwd-cancel-btn');
            if (cancelBtn) cancelBtn.style.display = 'none';
        }
    },

    async changePassword() {
        const newPwd = document.getElementById('new-password').value;
        if (!newPwd) return alert('請輸入新密碼');
        try {
            const res = await fetch('/auth/change_password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ new_password: newPwd })
            });
            const data = await res.json();
            alert(data.message);
            if (data.success) {
                UI.closeModal('passwordModal');
                AppState.currentUser.must_change_password = false;
            }
        } catch (e) { alert("變更失敗"); }
    }
};

// --- DATA SERVICE ---
const DataService = {
    async loadClasses() {
        const res = await fetch('/api/classes');
        AppState.classesCache = await res.json();
        UI.renderClassCards(AppState.classesCache);
        UI.populateSelects(AppState.classesCache);
    },

    async preloadCombinedClass() {
        AppState.currentClassId = 'ALL';
        document.getElementById('current-class-title').innerText = "跨班級聯合點名 (Combined Roll Call)";
        document.getElementById('student-list-container').style.display = 'block';
        document.getElementById('start-rc-btn-action').style.display = 'inline-block';

        let allStudents = [];
        for (const c of AppState.classesCache) {
            const res = await fetch(`/api/students/${c.id}`);
            const students = await res.json();
            allStudents = allStudents.concat(students);
        }

        // Sort by Student Number (global) or just keep class order
        allStudents.sort((a, b) => {
            // Try to parse numbers, handling legacy cases
            const na = parseInt(a.number) || 0;
            const nb = parseInt(b.number) || 0;
            return na - nb;
        });

        AppState.studentsCache = allStudents;
        UI.renderStudentGrid(AppState.studentsCache);
        await RollCall.preloadAudio(AppState.studentsCache);
    },

    async preloadClass(classId, className) {
        AppState.currentClassId = classId;
        document.getElementById('current-class-title').innerText = className;
        document.getElementById('student-list-container').style.display = 'block';

        if (AppState.currentUser && (AppState.currentUser.role === 'TEACHER' || AppState.currentUser.role === 'TA')) {
            document.getElementById('start-rc-btn-action').style.display = 'inline-block';
        } else {
            document.getElementById('start-rc-btn-action').style.display = 'none';
        }

        const res = await fetch(`/api/students/${classId}`);
        AppState.studentsCache = await res.json();
        UI.renderStudentGrid(AppState.studentsCache);
        await RollCall.preloadAudio(AppState.studentsCache);
    },

    async loadPersonalAttendance(targetId = 'prof-records-container') {
        const container = document.getElementById(targetId);
        if (!container) return;
        container.innerHTML = '<p style="color:var(--text-secondary)">載入中...</p>';
        try {
            const res = await fetch('/api/attendance/personal');
            const records = await res.json();
            if (records.length === 0) {
                container.innerHTML = '<p>尚無個人點名紀錄</p>';
                return;
            }
            let html = '<table><thead><tr><th>日期</th><th>班級</th><th>狀態</th></tr></thead><tbody>';
            records.forEach(r => {
                const color = r.status === 'ABSENT' ? 'var(--error)' : 'var(--success)';
                const statusText = r.status === 'PRESENT' ? '出席' : (r.status === 'ABSENT' ? '缺席' : r.status);
                html += `<tr><td>${r.date}</td><td>${r.class_name}</td><td style="color:${color}">${statusText}</td></tr>`;
            });
            html += '</tbody></table>';
            container.innerHTML = html;
        } catch (e) { container.innerHTML = '載入紀錄失敗'; }
    },

    async resetStudentPassword(studentId) {
        if (!confirm("確定要重置密碼為預設學號？")) return;
        const res = await fetch('/auth/reset_password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: studentId })
        });
        const data = await res.json();
        alert(data.message);
    },

    async loadStudentsForSettings() {
        const classId = document.getElementById('setting-class-select').value;
        const container = document.getElementById('setting-student-list');
        if (!classId) return container.innerHTML = '';

        const res = await fetch(`/api/students/${classId}`);
        const students = await res.json();
        container.innerHTML = '';
        students.forEach(s => {
            const div = document.createElement('div');
            div.style.padding = '8px';
            div.style.borderBottom = '1px solid #333';
            div.innerHTML = `
                <input type="checkbox" ${s.is_ta ? 'checked' : ''} onchange="DataService.toggleTA(${s.id}, this.checked)">
                <span style="margin-left:10px">${s.name} (${s.number}號)</span>
            `;
            container.appendChild(div);
        });
    },

    async toggleTA(studentId, isTA) {
        const res = await fetch('/api/users/set_ta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: studentId, is_ta: isTA })
        });
        const data = await res.json();
        console.log("TA update:", data.message);
    },

    async submitImport() {
        const fileInput = document.getElementById('excel-file');
        if (fileInput.files.length === 0) return alert("請選擇檔案");

        const sn = prompt("請輸入該班級之序號 (用於存檔與產出預設帳號，建議兩位數如 01, 02):");
        if (sn === null) return;
        if (!sn) return alert("必須輸入序號");

        const formData = new FormData();
        formData.append('file', fileInput.files[0]);
        formData.append('serial_number', sn);

        const res = await fetch('/api/import', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) {
            UI.closeModal('importModal');
            DataService.loadClasses();
        }
    }
};

// --- ROLL CALL ENGINE ---
const RollCall = {
    activate() {
        if (!AppState.currentClassId || AppState.studentsCache.length === 0) return alert("請先選擇班級");

        AppState.rollCall.active = true;
        AppState.rollCall.index = -1;
        AppState.rollCall.records = AppState.studentsCache.map(s => ({
            student_id: s.id, status: 'PRESENT', name: s.name, audio: s.audio_url
        }));

        UI.resetAllCardStyles();

        document.removeEventListener('keydown', RollCall.handleKeys);
        document.addEventListener('keydown', RollCall.handleKeys);

        alert("點名模式已啟動！\n\n方向鍵 ➡️ 下一位 (出席)\n方向鍵 ⬅️ 上一位\n空白鍵 [Space] ❌ 標記缺席");
    },

    handleKeys(e) {
        if (!AppState.rollCall.active) return;
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            RollCall.next();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            RollCall.prev();
        } else if (e.key === ' ') {
            e.preventDefault();
            RollCall.toggle();
        } else if (e.key.toLowerCase() === 'z') {
            e.preventDefault();
            const idx = AppState.rollCall.index;
            if (idx !== -1) {
                const s = AppState.rollCall.records[idx];
                UI.playAudio(s.audio);
            }
        }
    },

    next() {
        if (AppState.rollCall.index < AppState.studentsCache.length - 1) {
            AppState.rollCall.index++;
            RollCall.focus(AppState.rollCall.index);
        } else {
            RollCall.finish();
        }
    },

    prev() {
        if (AppState.rollCall.index > 0) {
            AppState.rollCall.index--;
            RollCall.focus(AppState.rollCall.index);
        }
    },

    focus(idx) {
        const s = AppState.rollCall.records[idx];
        const card = document.getElementById(`student-card-${idx}`);
        if (!card) return;

        card.scrollIntoView({ behavior: "smooth", block: "center" });
        UI.playAudio(s.audio);
        UI.updateFocusVisuals(idx, s.status);
    },

    async toggle() {
        const idx = AppState.rollCall.index;
        if (idx === -1) return;

        const record = AppState.rollCall.records[idx];

        if (record.status === 'ABSENT') {
            record.status = 'PRESENT';
            UI.updateCardVisual(idx, 'PRESENT');
        } else {
            record.status = 'ABSENT';
            UI.updateCardVisual(idx, 'ABSENT');

            // Play shared absent audio only (requested by user)
            // Cache busting not needed for static file usually if main file changed, but good practice if we just updated it.
            await UI.playAudioSync('/static/audio/沒到.mp3');
        }
    },

    async finish() {
        document.removeEventListener('keydown', RollCall.handleKeys);
        AppState.rollCall.active = false;
        History.renderSummary();
    },

    async preloadAudio(students) {
        const rcBtn = document.getElementById('start-rc-btn-action');
        const originalHTML = rcBtn ? rcBtn.innerHTML : '';

        if (rcBtn) {
            rcBtn.disabled = true;
            rcBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 音檔載入中...';
        }

        const systemAudio = [
            '/static/audio/沒到.mp3',
            '/static/audio/全員到齊.mp3',
            '/static/audio/上述為本次缺席人員.mp3'
        ];
        const studentAudio = students.filter(s => s.audio_url).map(s => s.audio_url);
        const allUrls = [...new Set([...systemAudio, ...studentAudio])];

        await Promise.all(allUrls.map(url =>
            fetch(url, { cache: 'force-cache' }).then(r => r.blob()).catch(() => {})
        ));

        if (rcBtn) {
            rcBtn.disabled = false;
            rcBtn.innerHTML = originalHTML;
        }
    }
};

// --- HISTORY & SUMMARY ---
const History = {
    renderSummary() {
        const absentees = AppState.rollCall.records.filter(r => r.status === 'ABSENT');
        const container = document.getElementById('absent-list');
        container.innerHTML = '';

        if (absentees.length === 0) {
            container.innerHTML = '<div style="padding:40px; text-align:center; color:var(--success); font-size:18px;">✨ 全員出席！(All present)</div>';
        } else {
            absentees.forEach(r => {
                const div = document.createElement('div');
                div.className = 'summary-row';
                div.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:12px 20px; border-bottom:1px solid #333';
                div.innerHTML = `<span><strong style="color:var(--error)">${r.name}</strong></span><button class="btn btn-secondary" style="font-size:12px" onclick="History.quickSignIn(${r.student_id})">補簽</button>`;
                container.appendChild(div);
            });
        }

        const now = new Date();
        const taiwanTime = new Date(now.getTime() + (8 * 60 * 60 * 1000));
        document.getElementById('rc-session-time').value = taiwanTime.toISOString().slice(0, 16);

        UI.openModal('summaryModal');
        History.broadcast(absentees);
    },

    async broadcast(list) {
        const ts = new Date().getTime(); // Cache buster
        if (list.length === 0) {
            // Use generating API or static file? 
            // Previous code used /api/tts. Let's force it to use static file if we pre-generated it.
            // "全員到齊.mp3" was pre-generated.
            await UI.playAudioSync(`/static/audio/全員到齊.mp3?v=${ts}`);
            return;
        }

        for (const s of list) {
            if (document.getElementById('summaryModal').style.display === 'block') {
                await UI.playAudioSync(s.audio);
                await new Promise(r => setTimeout(r, 200));
            } else return;
        }

        if (document.getElementById('summaryModal').style.display === 'block') {
            // Use static pre-generated file for consistency
            await UI.playAudioSync(`/static/audio/上述為本次缺席人員.mp3?v=${ts}`);
        }
    },

    quickSignIn(studentId) {
        const r = AppState.rollCall.records.find(i => i.student_id === studentId);
        if (r) r.status = 'PRESENT';

        const idx = AppState.studentsCache.findIndex(s => s.id === studentId);
        if (idx !== -1) UI.updateCardVisual(idx, 'PRESENT');
        History.renderSummary();
    },

    async submit() {
        const sessionTime = document.getElementById('rc-session-time').value;
        const currentId = AppState.currentClassId;

        try {
            if (currentId === 'ALL') {
                // Group by class_id
                const groups = {};
                AppState.rollCall.records.forEach(r => {
                    // We need to look up the student object to find the class_id if not present in record.
                    // Usually record is built from studentsCache map, we didn't include class_id in record initially in activate().
                    // Let's check activate().
                    // We need to modify activate() to include class_id in record? 
                    // Or just lookup in studentsCache using student_id.
                    // Efficient lookup:
                    const student = AppState.studentsCache.find(s => s.id === r.student_id);
                    if (student && student.class_id) {
                        if (!groups[student.class_id]) groups[student.class_id] = [];
                        groups[student.class_id].push(r);
                    }
                });

                const promises = Object.keys(groups).map(classId => {
                    const payload = {
                        class_id: classId,
                        records: groups[classId],
                        session_time: sessionTime
                    };
                    return fetch('/api/attendance/submit', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });
                });

                await Promise.all(promises);

            } else {
                // Single Class
                const payload = {
                    class_id: AppState.currentClassId,
                    records: AppState.rollCall.records,
                    session_time: sessionTime
                };
                await fetch('/api/attendance/submit', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            }

            alert("所有紀錄已儲存 (All Saved)");
            UI.closeModal('summaryModal');
            UI.resetAllCardStyles();
        } catch (e) { alert("儲存失敗: " + e); }
    },

    async openHistory() {
        UI.openModal('historyModal');
        const historySelectContainer = document.querySelector('#historyModal div[style*="margin-bottom: 20px"]');

        if (AppState.currentUser && AppState.currentUser.role === 'STUDENT') {
            if (historySelectContainer) historySelectContainer.style.display = 'none';
            DataService.loadPersonalAttendance('history-content');
        } else {
            if (historySelectContainer) historySelectContainer.style.display = 'block';
            if (AppState.currentClassId) {
                document.getElementById('history-class-select').value = AppState.currentClassId;
            }
            History.loadSessions();
        }
    },

    async loadSessions() {
        const classId = document.getElementById('history-class-select').value;
        const container = document.getElementById('history-content');
        if (!classId) return container.innerHTML = '<p>請選擇班級</p>';

        container.innerHTML = '<p>載入中...</p>';
        try {
            const res = await fetch(`/api/attendance/sessions?class_id=${classId}`);
            const sessions = await res.json();

            if (sessions.length === 0) return container.innerHTML = '<h3>尚無紀錄</h3>';

            const table = document.createElement('table');
            table.innerHTML = `<thead><tr><th>日期</th><th>班級</th><th>總數</th><th>出席</th><th>缺席</th></tr></thead><tbody></tbody>`;
            sessions.forEach(s => {
                const tr = document.createElement('tr');
                tr.style.cursor = 'pointer';
                tr.className = 'log-item-row';
                // s.class_name might be undefined if API not updated yet or for old sessions? API should return it.
                const className = s.class_name || '-';
                tr.innerHTML = `<td>${s.date}</td><td>${className}</td><td>${s.total}</td><td style="color:var(--success)">${s.present_count}</td><td style="color:var(--error)">${s.absent_count}</td>`;

                if (s.is_grouped && s.session_ids) {
                    tr.onclick = () => History.loadDetail(s.session_ids, s.date, true);
                } else {
                    tr.onclick = () => History.loadDetail(s.id, s.date, false);
                }

                table.querySelector('tbody').appendChild(tr);
            });
            container.innerHTML = '<h3>點擊日期查看</h3>';
            container.appendChild(table);
        } catch (e) { container.innerHTML = '載入錯誤'; }
    },

    async loadDetail(idOrIds, dateStr, isBatch = false) {
        const container = document.getElementById('history-content');
        try {
            let records = [];
            if (isBatch) {
                const res = await fetch('/api/attendance/sessions/batch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ids: idOrIds })
                });
                records = await res.json();
            } else {
                const res = await fetch(`/api/attendance/session/${idOrIds}`);
                records = await res.json();
            }

            container.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px">
                <button class="btn btn-secondary" onclick="History.loadSessions()">⬅️ 返回</button>
                <h3 style="margin:0">${dateStr} 詳情 ${isBatch ? '(Combined)' : ''}</h3>
            </div>`;
            const table = document.createElement('table');
            table.innerHTML = `<thead><tr><th>班級</th><th>姓名</th><th>狀態</th><th>操作</th></tr></thead><tbody></tbody>`;
            records.forEach(r => {
                const color = r.status === 'ABSENT' ? 'var(--error)' : 'var(--success)';
                const statusText = r.status === 'PRESENT' ? '出席' : (r.status === 'ABSENT' ? '缺席' : r.status);
                const tr = document.createElement('tr');
                const className = r.class_name ? `<small>[${r.class_name}]</small> ` : '';
                tr.innerHTML = `<td>${r.class_name || '-'}</td><td><strong>${r.student_name}</strong></td><td style="color:${color}; font-weight:bold">${statusText}</td><td><button class="btn btn-secondary" style="font-size:11px" onclick="History.modifyRecord(${r.id}, '${r.status}')">修正</button></td>`;
                table.querySelector('tbody').appendChild(tr);
            });
            container.appendChild(table);
        } catch (e) { alert("詳情載入失敗"); }
    },

    async modifyRecord(recordId, currentStatus) {
        const newStatus = confirm(`將狀態改為相反值？`) ? (currentStatus === 'PRESENT' ? 'ABSENT' : 'PRESENT') : null;
        if (!newStatus) return;
        await fetch('/api/attendance/modify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ record_id: recordId, new_status: newStatus })
        });
        History.loadSessions();
    }
};

// --- STUDENT MANAGEMENT ---
const Management = {
    async openModal() {
        UI.openModal('studentMgmtModal');
        const select = document.getElementById('mgmt-class-select');
        select.innerHTML = '<option value="">選擇班級 (Select Class)...</option>';
        AppState.classesCache.forEach(c => {
            select.innerHTML += `<option value="${c.id}">${c.name}</option>`;
        });
        document.getElementById('mgmt-student-list').innerHTML = '';
    },

    async loadStudents() {
        const classId = document.getElementById('mgmt-class-select').value;
        const container = document.getElementById('mgmt-student-list');
        if (!classId) return container.innerHTML = '';

        container.innerHTML = '<p style="padding:20px;">載入中...</p>';
        try {
            const res = await fetch(`/api/students/${classId}`);
            const students = await res.json();
            container.innerHTML = '';

            if (students.length === 0) {
                container.innerHTML = '<p style="padding:20px;">此班級尚無學生</p>';
                return;
            }

            students.forEach(s => {
                const div = document.createElement('div');
                div.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:12px 20px; border-bottom:1px solid #444';
                div.innerHTML = `
                    <div style="flex:1">
                        <strong style="font-size:16px">${s.name}</strong>
                        <div style="font-size:12px; color:var(--text-secondary)">學號: ${s.number} | ${s.is_ta ? '助教' : '一般學生'}</div>
                    </div>
                    <button class="btn btn-secondary" style="font-size:13px; min-width:100px;" 
                        onclick="DataService.resetStudentPassword(${s.id})">重置密碼</button>
                `;
                container.appendChild(div);
            });
        } catch (e) { container.innerHTML = '<p style="padding:20px; color:var(--error)">載入失敗</p>'; }
    }
};

// --- CLASS & STUDENT MGMT (Teacher Only) ---
const ClassMgmt = {
    selectedClassId: null,

    async openModal() {
        UI.openModal('classMgmtModal');
        await this.loadClasses();
        this.selectedClassId = null;
        document.getElementById('mgmt-student-pane-title').innerText = '學員管理 (請先點選班級)';
        document.getElementById('mgmt-class-student-list').innerHTML = '';
        document.getElementById('add-student-form').style.display = 'none';
    },

    async loadClasses() {
        const res = await fetch('/api/classes');
        const classes = await res.json();
        const container = document.getElementById('mgmt-class-list');
        container.innerHTML = '';
        classes.forEach(c => {
            const div = document.createElement('div');
            div.style.cssText = 'padding: 10px; border-bottom: 1px solid #444; display: flex; justify-content: space-between; align-items: center; cursor: pointer;';
            div.innerHTML = `
                <div style="flex: 1" onclick="ClassMgmt.selectClass(${c.id}, '${c.name}')">
                    <strong>${c.name}</strong><br>
                    <small style="color: var(--text-secondary)">${c.student_count} 位學生</small>
                </div>
                <button class="btn btn-secondary" style="background: var(--error); color: white; padding: 5px 10px; font-size: 11px;" 
                    onclick="ClassMgmt.deleteClass(${c.id}, '${c.name}')">刪除</button>
            `;
            container.appendChild(div);
        });
    },

    async selectClass(id, name) {
        this.selectedClassId = id;
        document.getElementById('mgmt-student-pane-title').innerText = `${name} - 學生名單`;
        document.getElementById('add-student-form').style.display = 'block';
        await this.loadStudents(id);
    },

    async loadStudents(classId) {
        const res = await fetch(`/api/students/${classId}`);
        const students = await res.json();
        const container = document.getElementById('mgmt-class-student-list');
        container.innerHTML = '';
        students.forEach(s => {
            const div = document.createElement('div');
            div.style.cssText = 'padding: 8px 12px; border-bottom: 1px solid #444; display: flex; justify-content: space-between; align-items: center;';
            div.innerHTML = `
                <span>${s.name} (${s.number}號)</span>
                <button class="btn btn-secondary" style="padding: 3px 8px; font-size: 11px;" 
                    onclick="ClassMgmt.deleteStudent(${s.id}, '${s.name}')">移除</button>
            `;
            container.appendChild(div);
        });
    },

    async addClass() {
        const name = document.getElementById('new-class-name').value;
        const sn = document.getElementById('new-class-serial').value;
        if (!name || !sn) return alert('請輸入名稱與序號');
        const pwd = prompt('請輸入密碼以確認新增班級:');
        if (!pwd) return;

        const res = await fetch('/api/manage/class/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, serial_number: sn, password: pwd })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) {
            document.getElementById('new-class-name').value = '';
            document.getElementById('new-class-serial').value = '';
            await this.loadClasses();
            DataService.loadClasses();
        }
    },

    async deleteClass(id, name) {
        if (!confirm(`確定要刪除「${name}」？這將會刪除該班級的所有學生及點名紀錄！`)) return;
        const input = prompt('請輸入 ok 以確認刪除:');
        if (input !== 'ok' && input !== 'OK') return alert('確認失敗');

        const res = await fetch('/api/manage/class/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ class_id: id })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) {
            await this.loadClasses();
            DataService.loadClasses();
            if (this.selectedClassId === id) this.openModal();
        }
    },

    async addStudent() {
        const name = document.getElementById('new-student-name').value;
        const number = document.getElementById('new-student-number').value;
        if (!name || !number) return alert('請輸入姓名與學號');
        const pwd = prompt('請輸入密碼以確認加入學生:');
        if (!pwd) return;

        const res = await fetch('/api/manage/student/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ class_id: this.selectedClassId, name, number, password: pwd })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) {
            document.getElementById('new-student-name').value = '';
            document.getElementById('new-student-number').value = '';
            await this.loadStudents(this.selectedClassId);
            DataService.loadClasses();
        }
    },

    async deleteStudent(id, name) {
        if (!confirm(`確定要移除學生「${name}」？`)) return;
        const pwd = prompt('請輸入密碼以驗證操作:');
        if (!pwd) return;

        const res = await fetch('/api/manage/student/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: id, password: pwd })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) {
            await this.loadStudents(this.selectedClassId);
            DataService.loadClasses();
        }
    }
};

// --- UI UTILS ---
const UI = {
    showLogin() { document.getElementById('login-overlay').style.display = 'flex'; },
    hideLogin() { document.getElementById('login-overlay').style.display = 'none'; },
    showDashboard() { document.getElementById('dashboard').style.display = 'flex'; },
    openModal(id) { document.getElementById(id).style.display = 'block'; },
    closeModal(id) { document.getElementById(id).style.display = 'none'; },

    updateUserInfo() {
        if (!AppState.currentUser) return;
        const u = AppState.currentUser;
        document.getElementById('user-info').innerText = `${u.role_display} - ${u.real_name || u.username}`;

        const importBtn = document.getElementById('import-btn');
        const rcBtn = document.getElementById('start-rc-btn-action');
        const mgmtBtn = document.getElementById('student-mgmt-btn');
        const classMgmtBtn = document.getElementById('class-mgmt-btn');
        const setBtn = document.getElementById('settings-btn');
        const dashTitle = document.querySelector('#main-content h3');

        if (u.role === 'STUDENT') {
            if (importBtn) importBtn.style.display = 'none';
            if (rcBtn) rcBtn.style.display = 'none';
            if (mgmtBtn) mgmtBtn.style.display = 'none';
            if (classMgmtBtn) classMgmtBtn.style.display = 'none';
            if (setBtn) setBtn.style.display = 'none';
            if (dashTitle) dashTitle.innerText = "我的班級同學 (My Classmates)";
        } else if (u.role === 'TEACHER' || u.role === 'TA') {
            const isTeacher = u.role === 'TEACHER';
            if (importBtn) importBtn.style.display = isTeacher ? 'inline-block' : 'none';
            if (mgmtBtn) mgmtBtn.style.display = isTeacher ? 'inline-block' : 'none';
            if (classMgmtBtn) classMgmtBtn.style.display = isTeacher ? 'inline-block' : 'none';
            if (setBtn) setBtn.style.display = isTeacher ? 'inline-block' : 'none';
            if (dashTitle) dashTitle.innerText = (u.role === 'TA' ? '我的班級管理 (My Class Management)' : "選擇班級以查看學生 (Select Class)");
        }
    },

    renderClassCards(classes) {
        const container = document.getElementById('class-list');
        container.innerHTML = '';

        // Add Combined Option
        if (classes.length > 1) {
            const allCard = document.createElement('div');
            allCard.className = 'student-card';
            allCard.style.cssText = 'cursor:pointer; background: linear-gradient(135deg, #1e3c72 0%, #2a5298 100%); border: 1px solid #4a90e2;';
            allCard.innerHTML = `<h3 style="color:#d4e4ff">🔀 聯合點名 (Combined)</h3><p style="color:#aaccff">所有班級合併點名</p>`;
            allCard.onclick = () => DataService.preloadCombinedClass();
            container.appendChild(allCard);
        }

        classes.forEach(c => {
            const card = document.createElement('div');
            card.className = 'student-card';
            card.style.cursor = 'pointer';
            card.innerHTML = `<h3>${c.name}</h3><p>${c.student_count} 位學生</p>`;
            card.onclick = () => DataService.preloadClass(c.id, c.name);
            container.appendChild(card);
        });
    },

    populateSelects(classes) {
        const ss = document.getElementById('setting-class-select');
        const hs = document.getElementById('history-class-select');
        const ms = document.getElementById('mgmt-class-select');
        if (!ss || !hs) return;

        ss.innerHTML = '<option value="">選擇班級...</option>';
        // For History, allow "All Classes"
        hs.innerHTML = '<option value="">選擇班級...</option>';
        // Only add "All Classes" if there are multiple classes
        if (classes.length > 0) {
            hs.innerHTML += '<option value="ALL">📋 所有班級 (All Classes)</option>';
        }

        if (ms) ms.innerHTML = '<option value="">選擇班級 (Select Class)...</option>';
        classes.forEach(c => {
            const opt = `<option value="${c.id}">${c.name}</option>`;
            ss.innerHTML += opt;
            hs.innerHTML += opt;
            if (ms) ms.innerHTML += opt;
        });
    },

    renderStudentGrid(students) {
        const list = document.getElementById('student-list');
        list.innerHTML = '';
        students.forEach((s, idx) => {
            const item = document.createElement('div');
            item.id = `student-card-${idx}`;
            item.className = 'student-card';
            // Show Class Name if in Combined Mode
            const classBadge = AppState.currentClassId === 'ALL' ? `<br><small style="color:var(--text-secondary)">[${s.class_name}]</small>` : '';
            item.innerHTML = `<h4>${s.name}</h4><p>${s.number}號${classBadge}</p>${s.is_ta ? '<br><span style="color:var(--accent)">助教</span>' : ''}`;
            list.appendChild(item);
        });
    },

    updateFocusVisuals(idx, status) {
        AppState.studentsCache.forEach((_, i) => {
            const c = document.getElementById(`student-card-${i}`);
            if (c) c.classList.remove('current-focus');
        });
        const card = document.getElementById(`student-card-${idx}`);
        if (card) {
            card.classList.add('current-focus');
            UI.updateCardVisual(idx, status);
        }
    },

    updateCardVisual(idx, status) {
        const card = document.getElementById(`student-card-${idx}`);
        if (!card) return;
        if (status === 'PRESENT') {
            card.classList.remove('status-absent');
            card.classList.add('active-present');
            setTimeout(() => {
                card.classList.remove('active-present');
                card.classList.add('active-present-fading');
            }, 100);
        } else {
            card.classList.add('status-absent');
            card.classList.remove('active-present', 'active-present-fading');
        }
    },

    resetAllCardStyles() {
        AppState.studentsCache.forEach((_, i) => {
            const c = document.getElementById(`student-card-${i}`);
            if (c) c.className = 'student-card';
        });
    },

    playAudio(url) {
        const audio = document.getElementById('tts-player');
        if (url && audio) { audio.src = url; audio.play().catch(() => { }); }
    },

    playAudioSync(url) {
        return new Promise(resolve => {
            const audio = document.getElementById('tts-player');
            if (!url || !audio) return resolve();
            audio.src = url;
            audio.onended = resolve; audio.onerror = resolve;
            audio.play().catch(resolve);
        });
    }
};

// Global Shortcuts
window.Auth = Auth;
window.UI = UI;
window.History = History;
window.DataService = DataService;

window.login = Auth.login;
window.logout = Auth.logout;
window.changePassword = Auth.changePassword;
window.openProfile = Auth.openProfile;
window.changePasswordFromProfile = Auth.changePasswordFromProfile;
window.openModal = UI.openModal;
window.closeModal = UI.closeModal;
window.activateRollCallMode = RollCall.activate;
window.applyQuickSignIn = History.quickSignIn;
window.confirmAttendance = History.submit;
window.openHistoryModal = History.openHistory;
window.loadHistory = History.loadSessions;

window.openStudentMgmtModal = Management.openModal;
window.openClassMgmtModal = () => ClassMgmt.openModal();
window.Management = Management;
window.ClassMgmt = ClassMgmt;

// TA Settings extra binds
window.openSettingsModal = () => UI.openModal('settingsModal');
window.loadStudentsForSettings = DataService.loadStudentsForSettings;
window.importExcel = DataService.submitImport;

// Init
Auth.checkStatus();
