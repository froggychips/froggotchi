// Время в тестах — только через локальные конструкторы: тесты не зависят от часового пояса машины
// (в CI прогоняются в Europe/Moscow и America/New_York).
export const M = 60e3;
export const H = 60 * M;
export const D = 24 * H;
export const at = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
