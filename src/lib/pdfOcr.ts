export async function runPageOcr(
  canvas: HTMLCanvasElement,
  onProgress?: (pct: number) => void,
): Promise<string> {
  if (!canvas.width || !canvas.height)
    throw Error('Wait for the page to finish rendering.');
  onProgress?.(0);
  const snapshot = document.createElement('canvas');
  snapshot.width = canvas.width;
  snapshot.height = canvas.height;
  snapshot.getContext('2d')!.drawImage(canvas, 0, 0);
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text')
        onProgress?.(Math.round(m.progress * 100));
    },
  });
  try {
    const { data } = await worker.recognize(snapshot);
    onProgress?.(100);
    return data.text.trim();
  } finally {
    await worker.terminate();
    snapshot.width = 0;
  }
}
