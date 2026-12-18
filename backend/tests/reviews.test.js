const test = require('node:test');
const assert = require('node:assert');
const { setup, T0, HOUR } = require('./helpers');

const t = setup();

// Khách đặt ca 09:00 hôm nay ở sân tennis, nhân viên thu đủ tiền
async function playedBooking(token, slot = 2) {
  const b = (await t.call('POST', '/bookings', { court_id: 3, date: '2026-12-02', slot }, token)).data;
  await t.call('POST', `/staff/bookings/${b.id}/complete`, null, await t.staffToken());
  return b;
}

test('BR-10: chưa chơi xong thì chưa đánh giá được; xong rồi đánh giá 1 lần', async () => {
  const token = await t.newCustomer('Review');
  const b = await playedBooking(token);
  const early = await t.call('POST', `/bookings/${b.id}/review`, { rating: 5 }, token);
  assert.strictEqual(early.status, 400);

  t.clock.now = T0 + 3 * HOUR; // 11:00, ca 09:00-10:30 đã xong
  try {
    let mine = (await t.call('GET', '/bookings/mine', null, token)).data;
    assert.strictEqual(mine[0].can_review, true);
    assert.strictEqual((await t.call('POST', `/bookings/${b.id}/review`, { rating: 6 }, token)).status, 400);
    assert.strictEqual((await t.call('POST', `/bookings/${b.id}/review`, { rating: 4, comment: 'x'.repeat(501) }, token)).status, 400);
    const ok = await t.call('POST', `/bookings/${b.id}/review`, { rating: 4, comment: 'Sân đẹp, đèn sáng' }, token);
    assert.strictEqual(ok.status, 201);
    assert.strictEqual((await t.call('POST', `/bookings/${b.id}/review`, { rating: 5 }, token)).status, 409);
    mine = (await t.call('GET', '/bookings/mine', null, token)).data;
    assert.strictEqual(mine[0].can_review, false);
    assert.strictEqual(mine[0].review_rating, 4);
  } finally {
    t.clock.now = T0;
  }
});

test('không đánh giá lượt của người khác hoặc lượt chưa thanh toán', async () => {
  const a = await t.newCustomer('A');
  const b = await t.newCustomer('B');
  const played = await playedBooking(a, 3);
  const unpaid = (await t.call('POST', '/bookings', { court_id: 3, date: '2026-12-02', slot: 4 }, a)).data;
  await t.call('POST', `/staff/bookings/${unpaid.id}/deposit`, null, await t.staffToken());
  t.clock.now = T0 + 10 * HOUR;
  try {
    assert.strictEqual((await t.call('POST', `/bookings/${played.id}/review`, { rating: 5 }, b)).status, 404);
    assert.strictEqual((await t.call('POST', `/bookings/${unpaid.id}/review`, { rating: 5 }, a)).status, 400);
  } finally {
    t.clock.now = T0;
  }
});

test('danh sách đánh giá công khai và điểm trung bình trên danh sách sân', async () => {
  const token = await t.newCustomer('C');
  const b = await playedBooking(token, 5);
  t.clock.now = T0 + 12 * HOUR;
  try {
    await t.call('POST', `/bookings/${b.id}/review`, { rating: 2, comment: 'Lưới hơi cũ' }, token);
  } finally {
    t.clock.now = T0;
  }
  const reviews = (await t.call('GET', '/courts/3/reviews')).data;
  assert.strictEqual(reviews.length, 2);
  assert.strictEqual(reviews[0].comment, 'Lưới hơi cũ');
  assert.strictEqual(reviews[0].user_name, 'C');
  const tennis = (await t.call('GET', '/courts')).data.find((c) => c.id === 3);
  assert.strictEqual(tennis.review_count, 2);
  assert.strictEqual(tennis.avg_rating, 3);
});
