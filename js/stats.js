// Statystyki: czasy z karami, średnie WCA, etapy
const Stats = (() => {
    const STAGES = {
        cross: ['Cross'],
        f2l: ['Cross', '1. para', '2. para', '3. para', '4. para'],
        pairs: ['1. para', '2. para', '3. para', '4. para'],
    };
    const MODE_LABEL = { cross: 'Cross', f2l: 'F2L', pairs: 'Pary' };

    const raw = s => s.splits.reduce((a, b) => a + b, 0);
    const eff = s => (s.penalty === 'dnf' ? Infinity : raw(s) + (s.penalty === 2 ? 2 : 0));
    const complete = s => s.splits.length === STAGES[s.mode].length;

    const fmt = v => (v === Infinity ? 'DNF' : v === null || v === undefined || isNaN(v) ? '-' : v.toFixed(2));
    const fmtSolve = s => (s.penalty === 'dnf' ? `DNF (${raw(s).toFixed(2)})` : s.penalty === 2 ? `${(raw(s) + 2).toFixed(2)}+` : raw(s).toFixed(2));

    const finite = a => a.filter(Number.isFinite);
    const mean = a => { const v = finite(a); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : NaN; };
    const best = a => { const v = finite(a); return v.length ? Math.min(...v) : NaN; };
    function sd(a) {
        const v = finite(a);
        if (v.length < 2) return NaN;
        const m = mean(v);
        return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / (v.length - 1));
    }

    // Średnia z n ostatnich do indeksu i (WCA: ao5/ao12 bez najlepszego i najgorszego, 2+ DNF = DNF; mo3 z DNF = DNF)
    function avgAt(times, i, n, trim) {
        if (i + 1 < n) return NaN;
        const w = times.slice(i + 1 - n, i + 1);
        if (!trim) return w.includes(Infinity) ? Infinity : w.reduce((p, q) => p + q, 0) / n;
        const mid = w.slice().sort((p, q) => p - q).slice(1, -1);
        return mid.includes(Infinity) ? Infinity : mid.reduce((p, q) => p + q, 0) / mid.length;
    }
    const rolling = (times, n, trim) => times.map((_, i) => avgAt(times, i, n, trim));

    // Czasy etapu i: z ułożeń bez DNF; w niedokończonym ułożeniu (Enter wcześniej) ostatni zapisany etap pomijamy
    function stageTimes(solves, i) {
        return solves
            .filter(s => s.penalty !== 'dnf' && s.splits.length > i && (complete(s) || i < s.splits.length - 1))
            .map(s => s.splits[i]);
    }

    function sumTimes(solves, upTo) {
        return solves
            .filter(s => s.penalty !== 'dnf' && (complete(s) || upTo < s.splits.length - 1) && s.splits.length > upTo)
            .map(s => s.splits.slice(0, upTo + 1).reduce((a, b) => a + b, 0));
    }

    return { STAGES, MODE_LABEL, raw, eff, complete, fmt, fmtSolve, mean, best, sd, avgAt, rolling, stageTimes, sumTimes };
})();

if (typeof module !== 'undefined') module.exports = Stats;
