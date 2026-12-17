// Thời gian theo giờ Việt Nam (GMT+7).
// Quy ước: "giờ treo tường VN" được biểu diễn bằng số ms, coi như UTC để so sánh và cắt chuỗi cho dễ.
// Ví dụ 08:00 sáng 02/12/2026 ở VN  <=>  Date.parse('2026-12-02T08:00:00Z').
const VN_OFFSET_MS = 7 * 3600 * 1000;

const nowVN = () => Date.now() + VN_OFFSET_MS;

// 'YYYY-MM-DD' của một thời điểm
const dateOf = (ms) => new Date(ms).toISOString().slice(0, 10);

// Chuỗi lưu vào DB: 'YYYY-MM-DDTHH:MM:SS' (so sánh chuỗi = so sánh thời gian)
const isoVN = (ms) => new Date(ms).toISOString().slice(0, 19);

function isValidDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 0 = Chủ nhật, 6 = Thứ 7
const dayOfWeek = (dateStr) => new Date(dateStr + 'T00:00:00Z').getUTCDay();

module.exports = { VN_OFFSET_MS, nowVN, dateOf, isoVN, isValidDate, addDays, dayOfWeek };
