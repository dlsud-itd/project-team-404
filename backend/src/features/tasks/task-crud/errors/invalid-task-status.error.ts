export class InvalidTaskStatusError extends Error {
  constructor() {
    super('Status is not available for this user');
    this.name = 'InvalidTaskStatusError';
  }
}
