const { existsSync } = require('fs')
const { join } = require('path')
const { execFileSync } = require('child_process')

if (process.platform !== 'win32') process.exit(0)

const root = join(__dirname, '..')
const rcedit = join(root, 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe')
const electronExe = join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
const iconIco = join(root, 'resources', 'icon.ico')

if (!existsSync(rcedit) || !existsSync(electronExe) || !existsSync(iconIco)) {
  process.exit(0)
}

try {
  execFileSync(rcedit, [electronExe, '--set-icon', iconIco], { stdio: 'ignore' })
} catch {
  // Ignore if electron.exe is currently locked by another running dev instance
}
