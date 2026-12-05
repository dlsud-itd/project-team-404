/** The default level is what new tasks get, so it can't be archived or deleted. */
export class DefaultPriorityArchiveError extends Error {
  constructor(
    message = 'Choose another default priority before archiving this one'
  ) {
    super(message);
    this.name = 'DefaultPriorityArchiveError';
  }
}
