const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')
const { PNG } = require('pngjs')

app.commandLine.appendSwitch('disable-gpu')
app.commandLine.appendSwitch('disable-software-rasterizer')

const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <!-- Background Squircle Gradient (Obsidian to Pitch Black) -->
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#18181c"/>
      <stop offset="35%" stop-color="#0e0e12"/>
      <stop offset="100%" stop-color="#040406"/>
    </linearGradient>

    <!-- Subtle Radial Sheen across the dark surface -->
    <radialGradient id="radialSheen" cx="50%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#2a2a32" stop-opacity="0.35"/>
      <stop offset="60%" stop-color="#141418" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.5"/>
    </radialGradient>

    <!-- Precision Rim Highlight Gradient -->
    <linearGradient id="rimGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="30%" stop-color="#ffffff" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.04"/>
    </linearGradient>

    <!-- Metallic White Gradient for Primary Letter L -->
    <linearGradient id="monogramGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="70%" stop-color="#f4f4f6"/>
      <stop offset="100%" stop-color="#d4d4d8"/>
    </linearGradient>

    <!-- Silver White Gradient for Secondary Interlocking Wing -->
    <linearGradient id="wingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e4e4e7"/>
      <stop offset="100%" stop-color="#a1a1aa"/>
    </linearGradient>

    <!-- Drop Shadow Filter for Desktop Squircle -->
    <filter id="shadowFilter" x="-10%" y="-10%" width="120%" height="130%">
      <feDropShadow dx="0" dy="24" stdDeviation="28" flood-color="#000000" flood-opacity="0.55"/>
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000000" flood-opacity="0.30"/>
    </filter>

    <!-- Subtle Emblem Depth Shadow -->
    <filter id="emblemShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000000" flood-opacity="0.45"/>
    </filter>
  </defs>

  <!-- Squircle Base with Drop Shadow (900x900 inside 1024x1024, leaving margin so on desktop it's a sleek floating tile) -->
  <rect x="62" y="62" width="900" height="900" rx="205" ry="205" fill="url(#bgGrad)" filter="url(#shadowFilter)"/>
  
  <!-- Subtle Radial Sheen Layer -->
  <rect x="62" y="62" width="900" height="900" rx="205" ry="205" fill="url(#radialSheen)"/>

  <!-- Precision Rim Border -->
  <rect x="63.5" y="63.5" width="897" height="897" rx="203.5" ry="203.5" fill="none" stroke="url(#rimGrad)" stroke-width="3"/>

  <!-- Core LexiLearn Architectural Monogram & Wings -->
  <g filter="url(#emblemShadow)">
    <!-- Primary L Pillar (Thick, confident, architectural with precision angled apex) -->
    <path d="M 330 295
             L 440 235
             L 440 635
             L 695 635
             L 695 745
             L 330 745
             Z"
          fill="url(#monogramGrad)"/>

    <!-- Secondary Interlocking Book-Leaf / Stepped 'L' Wing (Creates dynamic depth and lexicon dimensionality) -->
    <path d="M 490 355
             L 705 355
             L 705 450
             L 575 450
             L 575 550
             L 490 550
             Z"
          fill="url(#wingGrad)"/>

    <!-- Modern 4-Point Wisdom Spark / Lexicon Star (✦) in upper right -->
    <path d="M 705 210
             Q 705 260 755 260
             Q 705 260 705 310
             Q 705 260 655 260
             Q 705 260 705 210
             Z"
          fill="#ffffff"/>

    <!-- Small Accent Sparkle nearby -->
    <circle cx="630" cy="205" r="7" fill="#ffffff" opacity="0.8"/>

    <!-- Subtle Vocabulary Rhythm Accent: 3 sleek dots along the bottom -->
    <circle cx="480" cy="790" r="6" fill="#ffffff" opacity="0.35"/>
    <circle cx="512" cy="790" r="7" fill="#ffffff" opacity="0.65"/>
    <circle cx="544" cy="790" r="6" fill="#ffffff" opacity="0.35"/>
  </g>
</svg>`

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    frame: false,
    transparent: true,
    webPreferences: { offscreen: true }
  })

  const html = `<!DOCTYPE html>
<html>
<head>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 1024px; height: 1024px; background: transparent; overflow: hidden; }
  </style>
</head>
<body>
  ${svgContent}
