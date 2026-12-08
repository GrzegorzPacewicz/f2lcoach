// IndexedDB: sesje i ułożenia
// session: {id, name, created, lastUsed}
// solve: {id, sessionId, mode ('cross'|'f2l'), scramble, short, splits[], penalty (0|2|'dnf'), date, opt, xopt}
const DB = (() => {
    const NAME = 'f2lcoach';
    const VERSION = 1;
    let db = null;

    function open() {
        if (db) return Promise.resolve(db);
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(NAME, VERSION);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
                if (!d.objectStoreNames.contains('solves')) {
                    const s = d.createObjectStore('solves', { keyPath: 'id', autoIncrement: true });
                    s.createIndex('sessionId', 'sessionId');
                }
            };
            req.onsuccess = () => { db = req.result; resolve(db); };
            req.onerror = () => reject(req.error);
        });
    }

    const wrap = req => new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });

    async function store(name, mode = 'readonly') {
        return (await open()).transaction(name, mode).objectStore(name);
    }

    const getSessions = async () => wrap((await store('sessions')).getAll());
    const getSession = async id => wrap((await store('sessions')).get(id));
    const addSession = async s => wrap((await store('sessions', 'readwrite')).add(s));
    const putSession = async s => wrap((await store('sessions', 'readwrite')).put(s));

    async function getSolves(sessionId) {
        const st = await store('solves');
        const all = await wrap(st.index('sessionId').getAll(sessionId));
        return all.sort((a, b) => a.date - b.date);
    }

    const addSolve = async s => wrap((await store('solves', 'readwrite')).add(s));
    const putSolve = async s => wrap((await store('solves', 'readwrite')).put(s));
    const deleteSolve = async id => wrap((await store('solves', 'readwrite')).delete(id));

    async function deleteSession(id) {
        const d = await open();
        const tx = d.transaction(['sessions', 'solves'], 'readwrite');
        tx.objectStore('sessions').delete(id);
        const idx = tx.objectStore('solves').index('sessionId');
        const keys = await wrap(idx.getAllKeys(id));
        keys.forEach(k => tx.objectStore('solves').delete(k));
        return new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    }

    return { getSessions, getSession, addSession, putSession, deleteSession, getSolves, addSolve, putSolve, deleteSolve };
})();
