const fs = require('fs')
const path = require('path')
const { PNG } = require('pngjs')

const root = path.join(__dirname, '..')
const iconPath = path.join(root, 'resources', 'icon.png')
const sidebarPath = path.join(root, 'resources', 'installerSidebar.bmp')
const headerPath = path.join(root, 'resources', 'installerHeader.bmp')

const iconPng = PNG.sync.read(fs.readFileSync(iconPath))

function writeBmp24(filePath, width, height, getPixel) {
  const rowStride = Math.ceil((width * 3) / 4) * 4
  const pixelDataSize = rowStride * height
  const fileSize = 54 + pixelDataSize
  const buf = Buffer.alloc(fileSize, 0)

  // BMP File Header
  buf.write('BM', 0)
  buf.writeUInt32LE(fileSize, 2)
  buf.writeUInt32LE(54, 10)
  // DIB Header (BITMAPINFOHEADER)
  buf.writeUInt32LE(40, 14)
  buf.writeInt32LE(width, 18)
  buf.writeInt32LE(height, 22)
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(pixelDataSize, 34)

  // BMP stores rows bottom-to-top, BGR order
  for (let y = 0; y < height; y++) {
    const bmpRow = height - 1 - y
    const rowOffset = 54 + bmpRow * rowStride
    for (let x = 0; x < width; x++) {
      const [r, g, b] = getPixel(x, y)
      const idx = rowOffset + x * 3
      buf[idx] = b
      buf[idx + 1] = g
      buf[idx + 2] = r
    }
  }

  fs.writeFileSync(filePath, buf)
}

function sampleIcon(u, v) {
  const sx = Math.min(iconPng.width - 1, Math.max(0, Math.floor(u * iconPng.width)))
  const sy = Math.min(iconPng.height - 1, Math.max(0, Math.floor(v * iconPng.height)))
  const idx = (sy * iconPng.width + sx) * 4
  return [iconPng.data[idx], iconPng.data[idx + 1], iconPng.data[idx + 2], iconPng.data[idx + 3] / 255]
}

function blend(bg, fg, alpha) {
  return [
    Math.round(bg[0] * (1 - alpha) + fg[0] * alpha),
    Math.round(bg[1] * (1 - alpha) + fg[1] * alpha),
    Math.round(bg[2] * (1 - alpha) + fg[2] * alpha)
  ]
}

// 1. Sidebar: 164 x 314
writeBmp24(sidebarPath, 164, 314, (x, y) => {
  // Base Carbon Obsidian #0C0E0D with subtle olive glow at top
  const glow = Math.max(0, 1 - Math.hypot(x - 82, y - 92) / 140) * 0.22
  let col = blend([12, 14, 13], [85, 102, 57], glow)

  // Left 4px sage olive accent stripe
  if (x < 4) col = [85, 102, 57]
  // Bottom 3px accent bar
  if (y >= 311) col = [85, 102, 57]

  // Composite 92x92 icon at (36, 46)
  const ix = x - 36
  const iy = y - 46
  if (ix >= 0 && ix < 92 && iy >= 0 && iy < 92) {
    const [r, g, b, a] = sampleIcon(ix / 92, iy / 92)
    col = blend(col, [r, g, b], a)
  }

  return col
})

// 2. Header: 150 x 57
writeBmp24(headerPath, 150, 57, (x, y) => {
  let col = [19, 22, 20] // #131614
  if (y >= 55) col = [85, 102, 57]

  // Composite 38x38 icon on the right (100, 9)
  const ix = x - 100
  const iy = y - 9
  if (ix >= 0 && ix < 38 && iy >= 0 && iy < 38) {
    const [r, g, b, a] = sampleIcon(ix / 38, iy / 38)
    col = blend(col, [r, g, b], a)
  }

  return col
})

console.log('Generated installerSidebar.bmp and installerHeader.bmp')
