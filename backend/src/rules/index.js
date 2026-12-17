// Gom toàn bộ quy tắc nghiệp vụ (BR-01..12) vào một chỗ: const R = require('./rules');
module.exports = {
  ...require('./time'),
  ...require('./slots'),
  ...require('./pricing'),
  ...require('./booking'),
};