</body>
</html>`

  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  // Small wait for full vector rendering
  await new Promise(r => setTimeout(r, 600))

  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 })
  const masterPngBuffer = image.toPNG()
  win.close()

  const masterPng = PNG.sync.read(masterPngBuffer)
  const masterSize = 1024

  // Area-averaging downscaling function for perfect sharpness at small sizes
  function resizeIcon(targetSize) {
    if (targetSize === masterSize) {
      return masterPngBuffer
    }

    const out = new PNG({ width: targetSize, height: targetSize })
    const ratio = masterSize / targetSize

    for (let ty = 0; ty < targetSize; ty++) {
      for (let tx = 0; tx < targetSize; tx++) {
        const startX = Math.floor(tx * ratio)
        const endX = Math.min(masterSize, Math.ceil((tx + 1) * ratio))
        const startY = Math.floor(ty * ratio)
        const endY = Math.min(masterSize, Math.ceil((ty + 1) * ratio))

        let totalR = 0, totalG = 0, totalB = 0, totalA = 0
        let count = 0

        for (let sy = startY; sy < endY; sy++) {
          for (let sx = startX; sx < endX; sx++) {
            const idx = (sy * masterSize + sx) * 4
            const a = masterPng.data[idx + 3] / 255
            totalR += masterPng.data[idx] * a
            totalG += masterPng.data[idx + 1] * a
            totalB += masterPng.data[idx + 2] * a
            totalA += masterPng.data[idx + 3]
            count++
          }
        }

        const outIdx = (ty * targetSize + tx) * 4
        if (count > 0 && totalA > 0) {
          const avgA = totalA / count
          const normA = avgA / 255
          out.data[outIdx] = Math.round(totalR / count / (normA || 1))
          out.data[outIdx + 1] = Math.round(totalG / count / (normA || 1))
          out.data[outIdx + 2] = Math.round(totalB / count / (normA || 1))
          out.data[outIdx + 3] = Math.round(avgA)
        } else {
          out.data[outIdx] = 0
          out.data[outIdx + 1] = 0
          out.data[outIdx + 2] = 0
          out.data[outIdx + 3] = 0
        }
      }
    }
    return PNG.sync.write(out)
  }

  // Windows Multi-Resolution ICO generator
  function createIco(sizes) {
    const images = sizes.map(s => ({ size: s, buffer: resizeIcon(s) }))
    const count = images.length
    const headerSize = 6 + count * 16
    let currentOffset = headerSize

    const header = Buffer.alloc(6)
    header.writeUInt16LE(0, 0)
    header.writeUInt16LE(1, 2) // 1 = ICO
    header.writeUInt16LE(count, 4)

    const directoryEntries = []
    for (const img of images) {
      const entry = Buffer.alloc(16)
      entry.writeUInt8(img.size >= 256 ? 0 : img.size, 0) // width (0 = 256)
      entry.writeUInt8(img.size >= 256 ? 0 : img.size, 1) // height
      entry.writeUInt8(0, 2)
      entry.writeUInt8(0, 3)
      entry.writeUInt16LE(1, 4)
      entry.writeUInt16LE(32, 6)
      entry.writeUInt32LE(img.buffer.length, 8)
      entry.writeUInt32LE(currentOffset, 12)
      directoryEntries.push(entry)
      currentOffset += img.buffer.length
    }

    return Buffer.concat([header, ...directoryEntries, ...images.map(img => img.buffer)])
  }

  const resDir = path.join(__dirname, '..', 'resources')
  if (!fs.existsSync(resDir)) fs.mkdirSync(resDir, { recursive: true })

  const icon512 = resizeIcon(512)
  const icon256 = resizeIcon(256)
  const iconTray = resizeIcon(32)

  // Write high-res 512x512 PNG
  fs.writeFileSync(path.join(resDir, 'icon.png'), icon512)
  fs.writeFileSync(path.join(resDir, 'tray.png'), iconTray)

  // Write multi-resolution ICO containing 16, 24, 32, 48, 64, 128, 256
  const icoBuffer = createIco([16, 24, 32, 48, 64, 128, 256])
  fs.writeFileSync(path.join(resDir, 'icon.ico'), icoBuffer)

  // Also save master SVG
  fs.writeFileSync(path.join(resDir, 'icon.svg'), svgContent)

  console.log('SUCCESS: Generated professional black & white LexiLearn icon assets:')
  console.log(' - resources/icon.ico (Multi-res 16..256 Vista/10/11 PNG ICO)')
  console.log(' - resources/icon.png (512x512 Master PNG)')
  console.log(' - resources/tray.png (32x32 Tray Icon)')
  console.log(' - resources/icon.svg (Vector SVG Source)')

  app.quit()
})
