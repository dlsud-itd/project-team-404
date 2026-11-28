export class InvalidPriorityOrderError extends Error {
  constructor() {
    super('Invalid priority reorder request');
    this.name = 'InvalidPriorityOrderError';
  }
}
