import { analyzeGpsTrack } from "./analyzer";
import { detectGpsFormat, parseFitBuffer, parseGpxString, parseTcxString } from "./parsers";

export interface WorkerParseRequest {
  id: number;
  fileName: string;
  buffer: ArrayBuffer;
}

export interface WorkerParseResponse {
  id: number;
  ok: boolean;
  data?: ReturnType<typeof analyzeGpsTrack>;
  error?: string;
}

self.onmessage = async (event: MessageEvent<WorkerParseRequest>) => {
  const { id, fileName, buffer } = event.data;
  try {
    const format = detectGpsFormat(fileName);
    let raw;
    if (format === "FIT") {
      raw = await parseFitBuffer(buffer);
    } else {
      const text = new TextDecoder("utf-8").decode(buffer);
      raw = format === "TCX" ? parseTcxString(text) : parseGpxString(text);
    }
    const analyzed = analyzeGpsTrack(raw);
    const msg: WorkerParseResponse = { id, ok: true, data: analyzed };
    self.postMessage(msg);
  } catch (err) {
    const msg: WorkerParseResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : "Nie udało się przeanalizować pliku GPS.",
    };
    self.postMessage(msg);
  }
};
