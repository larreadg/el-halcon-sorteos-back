import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { promociones } from "../medios.service.js";

const dir = mkdtempSync(join(tmpdir(), "medios-"));
mkdirSync(join(dir, "promociones"));
for (const n of ["10.jpg", "2.webp", "1 promo.MP4", "notas.txt", ".oculto.jpg", "3.png"]) {
  writeFileSync(join(dir, "promociones", n), "x");
}

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("medios.service promociones", () => {
  it("lista fotos y videos en orden numérico, sin otros archivos ni ocultos", async () => {
    expect(await promociones(join(dir, "promociones"))).toEqual([
      { archivo: "1 promo.MP4", tipo: "video" },
      { archivo: "2.webp", tipo: "imagen" },
      { archivo: "3.png", tipo: "imagen" },
      { archivo: "10.jpg", tipo: "imagen" },
    ]);
  });

  it("sin carpeta configurada o sin subcarpeta, ninguna", async () => {
    expect(await promociones(undefined)).toEqual([]);
    expect(await promociones(join(dir, "no-existe"))).toEqual([]);
  });
});
