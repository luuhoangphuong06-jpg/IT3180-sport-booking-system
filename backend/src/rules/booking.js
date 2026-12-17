// Luật về đặt / hủy / đánh giá lượt đặt. Muốn đổi luật thì chỉ sửa ở đây.
const { HttpError } = require('../errors');
const T = require('./time');
const S = require('./slots');
const P = require('./pricing');

const MAX_DAYS_AHEAD = 7;         // BR-03
const MAX_ACTIVE_BOOKINGS = 3;    // BR-04
const DEPOSIT_MINUTES = 30;       // BR-06
const FREE_CANCEL_HOURS = 24;     // BR-08
const MAX_COMMENT_LENGTH = 500;   // BR-10
const MIN_PASSWORD_LENGTH = 8;    // BR-12
const PHONE_RE = /^0\d{9}$/;      // BR-12

// BR-02: các trạng thái đang "giữ sân"
const HOLDING_STATUSES = ['pending_deposit', 'deposited', 'completed'];
// BR-04: các trạng thái "chưa chơi" tính vào giới hạn
const UPCOMING_STATUSES = ['pending_deposit', 'deposited'];

const STATUS_LABELS = {
  pending_deposit: 'Chờ cọc',
  deposited: 'Đã cọc',
  completed: 'Đã thanh toán',
  expired: 'Quá hạn cọc',
  cancelled: 'Đã hủy',
  cancelled_late: 'Hủy muộn (mất cọc)',
  staff_cancelled: 'Sân đã hủy',
};

// BR-01 + BR-03: ngày/ca hợp lệ, chưa bắt đầu, trong 7 ngày tới.
function assertBookable(date, slot, now) {
  if (!T.isValidDate(date)) throw new HttpError(400, 'Ngày không hợp lệ (dạng YYYY-MM-DD)');
  if (!S.isValidSlot(slot)) throw new HttpError(400, 'Ca không hợp lệ');
  if (S.slotStartMs(date, slot) <= now) throw new HttpError(400, 'Không thể đặt ca đã bắt đầu hoặc đã qua');
  if (date > T.addDays(T.dateOf(now), MAX_DAYS_AHEAD))
    throw new HttpError(400, `Chỉ được đặt trước tối đa ${MAX_DAYS_AHEAD} ngày`);
}

// BR-03: ngày được phép xem lịch
function assertViewableDate(date, now) {
  if (!T.isValidDate(date)) throw new HttpError(400, 'Ngày không hợp lệ (dạng YYYY-MM-DD)');
  const today = T.dateOf(now);
  if (date < today || date > T.addDays(today, MAX_DAYS_AHEAD))
    throw new HttpError(400, `Chỉ xem được từ hôm nay đến ${MAX_DAYS_AHEAD} ngày tới`);
}

// BR-06: hạn cọc = 30 phút sau khi đặt, nhưng không muộn hơn giờ bắt đầu ca.
const depositDeadline = (date, slot, now) =>
  T.isoVN(Math.min(now + DEPOSIT_MINUTES * 60000, S.slotStartMs(date, slot)));

// BR-06: sau khi đổi ca, hạn cọc giữ nguyên nhưng không được muộn hơn giờ bắt đầu ca mới.
const deadlineAfterMove = (booking, date, slot) => {
  const start = T.isoVN(S.slotStartMs(date, slot));
  return booking.deposit_deadline < start ? booking.deposit_deadline : start;
};

// BR-06: tiền cọc sau khi đổi sang ca có giá newPrice.
// Chưa cọc: tính lại 30% theo giá mới. Đã cọc: giữ nguyên, nhưng phần vượt quá giá mới phải hoàn cho khách.
function depositAfterMove(booking, newPrice) {
  if (booking.status === 'pending_deposit') return { deposit: P.depositFor(newPrice), depositPaid: 0, refundDue: 0 };
  const depositPaid = Math.min(booking.deposit_paid, newPrice);
  return { deposit: Math.min(booking.deposit, newPrice), depositPaid, refundDue: booking.deposit_paid - depositPaid };
}

// BR-08: kết quả khi KHÁCH hủy. Trả về { status, refund } hoặc ném lỗi.
function customerCancelOutcome(booking, now) {
  if (!UPCOMING_STATUSES.includes(booking.status))
    throw new HttpError(409, 'Lượt đặt này không còn hủy được');
  if (S.slotStartMs(booking.date, booking.slot) <= now)
    throw new HttpError(400, 'Ca đã bắt đầu, không thể hủy');
  if (booking.status === 'pending_deposit') return { status: 'cancelled', refund: false };
  const early = S.hoursUntilSlot(booking.date, booking.slot, now) >= FREE_CANCEL_HOURS;
  return early ? { status: 'cancelled', refund: true } : { status: 'cancelled_late', refund: false };
}

// Gợi ý hiển thị cho khách trước khi bấm hủy
function cancelNote(booking, now) {
  try {
    const o = customerCancelOutcome(booking, now);
    if (booking.status === 'pending_deposit') return 'Chưa cọc nên hủy miễn phí';
    return o.refund ? 'Hủy trước 24 giờ: được hoàn cọc' : 'Hủy trong vòng 24 giờ: mất tiền cọc';
  } catch {
    return null;
  }
}

// BR-10: điều kiện đánh giá
function canReview(booking, userId, now, alreadyReviewed) {
  return booking.user_id === userId && booking.status === 'completed'
    && S.slotEndMs(booking.date, booking.slot) <= now && !alreadyReviewed;
}

module.exports = {
  MAX_DAYS_AHEAD, MAX_ACTIVE_BOOKINGS, DEPOSIT_MINUTES, FREE_CANCEL_HOURS, MAX_COMMENT_LENGTH,
  MIN_PASSWORD_LENGTH, PHONE_RE, HOLDING_STATUSES, UPCOMING_STATUSES, STATUS_LABELS,
  assertBookable, assertViewableDate, depositDeadline, deadlineAfterMove, depositAfterMove, customerCancelOutcome, cancelNote, canReview,
};
