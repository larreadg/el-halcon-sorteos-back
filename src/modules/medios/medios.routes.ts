import { Router } from "express";
import { medioEstatico } from "../../lib/promociones.js";
import { promociones } from "./medios.controller.js";
import { CARPETA_AUDIOS_TICKETS, carpetaPromociones } from "./medios.service.js";

/**
 * Medios de la pantalla de turnos (el relay público, src/relay, expone los mismos):
 *   GET /medios/promociones                 lista del carrusel
 *   GET /medios/promociones/<archivo>       foto o video
 *   GET /medios/audios/tickets/t_<n>.mp3    audio del turno A<n>
 */
export const mediosRouter = Router();

mediosRouter.get("/promociones", promociones);
mediosRouter.use("/audios/tickets", medioEstatico(CARPETA_AUDIOS_TICKETS));

const promos = carpetaPromociones();
if (promos) mediosRouter.use("/promociones", medioEstatico(promos));
