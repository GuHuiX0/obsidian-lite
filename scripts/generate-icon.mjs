import { mkdirSync, writeFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { deflateSync } from 'zlib'

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function encodeRgbaPng(width, height, rgba) {
  const stride = width * 4 + 1
  const raw = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride
    raw[rowStart] = 0 // Filter type None
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const compressed = deflateSync(raw, { level: 9 })

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function sdRoundedBox(x, y, cx, cy, hx, hy, rTL, rTR, rBR, rBL) {
  const px = x - cx
  const py = y - cy
  const r = px < 0 ? (py < 0 ? rTL : rBL) : py < 0 ? rTR : rBR
  const qx = Math.abs(px) - hx + r
  const qy = Math.abs(py) - hy + r
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r
}

function blendOver(dst, srcR, srcG, srcB, srcA) {
  if (srcA <= 0) return
  const outA = srcA + dst[3] * (1 - srcA)
  if (outA <= 1e-6) {
    dst[0] = dst[1] = dst[2] = dst[3] = 0
    return
  }
  dst[0] = (srcR * srcA + dst[0] * dst[3] * (1 - srcA)) / outA
  dst[1] = (srcG * srcA + dst[1] * dst[3] * (1 - srcA)) / outA
  dst[2] = (srcB * srcA + dst[2] * dst[3] * (1 - srcA)) / outA
  dst[3] = outA
}

function sampleIconPixel(x, y, pxSize) {
  const aa = Math.max(0.75 * pxSize, 0.0025)
  const cov = (sd) => clamp01(0.5 - sd / aa)
  const out = [0, 0, 0, 0]

  // 1. Dark Obsidian Squircle Badge
  const sdBadge = sdRoundedBox(x, y, 0.5, 0.5, 0.43, 0.43, 0.19, 0.19, 0.19, 0.19)
  const badgeCov = cov(sdBadge)
  if (badgeCov <= 0) return out

  const gradT = clamp01((x + y - 0.15) * 0.65)
  let bgR = lerp(31, 17, gradT)
  let bgG = lerp(29, 17, gradT)
  let bgB = lerp(46, 25, gradT)

  // Subtle top-left radial glow
  const glowDist = Math.hypot(x - 0.34, y - 0.28)
  const glow = clamp01(1 - glowDist / 0.55)
  bgR += glow * glow * 14
  bgG += glow * glow * 10
  bgB += glow * glow * 26

  // Crisp inner rim highlight
  const rimThickness = Math.max(pxSize * 1.25, 0.015)
  if (sdBadge > -rimThickness) {
    const rimFactor = clamp01(1 - Math.abs(sdBadge + rimThickness * 0.5) / (rimThickness * 0.6))
    const rimLit = clamp01(1.15 - (x + y) * 0.5)
    bgR = lerp(bgR, lerp(44, 78, rimLit), rimFactor * 0.8)
    bgG = lerp(bgG, lerp(40, 70, rimLit), rimFactor * 0.8)
    bgB = lerp(bgB, lerp(68, 122, rimLit), rimFactor * 0.8)
  }

  blendOver(out, bgR, bgG, bgB, badgeCov)

  // 2. Soft Page Drop Shadow on Badge
  const sdSheetShadow = Math.max(
    sdRoundedBox(x - 0.01, y - 0.022, 0.5, 0.5, 0.255, 0.31, 0.034, 0, 0.034, 0.034),
    (x - 0.01 - (y - 0.022) - 0.39) / Math.SQRT2
  )
  const shadowAlpha = clamp01(1 - sdSheetShadow / 0.05) * 0.42
  if (shadowAlpha > 0) {
    blendOver(out, 5, 5, 10, shadowAlpha * badgeCov)
  }

  // 3. Folded Note Sheet (Pearl White with top-right 45deg cut)
  const sdSheetBox = sdRoundedBox(x, y, 0.5, 0.5, 0.255, 0.31, 0.034, 0, 0.034, 0.034)
  const sdSheetCut = (x - y - 0.39) / Math.SQRT2
  const sdSheet = Math.max(sdSheetBox, sdSheetCut)
  const sheetCov = cov(sdSheet)

  if (sheetCov > 0) {
    const pT = clamp01((y - 0.19) / 0.62)
    let pR = lerp(248, 223, pT)
    let pG = lerp(247, 220, pT)
    let pB = lerp(253, 242, pT)

    // Subtle shadow underneath the top-right fold crease
    if (x >= 0.58 && y >= 0.355 && y <= 0.39) {
      const creaseFade = clamp01(1 - (y - 0.355) / 0.035) * clamp01((x - 0.58) / 0.02)
      pR = lerp(pR, 175, creaseFade * 0.45)
      pG = lerp(pG, 168, creaseFade * 0.45)
      pB = lerp(pB, 212, creaseFade * 0.45)
    }

    blendOver(out, pR, pG, pB, sheetCov)

    // Two clean note content bars on lower half of sheet
    const sdBar1 = sdRoundedBox(x, y, 0.495, 0.655, 0.165, 0.018, 0.014, 0.014, 0.014, 0.014)
    const sdBar2 = sdRoundedBox(x, y, 0.445, 0.72, 0.115, 0.018, 0.014, 0.014, 0.014, 0.014)
    const barCov = Math.max(cov(sdBar1), cov(sdBar2))
    if (barCov > 0) {
      blendOver(out, 178, 171, 214, barCov * sheetCov * 0.82)
    }
  }

  // 4. Dog-Ear Fold Flap (Top-right corner triangle)
  const sdFold = Math.max(
    Math.max(0.585 - x, y - 0.36),
    (x - y - 0.39) / Math.SQRT2
  )
  const foldCov = cov(sdFold)
  if (foldCov > 0) {
    const fT = clamp01((x - 0.585 + (y - 0.19)) / 0.34)
    const fR = lerp(200, 146, fT)
    const fG = lerp(188, 128, fT)
    const fB = lerp(255, 250, fT)
    blendOver(out, fR, fG, fB, foldCov)
  }

  // 5. Bookmark Ribbon (Electric Violet with crisp inverted-V bottom notch)
  const sdRibbonRect = sdRoundedBox(x, y, 0.405, 0.365, 0.075, 0.215, 0.014, 0.014, 0, 0)
  const notchNorm = Math.hypot(0.075, 0.085)
  const sdNotchCut = ((y - 0.495) * 0.075 - Math.abs(x - 0.405) * 0.085) / notchNorm
  const sdRibbon = Math.max(sdRibbonRect, sdNotchCut)
  const ribbonCov = cov(sdRibbon)

  if (ribbonCov > 0) {
    const rT = clamp01((y - 0.15) / 0.43)
    const rR = lerp(154, 102, rT)
    const rG = lerp(134, 78, rT)
    const rB = lerp(255, 236, rT)
    blendOver(out, rR, rG, rB, ribbonCov)
  }

  return out
}

function renderIconRgba(size) {
  const rgba = Buffer.alloc(size * size * 4)
  const sub = 4
  const invSub = 1 / sub
  const pxSize = 1 / size

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0

      for (let sy = 0; sy < sub; sy++) {
        const y = (py + (sy + 0.5) * invSub) * pxSize
        for (let sx = 0; sx < sub; sx++) {
          const x = (px + (sx + 0.5) * invSub) * pxSize
          const sample = sampleIconPixel(x, y, pxSize)
          const sa = sample[3]
          r += sample[0] * sa
          g += sample[1] * sa
          b += sample[2] * sa
          a += sa
        }
      }

      const norm = 1 / (sub * sub)
      const alpha = a * norm
      const idx = (py * size + px) * 4
      if (alpha > 1e-6) {
        rgba[idx] = Math.min(255, Math.round((r * norm) / alpha))
        rgba[idx + 1] = Math.min(255, Math.round((g * norm) / alpha))
        rgba[idx + 2] = Math.min(255, Math.round((b * norm) / alpha))
        rgba[idx + 3] = Math.min(255, Math.round(alpha * 255))
      }
    }
  }

  return rgba
}

