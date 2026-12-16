import express, { Router } from "express";
import { promociones } from "./medios.controller.js";
import { CARPETA_AUDIOS_TICKETS, carpetaPromociones } from "./medios.service.js";

/**
 * Medios de la pantalla de turnos. Sin caché fuerte: las promociones se cambian copiando archivos, sin
 * desplegar; el navegador revalida con ETag.
 *   GET /medios/promociones                 lista del carrusel
 *   GET /medios/promociones/<archivo>       foto o video
 *   GET /medios/audios/tickets/t_<n>.mp3    audio del turno A<n>
 */
export const mediosRouter = Router();

const sinCacheFuerte = {
  index: false,
  dotfiles: "ignore",
  setHeaders(res: express.Response) {
    res.setHeader("Cache-Control", "no-cache");
  },
} as const;

mediosRouter.get("/promociones", promociones);
mediosRouter.use("/audios/tickets", express.static(CARPETA_AUDIOS_TICKETS, sinCacheFuerte));

const promos = carpetaPromociones();
if (promos) mediosRouter.use("/promociones", express.static(promos, sinCacheFuerte));
