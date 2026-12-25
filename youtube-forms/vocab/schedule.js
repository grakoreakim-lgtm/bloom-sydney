// IELTS opening times (owner 2026-12-25: two units a day). Odd unit 17:30, even unit 20:30 Malaysia time, U05 and U06 on 2026-12-26.
// Shorts: 30 min after their main video, then 2 h apart; after a 20:30 main video the third would open at 01:00, so it waits until 12:30 the next day. node vocab/schedule.js 5 6 → times
const at = (n) => { n = Number(n); if (!(n >= 5 && n <= 50)) throw new Error(`no scheduled time for unit ${n}`); return new Date(Date.UTC(2026, 11, 26 + Math.floor((n - 5) / 2), n % 2 ? 9 : 12, 30)).toISOString().replace('.000', ''); };
const shortHours = (main) => (new Date(main).getUTCHours() === 12 ? [0.5, 2.5, 16] : [0.5, 2.5, 4.5]);   // hours after the main video
module.exports = { at, shortHours };
if (require.main === module) for (const n of process.argv.slice(2)) console.log(at(n));
