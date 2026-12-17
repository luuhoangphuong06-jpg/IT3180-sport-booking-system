// Lỗi kèm mã HTTP. Ném ở bất kỳ đâu (routes, rules), app.js sẽ trả về JSON { error: "..." }.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = { HttpError };
