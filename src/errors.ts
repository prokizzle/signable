/** Thrown for input the library cannot work with: a bad PNG, an unreadable PDF, an edit to a missing section. */
export class SignableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "SignableError";
  }
}
