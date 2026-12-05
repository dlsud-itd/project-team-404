export class InvalidLabelOrderError extends Error {
  constructor() {
    super('Invalid label reorder request');
    this.name = 'InvalidLabelOrderError';
  }
}
