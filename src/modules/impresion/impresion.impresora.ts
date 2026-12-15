import { spawn } from "node:child_process";
import { env } from "../../config/env.js";

const TIMEOUT_MS = 15_000;

/**
 * Manda los bytes a la cola de CUPS en modo raw (`lp -d <impresora> -o raw`), por stdin: sin archivo
 * temporal ni shell. Lanza si `lp` no existe, falla o no termina a tiempo.
 */
export function enviarACups(contenido: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const lp = spawn("lp", ["-d", env.PRINTER_NAME, "-o", "raw"], {
      stdio: ["pipe", "ignore", "pipe"],
      timeout: TIMEOUT_MS,
    });
    let errores = "";
    lp.stderr.on("data", (chunk: Buffer) => {
      errores += chunk.toString();
    });
    lp.on("error", reject);
    lp.on("close", (codigo, senal) => {
      if (codigo === 0) resolve();
      else reject(new Error(errores.trim() || `lp terminó con ${senal ?? `código ${codigo}`}`));
    });
    lp.stdin.end(contenido);
  });
}
