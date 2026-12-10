// errors the api is allowed to show: a status plus a message thats safe to send back

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
