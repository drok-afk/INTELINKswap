import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { DeskBackend } from './store.ts'

export class FileBackend implements DeskBackend {
  private dataPath: string

  constructor(dataPath: string) {
    this.dataPath = dataPath
  }

  async load(): Promise<unknown> {
    try {
      return JSON.parse(readFileSync(this.dataPath, 'utf8')) as unknown
    } catch {
      return null
    }
  }

  async save(state: unknown): Promise<void> {
    mkdirSync(dirname(this.dataPath), { recursive: true })
    const tmp = `${this.dataPath}.tmp`
    writeFileSync(tmp, JSON.stringify(state))
    renameSync(tmp, this.dataPath)
  }
}
