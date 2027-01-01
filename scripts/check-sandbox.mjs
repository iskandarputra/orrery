/**
 * Say why Electron is about to abort, before it does.
 *
 * Ubuntu 24.04 and later stop an unpackaged program making its own sandbox, so
 * Electron falls back to a helper that has to belong to root. npm installs that
 * helper as you, and installs it again with every Electron upgrade, which undoes
 * the fix each time. The abort that follows names the file and not the cause.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'

const RESTRICTED = '/proc/sys/kernel/apparmor_restrict_unprivileged_userns'
const HELPER = 'node_modules/electron/dist/chrome-sandbox'

if (
  process.platform === 'linux' &&
  existsSync(RESTRICTED) &&
  readFileSync(RESTRICTED, 'utf-8').trim() === '1' &&
  existsSync(HELPER)
) {
  const { uid, mode } = statSync(HELPER)
  if (uid !== 0 || (mode & 0o4000) === 0) {
    console.warn(
      [
        '',
        'Electron was installed or upgraded, and its sandbox helper needs root again. Run once:',
        '',
        `  sudo chown root:root ${HELPER} && sudo chmod 4755 ${HELPER}`,
        ''
      ].join('\n')
    )
  }
}
