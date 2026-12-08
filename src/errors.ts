/** No installed skill or plugin provides the command. */
export class NotFoundError extends Error {
  readonly code = 'NOT_FOUND';
  readonly searched: string[];
  readonly notes: string[];
  constructor(command: string, searched: string[], notes: string[]) {
    super(`no installed skill or plugin provides "${command}"`);
    this.name = 'NotFoundError';
    this.searched = searched;
    this.notes = notes;
  }
}

/** Different copies at one level provide the command, so none is chosen. */
export class ConflictError extends Error {
  readonly code = 'CONFLICT';
  readonly folders: string[];
  constructor(command: string, level: string, folders: string[]) {
    super(`"${command}" is provided by different copies ${level}; remove all but one:\n${folders.map((folder) => `  ${folder}`).join('\n')}`);
    this.name = 'ConflictError';
    this.folders = folders;
  }
}
