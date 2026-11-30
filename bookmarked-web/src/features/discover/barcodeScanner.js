/**
 * A BarcodeDetector for book barcodes (EAN-13). Uses the browser's own when it has one
 * (Chrome on Android, Safari 17+), otherwise the ZXing WebAssembly ponyfill, loaded
 * only when someone opens the scanner. The .wasm file is served from our own origin.
 */
const FORMATS = ['ean_13']

export async function createBookBarcodeDetector() {
  const Native = globalThis.BarcodeDetector
  if (Native) {
    try {
      const supported = await Native.getSupportedFormats()
      if (supported.includes('ean_13')) return new Native({ formats: FORMATS })
    } catch {
      // fall through to the ponyfill
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({
    overrides: {
      locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
    },
  })
  return new BarcodeDetector({ formats: FORMATS })
}

/** Why the camera couldn't start, in words a reader can act on. */
export function cameraProblem(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return { kind: 'denied', text: 'Camera access was blocked. Allow the camera for this site in your browser settings, or type the ISBN instead.' }
    case 'NotFoundError':
    case 'OverconstrainedError':
      return { kind: 'none', text: "We couldn't find a camera on this device. Type the ISBN from the back cover instead." }
    case 'NotReadableError':
      return { kind: 'busy', text: 'Another app is using the camera. Close it and try again, or type the ISBN.' }
    default:
      return { kind: 'error', text: "The camera didn't start. Type the ISBN instead." }
  }
}
