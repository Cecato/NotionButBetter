import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
export function lockInstance(directory) {
  const lock = new DatabaseSync(join(directory, 'instance-lock.sqlite'))
  try {
    lock.exec('BEGIN EXCLUSIVE')
    return lock
  } catch (error) {
    lock.close()
    throw new Error(
      'Outro processo está usando o workspace. Encerre o servidor antes de continuar.',
      { cause: error },
    )
  }
}
