"""Genera los audios de los turnos para la pantalla: tickets/t_<n>.mp3 = "¡A!" + el número.

Voz neuronal de Microsoft (edge-tts, necesita internet solo para generar). A cada parte se le recorta
el silencio de los bordes y se pegan sin pausa. Los mp3 quedan en el repo: en el kiosco no se generan.

    python -m venv .venv && .venv/bin/pip install edge-tts miniaudio lameenc
    .venv/bin/python audios/generar.py --hasta 500        # (Windows: .venv\\Scripts\\python)

Opciones: --desde N --hasta N --pausa SEGUNDOS (0 = sin pausa) --forzar (rehace los existentes).
"""
import argparse
import array
import asyncio
import tempfile
from pathlib import Path

import edge_tts
import lameenc
import miniaudio

VOZ = "es-PY-MarioNeural"
VELOCIDAD = "-5%"
VOLUMEN = "+25%"
TONO = "+0Hz"
LETRA = "¡A!"

RATE = 24000
UMBRAL = 400  # amplitud (de 32767) por debajo de la cual se considera silencio
MARGEN = int(0.05 * RATE)  # 50 ms de aire antes y después de cada parte
COLA = int(0.3 * RATE)  # silencio al principio y al final del archivo
SALIDA = Path(__file__).resolve().parent / "tickets"


async def sintetizar(texto: str, destino: Path) -> None:
    for intento in range(4):
        try:
            await edge_tts.Communicate(texto, VOZ, rate=VELOCIDAD, volume=VOLUMEN, pitch=TONO).save(str(destino))
            return
        except Exception:  # noqa: BLE001 - el servicio a veces corta: se reintenta
            if intento == 3:
                raise
            await asyncio.sleep(2 * (intento + 1))


def pcm(ruta: Path) -> array.array:
    d = miniaudio.decode_file(str(ruta), output_format=miniaudio.SampleFormat.SIGNED16, nchannels=1, sample_rate=RATE)
    return array.array("h", d.samples)


def recortar(m: array.array) -> array.array:
    voz = [i for i, v in enumerate(m) if abs(v) > UMBRAL]
    if not voz:
        return m
    return m[max(0, voz[0] - MARGEN) : min(len(m), voz[-1] + MARGEN)]


def mp3(muestras: array.array) -> bytes:
    enc = lameenc.Encoder()
    enc.set_bit_rate(64)
    enc.set_in_sample_rate(RATE)
    enc.set_channels(1)
    enc.set_quality(2)
    return enc.encode(muestras.tobytes()) + enc.flush()


async def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--desde", type=int, default=1)
    p.add_argument("--hasta", type=int, default=500)
    p.add_argument("--pausa", type=float, default=0.0)
    p.add_argument("--forzar", action="store_true")
    a = p.parse_args()

    SALIDA.mkdir(parents=True, exist_ok=True)
    silencio = lambda n: array.array("h", [0]) * n  # noqa: E731

    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        await sintetizar(LETRA, tmp / "letra.mp3")
        letra = recortar(pcm(tmp / "letra.mp3"))
        limite = asyncio.Semaphore(6)

        async def uno(n: int) -> None:
            destino = SALIDA / f"t_{n}.mp3"
            if destino.exists() and not a.forzar:
                return
            async with limite:
                parte = tmp / f"n{n}.mp3"
                await sintetizar(f"{n}.", parte)
            numero = recortar(pcm(parte))
            todo = silencio(COLA) + letra + silencio(int(a.pausa * RATE)) + numero + silencio(COLA)
            destino.write_bytes(mp3(todo))
            print(destino.name, flush=True)

        await asyncio.gather(*(uno(n) for n in range(a.desde, a.hasta + 1)))


if __name__ == "__main__":
    asyncio.run(main())
