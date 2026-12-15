// F2L Coach — timer etapów sterowany klawiaturą
(() => {
    const el = id => document.getElementById(id);
    const S = Stats;
    const LS = {
        get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
        set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* brak dostępu */ } },
    };

    // ---------- Ustawienia ----------
    const mode = () => { const m = LS.get('mode', 'f2l'); return m === 'cross' || m === 'pairs' ? m : 'f2l'; };
    const shortOn = () => LS.get('short', 'on') === 'on';
    const want = () => Number(LS.get('len', '0')) || 0;
    // Pary: wariant `cross` ze scramblera — krzyż ułożony, sloty pomieszane (pełny scramble, bez długości i optimum)
    const variant = () => (mode() === 'cross' ? 'c0' : mode() === 'pairs' ? 'cross' : 'cf');

    // ---------- Stan ----------
    let sessionId = null;
    let current = null;          // bieżący scramble {scramble, hint, short, from, ...}
    let state = 'ready';         // ready | timing | done
    let t0 = 0, lastMark = 0, splits = [], raf = 0;
    let lastSolveId = null;
    let modalSolveId = null;

    // Kanał do okna ucznia
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('f2lcoach') : null;
    function publish() {
        const msg = { scramble: current ? current.scramble : '', mode: mode(), t: Date.now() };
        LS.set('studentScramble', JSON.stringify(msg));
        if (channel) channel.postMessage(msg);
    }
    if (channel) channel.onmessage = e => { if (e.data === 'hello') publish(); };

    // ---------- Scramble ----------
    function newScramble() {
        current = mode() === 'pairs' ? Scrambler.generate(variant()) : Scrambler.generate(variant(), want(), shortOn());
        renderScramble();
        publish();
    }

    function renderScramble() {
        el('scramble').textContent = current.scramble;
        el('start-hint').textContent = mode() === 'pairs'
            ? 'Start: ułożona kostka · po scramblu krzyż ułożony'
            : current.short
                ? `Start: ułożony ${current.from === 'f2l' ? 'F2L' : 'krzyż'}`
                : 'Start: ułożona kostka';
        renderOpt();
    }

    function renderOpt() {
        const h = current && current.hint;
        if (!h || !el('show-opt').checked) { el('opt').innerHTML = ''; return; }
        let s = `<span><strong>Krzyż (${h.moves.length}):</strong> ${h.moves.join(' ')}</span>`;
        if (h.xcross) s += `<span><strong>XCross ${h.xcross.slot} (${h.xcross.moves.length}):</strong> ${h.xcross.moves.join(' ')}</span>`;
        el('opt').innerHTML = s;
    }

    // ---------- Kontrolki ----------
    function renderControls() {
        document.querySelectorAll('#mode [data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === mode()));
        document.querySelectorAll('#kind [data-short]').forEach(b => b.classList.toggle('active', (b.dataset.short === 'on') === shortOn()));
        const lens = Scrambler.LENGTHS.cross;
        el('len').innerHTML = [0, ...lens].map((n, i) =>
            `<button type="button" data-len="${n}" class="${n === want() ? 'active' : ''}">${n === 0 ? 'Losowa' : i === 1 ? `≤${n}` : n}</button>`).join('');
        el('stats-mode').textContent = S.MODE_LABEL[mode()];
        const pairs = mode() === 'pairs';
        el('kind').classList.toggle('hidden', pairs);
        document.querySelector('.len').classList.toggle('hidden', pairs);
        el('opt-check').classList.toggle('hidden', pairs);
    }

    // ---------- Timer ----------
    const now = () => performance.now() / 1000;
    const setTimer = (v, cls = '') => { el('timer').textContent = v; el('timer').className = `timer ${cls}`; };
    const stages = () => S.STAGES[mode()];

    function renderCurrent(liveStage = -1, liveTime = 0) {
        const names = stages();
        el('current').innerHTML = names.map((n, i) => {
            const v = i < splits.length ? splits[i].toFixed(2) : i === liveStage ? liveTime.toFixed(2) : '';
            return `<tr class="${i === liveStage ? 'live' : ''}"><th>${n}</th><td>${v}</td></tr>`;
        }).join('');
    }

    function tick() {
        const t = now();
        setTimer((t - t0).toFixed(2), 'running');
        renderCurrent(splits.length, t - lastMark);
        raf = requestAnimationFrame(tick);
    }

    function start() {
        hidePenalty();
        splits = [];
        t0 = lastMark = now();
        state = 'timing';
        document.body.classList.add('timing');
        raf = requestAnimationFrame(tick);
    }

    function split() {
        const t = now();
        splits.push(t - lastMark);
        lastMark = t;
        if (splits.length >= stages().length) finish(true);
    }

    async function finish(already = false) {
        if (!already) { const t = now(); splits.push(t - lastMark); }
        cancelAnimationFrame(raf);
        state = 'done';
        document.body.classList.remove('timing');
        const total = splits.reduce((a, b) => a + b, 0);
        setTimer(total.toFixed(2), 'done');
        renderCurrent();
        const solved = current;
        lastSolveId = await DB.addSolve({
            sessionId, mode: mode(), scramble: solved.scramble, short: !!solved.short,
            splits: splits.slice(), penalty: 0, date: Date.now(),
            opt: solved.hint ? solved.hint.moves.length : null,
            xopt: solved.hint && solved.hint.xcross ? solved.hint.xcross.moves.length : null,
        });
        touchSession();
        showPenalty(0);
        newScramble();
        renderStats();
    }

    function abort() {
        cancelAnimationFrame(raf);
        state = 'ready';
        document.body.classList.remove('timing');
        splits = [];
        setTimer('0.00');
        renderCurrent();
    }

    // ---------- Kary ----------
    function showPenalty(pen) {
        el('penalty').classList.remove('hidden');
        el('penalty').querySelectorAll('[data-pen]').forEach(b => b.classList.toggle('active', String(pen) === b.dataset.pen));
    }
    function hidePenalty() { el('penalty').classList.add('hidden'); }

    async function setPenalty(id, pen) {
        const s = (await DB.getSolves(sessionId)).find(x => x.id === id);
        if (!s) return null;
        s.penalty = pen === '0' ? 0 : pen === '2' ? 2 : 'dnf';
        await DB.putSolve(s);
        await renderStats();
        return s;
    }

    async function applyLastPenalty(pen) {
        if (!lastSolveId) return;
        const s = await setPenalty(lastSolveId, pen);
        if (!s) return;
        showPenalty(pen);
        setTimer(S.fmtSolve(s), 'done');
    }

    async function deleteSolve(id) {
        if (!confirm('Usunąć to ułożenie?')) return false;
        await DB.deleteSolve(id);
        if (id === lastSolveId) { lastSolveId = null; hidePenalty(); setTimer('0.00'); splits = []; renderCurrent(); }
        await renderStats();
        return true;
    }

    // ---------- Sesje ----------
    const today = () => new Date().toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' });

    async function loadSessions() {
        let list = await DB.getSessions();
        if (!list.length) {
            const id = await DB.addSession({ name: `Sesja ${today()}`, created: Date.now(), lastUsed: Date.now() });
            list = await DB.getSessions();
            sessionId = id;
        }
        const saved = Number(LS.get('session', '0'));
        if (!sessionId) sessionId = list.some(s => s.id === saved) ? saved : list.sort((a, b) => b.lastUsed - a.lastUsed)[0].id;
        LS.set('session', sessionId);
        await renderSessionSelect();
    }

    async function renderSessionSelect() {
        const list = (await DB.getSessions()).sort((a, b) => b.lastUsed - a.lastUsed);
        el('session-select').innerHTML = list.map(s => `<option value="${s.id}" ${s.id === sessionId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('');
    }

    async function touchSession() {
        const s = await DB.getSession(sessionId);
        if (s) { s.lastUsed = Date.now(); await DB.putSession(s); }
    }

    async function switchSession(id) {
        sessionId = id;
        LS.set('session', id);
        lastSolveId = null;
        hidePenalty();
        setTimer('0.00');
        splits = [];
        renderCurrent();
        await renderSessionSelect();
        await renderStats();
    }

    const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    // ---------- Statystyki ----------
    async function renderStats() {
        const all = await DB.getSolves(sessionId);
        const solves = all.filter(s => s.mode === mode());
        const times = solves.map(S.eff);
        const last = times.length - 1;

        const plus2 = solves.filter(s => s.penalty === 2).length;
        const dnf = solves.filter(s => s.penalty === 'dnf').length;
        el('summary').innerHTML = `<tr><th>Ułożenia</th><th>+2</th><th>DNF</th><th>Średnia</th><th>SD</th></tr>
            <tr><td>${solves.length}</td><td>${plus2}</td><td>${dnf}</td><td>${S.fmt(S.mean(times))}</td><td>${S.fmt(S.sd(times))}</td></tr>`;

        const rows = [['Single', 1, false], ['mo3', 3, false], ['ao5', 5, true], ['ao12', 12, true]];
        const series = {};
        rows.forEach(([n, k, trim]) => { series[n] = k === 1 ? times : S.rolling(times, k, trim); });
        el('aos').innerHTML = `<tr><th></th><th>Obecny</th><th>Najlepszy</th></tr>` +
            rows.map(([n]) => `<tr><th>${n}</th><td>${S.fmt(series[n][last])}</td><td class="pb">${S.fmt(S.best(series[n]))}</td></tr>`).join('');

        const bestT = S.best(times);
        el('solves').innerHTML = `<tr><th>#</th><th>Czas</th><th>ao5</th><th>ao12</th></tr>` +
            solves.map((s, i) => ({ s, i })).reverse().map(({ s, i }) =>
                `<tr class="row ${times[i] === bestT ? 'best' : ''} ${s.penalty === 'dnf' ? 'dnf' : ''}" data-id="${s.id}" title="${escapeHtml(s.scramble)}">
                    <td>${i + 1}.</td><td>${S.fmtSolve(s)}</td><td>${S.fmt(series.ao5[i])}</td><td>${S.fmt(series.ao12[i])}</td></tr>`).join('');

        // Etapy
        const names = stages();
        el('stages').innerHTML = `<tr><th>Etap</th><th>Ostatni</th><th>Średnia</th><th>ao5</th><th>Najlepszy</th></tr>` +
            names.map((n, i) => {
                const v = S.stageTimes(solves, i);
                return `<tr><th>${n}</th><td>${S.fmt(v[v.length - 1])}</td><td>${S.fmt(S.mean(v))}</td>
                    <td>${S.fmt(S.avgAt(v, v.length - 1, 5, true))}</td><td class="pb">${S.fmt(S.best(v))}</td></tr>`;
            }).join('');

        if (mode() !== 'cross') {
            const sums = mode() === 'f2l'
                ? [['Cross + 1. para', 1], ['Cross + 2 pary', 2], ['Cross + 3 pary', 3], ['F2L', 4]]
                : [['2 pary', 1], ['3 pary', 2], ['F2L', 3]];
            el('sums').innerHTML = `<tr><th></th><th>Ostatni</th><th>Średnia</th><th>ao5</th><th>Najlepszy</th></tr>` +
                sums.map(([n, k]) => {
                    const v = S.sumTimes(solves, k);
                    return `<tr><th>${n}</th><td>${S.fmt(v[v.length - 1])}</td><td>${S.fmt(S.mean(v))}</td>
                        <td>${S.fmt(S.avgAt(v, v.length - 1, 5, true))}</td><td class="pb">${S.fmt(S.best(v))}</td></tr>`;
                }).join('');
            el('sums').previousElementSibling.classList.remove('hidden');
            el('sums').classList.remove('hidden');
        } else {
            el('sums').previousElementSibling.classList.add('hidden');
            el('sums').classList.add('hidden');
        }
    }

    // ---------- Modal ułożenia ----------
    async function openSolve(id) {
        const s = (await DB.getSolves(sessionId)).find(x => x.id === id);
        if (!s) return;
        modalSolveId = id;
        el('solve-scramble').textContent = `${S.MODE_LABEL[s.mode]} · ${s.scramble}${s.short ? ' (krótki)' : ''}`;
        renderSolveSplits(s);
        el('solve-modal').querySelectorAll('[data-pen]').forEach(b => b.classList.toggle('active', String(s.penalty || 0) === b.dataset.pen));
        el('solve-modal').classList.add('open');
    }

    function renderSolveSplits(s) {
        el('solve-title').textContent = `${S.fmtSolve(s)} · ${new Date(s.date).toLocaleString('pl-PL')}`;
        const names = S.STAGES[s.mode];
        el('solve-splits').innerHTML = s.splits.map((v, i) => `<tr><th>${names[i] || 'Etap ' + (i + 1)}</th>
            <td class="adj"><button type="button" class="btn btn-sm" data-adj="${i}" data-d="-0.1" title="−0,1 s">−0,1</button>
            <span class="adj-v">${v.toFixed(2)}</span>
            <button type="button" class="btn btn-sm" data-adj="${i}" data-d="0.1" title="+0,1 s">+0,1</button></td></tr>`).join('') +
            (s.opt ? `<tr><th>Optimum krzyża</th><td>${s.opt}</td></tr>` : '') +
            (s.xopt ? `<tr><th>Optimum XCross</th><td>${s.xopt}</td></tr>` : '');
    }

    // Korekta etapu ±0,1 s (etapy niezależnie, czas łączny to suma)
    async function adjustSplit(id, i, d) {
        const s = (await DB.getSolves(sessionId)).find(x => x.id === id);
        if (!s || s.splits[i] === undefined) return;
        s.splits[i] = Math.max(0, Math.round((s.splits[i] + d) * 1000) / 1000);
        await DB.putSolve(s);
        renderSolveSplits(s);
        if (id === lastSolveId && state === 'done') { splits = s.splits.slice(); renderCurrent(); setTimer(S.fmtSolve(s), 'done'); }
        await renderStats();
    }
    const closeModals = () => document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open'));
    const modalOpen = () => !!document.querySelector('.modal.open');

    // ---------- Eksport ----------
    function loadXlsx() {
        if (window.XLSX) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const sc = document.createElement('script');
            sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
            sc.onload = resolve;
            sc.onerror = () => reject(new Error('Nie udało się wczytać biblioteki XLSX'));
            document.head.appendChild(sc);
        });
    }

    async function exportSession() {
        try { await loadXlsx(); } catch (e) { alert(e.message); return; }
        const sess = await DB.getSession(sessionId);
        const all = await DB.getSolves(sessionId);
        const head = ['#', 'Tryb', 'Data', 'Czas', 'Kara', 'Cross', '1. para', '2. para', '3. para', '4. para', 'Opt. krzyż', 'Opt. XCross', 'Scramble', 'Krótki'];
        const rows = all.map((s, i) => {
            const cols = s.mode === 'pairs' ? [null, ...s.splits] : s.splits;   // Pary: kolumna Cross pusta
            const sp = [0, 1, 2, 3, 4].map(k => (cols[k] !== undefined && cols[k] !== null ? Number(cols[k].toFixed(2)) : ''));
            const t = S.eff(s);
            return [i + 1, S.MODE_LABEL[s.mode], new Date(s.date).toLocaleString('pl-PL'),
                t === Infinity ? 'DNF' : Number(t.toFixed(2)), s.penalty === 'dnf' ? 'DNF' : s.penalty === 2 ? '+2' : '',
                ...sp, s.opt ?? '', s.xopt ?? '', s.scramble, s.short ? 'tak' : 'nie'];
        });
        const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
        ws['!cols'] = head.map((h, i) => ({ wch: i === 12 ? 60 : i === 2 ? 18 : 9 }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Ułożenia');
        const name = (sess ? sess.name : 'sesja').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'sesja';
        XLSX.writeFile(wb, `F2L Coach - ${name}.xlsx`);
    }

    // ---------- Klawiatura ----------
    const typing = e => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox';

    document.addEventListener('keydown', e => {
        if (modalOpen()) {
            if (e.key === 'Escape') closeModals();
            return;
        }
        if (typing(e)) return;
        const k = e.key;
        if (k === ' ' || e.code === 'Space') {
            e.preventDefault();
            if (e.repeat) return;
            if (state === 'timing') split(); else start();
            return;
        }
        if (state === 'timing') {
            if (k === 'Enter') { e.preventDefault(); finish(); }
            else if (k === 'Escape') { e.preventDefault(); abort(); }
            return;
        }
        if (k === 'Enter') { e.preventDefault(); return; }   // Enter poza pomiarem nie klika przycisków
        const key = k.toLowerCase();
        if (key === 'n') newScramble();
        else if (lastSolveId && state === 'done') {
            if (key === 'o' || key === '0') applyLastPenalty('0');
            else if (key === '2') applyLastPenalty('2');
            else if (key === 'd') applyLastPenalty('dnf');
            else if (k === 'Delete' || k === 'Backspace') deleteSolve(lastSolveId);
        }
    });

    // Przyciski nie zatrzymują fokusu (spacja nie może ich „klikać”)
    document.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (b) b.blur();
    });

    // ---------- Zdarzenia ----------
    const busy = () => state === 'timing';

    el('mode').addEventListener('click', e => {
        const b = e.target.closest('[data-mode]');
        if (!b || busy() || b.dataset.mode === mode()) return;
        LS.set('mode', b.dataset.mode);
        renderControls();
        lastSolveId = null; hidePenalty(); splits = []; setTimer('0.00'); renderCurrent();
        newScramble();
        renderStats();
    });
    el('kind').addEventListener('click', e => {
        const b = e.target.closest('[data-short]');
        if (!b || busy()) return;
        LS.set('short', b.dataset.short);
        renderControls();
        newScramble();
    });
    el('len').addEventListener('click', e => {
        const b = e.target.closest('[data-len]');
        if (!b || busy()) return;
        LS.set('len', b.dataset.len);
        renderControls();
        newScramble();
    });
    el('btn-next').addEventListener('click', () => { if (!busy()) newScramble(); });
    el('show-opt').checked = LS.get('showOpt', 'on') === 'on';
    el('show-opt').addEventListener('change', () => { LS.set('showOpt', el('show-opt').checked ? 'on' : 'off'); renderOpt(); el('show-opt').blur(); });

    el('penalty').addEventListener('click', e => {
        const b = e.target.closest('[data-pen]');
        if (b) applyLastPenalty(b.dataset.pen);
        else if (e.target.closest('[data-delete]') && lastSolveId) deleteSolve(lastSolveId);
    });

    el('solves').addEventListener('click', e => {
        const row = e.target.closest('tr.row');
        if (row && !busy()) openSolve(Number(row.dataset.id));
    });
    el('solve-modal').addEventListener('click', async e => {
        if (e.target.id === 'solve-modal' || e.target.closest('[data-close]')) { closeModals(); return; }
        const a = e.target.closest('[data-adj]');
        if (a && modalSolveId) { adjustSplit(modalSolveId, Number(a.dataset.adj), Number(a.dataset.d)); return; }
        const b = e.target.closest('[data-pen]');
        if (b && modalSolveId) {
            const s = await setPenalty(modalSolveId, b.dataset.pen);
            if (modalSolveId === lastSolveId && state === 'done' && s) { showPenalty(b.dataset.pen); setTimer(S.fmtSolve(s), 'done'); }
            closeModals();
            return;
        }
        if (e.target.closest('[data-delete]') && modalSolveId) {
            if (await deleteSolve(modalSolveId)) closeModals();
        }
    });
    el('help-modal').addEventListener('click', e => {
        if (e.target.id === 'help-modal' || e.target.closest('[data-close]')) closeModals();
    });
    el('btn-help').addEventListener('click', () => el('help-modal').classList.add('open'));

    el('session-select').addEventListener('change', e => { if (!busy()) switchSession(Number(e.target.value)); e.target.blur(); });
    el('btn-new-session').addEventListener('click', async () => {
        if (busy()) return;
        const name = prompt('Nazwa nowej sesji:', `Sesja ${today()}`);
        if (!name || !name.trim()) return;
        const id = await DB.addSession({ name: name.trim(), created: Date.now(), lastUsed: Date.now() });
        switchSession(id);
    });
    el('btn-rename-session').addEventListener('click', async () => {
        if (busy()) return;
        const s = await DB.getSession(sessionId);
        const name = prompt('Nowa nazwa sesji:', s.name);
        if (!name || !name.trim()) return;
        s.name = name.trim();
        await DB.putSession(s);
        renderSessionSelect();
    });
    el('btn-delete-session').addEventListener('click', async () => {
        if (busy()) return;
        const s = await DB.getSession(sessionId);
        const n = (await DB.getSolves(sessionId)).length;
        if (!confirm(`Usunąć sesję „${s.name}” (${n} ułożeń)?`)) return;
        await DB.deleteSession(sessionId);
        sessionId = null;
        LS.set('session', '0');
        await loadSessions();
        switchSession(sessionId);
    });
    el('btn-export').addEventListener('click', () => { if (!busy()) exportSession(); });
    el('btn-student').addEventListener('click', () => {
        window.open('student.html', 'f2lcoach-student', 'width=1100,height=320');
    });

    // ---------- Start ----------
    (async () => {
        renderControls();
        renderCurrent();
        await loadSessions();
        newScramble();
        await renderStats();
    })();

    window.Coach = { state: () => state };
})();