function buildIcoFromPngs(entries) {
  const count = entries.length
  const headerSize = 6
  const dirEntrySize = 16
  let offset = headerSize + count * dirEntrySize

  const header = Buffer.alloc(headerSize)
  header.writeUInt16LE(0, 0) // Reserved
  header.writeUInt16LE(1, 2) // Type: 1 = ICO
  header.writeUInt16LE(count, 4)

  const dirBuffers = []
  const dataBuffers = []

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(dirEntrySize)
    dir[0] = size >= 256 ? 0 : size
    dir[1] = size >= 256 ? 0 : size
    dir[2] = 0
    dir[3] = 0
    dir.writeUInt16LE(1, 4) // Color planes
    dir.writeUInt16LE(32, 6) // Bits per pixel
    dir.writeUInt32LE(png.length, 8)
    dir.writeUInt32LE(offset, 12)
    dirBuffers.push(dir)
    dataBuffers.push(png)
    offset += png.length
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers])
}

export function generateIcons(outDir) {
  mkdirSync(outDir, { recursive: true })
  const sizes = [16, 32, 48, 256]
  const pngEntries = sizes.map((size) => ({
    size,
    png: encodeRgbaPng(size, size, renderIconRgba(size))
  }))

  const png256 = pngEntries[pngEntries.length - 1].png
  const icoBuffer = buildIcoFromPngs(pngEntries)

  const pngPath = path.join(outDir, 'icon.png')
  const icoPath = path.join(outDir, 'icon.ico')
  writeFileSync(pngPath, png256)
  writeFileSync(icoPath, icoBuffer)

  return { pngPath, icoPath, sizes }
}

const isCli =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isCli) {
  const targetDir = path.resolve(process.cwd(), 'out/assets')
  const res = generateIcons(targetDir)
  console.log(`Generated ${res.pngPath} and ${res.icoPath} (${res.sizes.join(', ')}px)`)
}
