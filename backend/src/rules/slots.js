// BR-01: ca cố định 90 phút, từ 06:00 đến 22:30 => 11 ca/ngày, đánh số slot 0..10.
const FIRST_SLOT_MINUTE = 6 * 60; // 06:00
const SLOT_MINUTES = 90;
const SLOT_COUNT = 11;

const isValidSlot = (s) => Number.isInteger(s) && s >= 0 && s < SLOT_COUNT;

const slotStartMinute = (slot) => FIRST_SLOT_MINUTE + slot * SLOT_MINUTES;

const fmtMinute = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// 0 -> "06:00 - 07:30"
const slotLabel = (slot) => `${fmtMinute(slotStartMinute(slot))} - ${fmtMinute(slotStartMinute(slot) + SLOT_MINUTES)}`;

// Thời điểm bắt đầu / kết thúc ca (giờ treo tường VN, dạng ms)
const slotStartMs = (date, slot) => Date.parse(date + 'T00:00:00Z') + slotStartMinute(slot) * 60000;
const slotEndMs = (date, slot) => slotStartMs(date, slot) + SLOT_MINUTES * 60000;

const hoursUntilSlot = (date, slot, now) => (slotStartMs(date, slot) - now) / 3600000;

const allSlots = () => Array.from({ length: SLOT_COUNT }, (_, slot) => ({ slot, label: slotLabel(slot) }));

module.exports = {
  FIRST_SLOT_MINUTE, SLOT_MINUTES, SLOT_COUNT,
  isValidSlot, slotStartMinute, slotLabel, slotStartMs, slotEndMs, hoursUntilSlot, allSlots,
};
