export class CheckoutError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CheckoutError';
    this.code = code;
  }
}
