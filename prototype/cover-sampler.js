export const stripHeight = 81
function surface(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

// Logos covers are drawable but not readable. Darken and lighten compute the
// smaller and larger channel values entirely in the browser's compositor.
// median(a,b,c) = max(min(a,b), min(max(a,b),c)).
function median(image, width, offsets) {
  const { height } = image
  const low = surface(width, height)
  const high = surface(width, height)
  if (!low || !high) return null
  function paint(ctx, sample, mode) {
    ctx.globalCompositeOperation = mode
    ctx.drawImage(image, ...offsets[sample])
  }
  paint(low, 0, 'source-over')
  paint(low, 1, 'darken')
  paint(high, 0, 'source-over')
  paint(high, 1, 'lighten')
  paint(high, 2, 'darken')
  low.globalCompositeOperation = 'lighten'
  low.drawImage(high.canvas, 0, 0)
  return low.canvas
}

export function sampleCover(image, position = null) {
  const { naturalWidth: width, naturalHeight: height } = image
  if (position !== null) {
    // Keep the exact column the reader picked, even at either edge.
    const ctx = surface(1, Math.min(320, height))
    if (!ctx) return null
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(image, Math.round(((width - 1) * position) / 100), 0, 1, height, 0, 0, 1, ctx.canvas.height)
    return { canvas: ctx.canvas, position }
  }

  // Reduce groups of three across the jacket at every height.
  // This rejects isolated trim and lettering while keeping the jacket's bands.
  const ctx = surface(27, stripHeight)
  if (!ctx) return null
  // The cover preview uses paper behind transparent artwork.
  ctx.fillStyle = '#f8f6f0'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
  let strip = ctx.canvas
  for (const columns of [9, 3, 1]) {
    strip = median(strip, columns, [
      [0, 0],
      [-columns, 0],
      [-2 * columns, 0],
    ])
    if (!strip) return null
  }
  // A horizontal line through a title can cover most of the width. Compare
  // nearby rows to remove short streaks without rounding off a colour change.
  const smooth = median(strip, 1, [
    [0, 0],
    [0, -1],
    [0, 1],
  ])
  const canvas =
    smooth &&
    median(smooth, 1, [
      [0, 0],
      [0, -3],
      [0, 3],
    ])
  return canvas && { canvas, position }
}
