const fs = require('fs')
const path = require('path')
const { PNG } = require('pngjs')

const resDir = path.join(__dirname, '..', 'resources')
const masterPngPath = path.join(resDir, 'icon.png')
const masterBuffer = fs.readFileSync(masterPngPath)
const masterPng = PNG.sync.read(masterBuffer)
const masterSize = masterPng.width

console.log(`Loaded master icon (${masterSize}x${masterSize})`)

// Box-filtering / area-averaging downscaling
function resizeIcon(targetSize) {
  if (targetSize === masterSize) {
    return masterBuffer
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

const icoBuffer = createIco([16, 24, 32, 48, 64, 128, 256])
fs.writeFileSync(path.join(resDir, 'icon.ico'), icoBuffer)
fs.writeFileSync(path.join(resDir, 'tray.png'), resizeIcon(32))

console.log('Successfully generated resources/icon.ico and resources/tray.png')
