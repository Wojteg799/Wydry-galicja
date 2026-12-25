import { analyzeGpsTrack } from "./analyzer";
import { detectGpsFormat, parseFitBuffer, parseGpxString, parseTcxString } from "./parsers";
import type { AnalyzedTrack } from "./types";
import type { WorkerParseResponse } from "./gps.worker";

export async function parseGpsFileInBrowser(file: File): Promise<{
  analyzed: AnalyzedTrack;
  rawBuffer: ArrayBuffer;
}> {
  const rawBuffer = await file.arrayBuffer();

  // Próbujemy użyć Web Workera dla dużych plików, aby nie blokować interfejsu
  if (typeof Worker !== "undefined") {
    try {
      const analyzed = await new Promise<AnalyzedTrack>((resolve, reject) => {
        const worker = new Worker(new URL("./gps.worker.ts", import.meta.url));
        const requestId = Date.now();
        const timeout = setTimeout(() => {
          worker.terminate();
          reject(new Error("Przekroczono czas przetwarzania pliku w Web Workerze."));
        }, 25000);

        worker.onmessage = (e: MessageEvent<WorkerParseResponse>) => {
          if (e.data.id !== requestId) return;
          clearTimeout(timeout);
          worker.terminate();
          if (e.data.ok && e.data.data) {
            resolve(e.data.data);
          } else {
            reject(new Error(e.data.error ?? "Błąd parsowania pliku GPS."));
          }
        };

        worker.onerror = () => {
          clearTimeout(timeout);
          worker.terminate();
          reject(new Error("Web Worker fallback"));
        };

        const copyForWorker = rawBuffer.slice(0);
        worker.postMessage({ id: requestId, fileName: file.name, buffer: copyForWorker }, [
          copyForWorker,
        ]);
      });

      return { analyzed, rawBuffer };
    } catch (err) {
      if (err instanceof Error && err.message !== "Web Worker fallback") {
        // Jeśli to realny błąd formatu pliku, rzucamy dalej; w przeciwnym razie fallback na główny wątek
        if (err.message.includes("nie zawiera")) throw err;
      }
    }
  }

  // Fallback w głównym wątku
  const format = detectGpsFormat(file.name);
  let raw;
  if (format === "FIT") {
    raw = await parseFitBuffer(rawBuffer);
  } else {
    const text = new TextDecoder("utf-8").decode(rawBuffer);
    raw = format === "TCX" ? parseTcxString(text) : parseGpxString(text);
  }
  return { analyzed: analyzeGpsTrack(raw), rawBuffer };
}
