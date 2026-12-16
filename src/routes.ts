import { Router } from "express";
import { ciudadRouter } from "./modules/ciudad/ciudad.routes.js";
import { clienteRouter } from "./modules/cliente/cliente.routes.js";
import { cuponesDeClienteRouter } from "./modules/cupon/cupon.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { impresionRouter } from "./modules/impresion/impresion.routes.js";
import { mediosRouter } from "./modules/medios/medios.routes.js";
import { pcRouter } from "./modules/pc/pc.routes.js";
import { turnoRouter } from "./modules/turno/turno.routes.js";

/** Registro de los routers de cada módulo. */
export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/ciudades", ciudadRouter);
apiRouter.use("/clientes/:id/cupones", cuponesDeClienteRouter);
apiRouter.use("/clientes", clienteRouter);
apiRouter.use("/cupones/:id/imprimir", impresionRouter);
apiRouter.use("/turnos/pcs", pcRouter);
apiRouter.use("/turnos", turnoRouter);
apiRouter.use("/medios", mediosRouter);
