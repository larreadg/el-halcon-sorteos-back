import { Router } from "express";
import { ciudadRouter } from "./modules/ciudad/ciudad.routes.js";
import { clienteRouter } from "./modules/cliente/cliente.routes.js";
import { cuponesDeClienteRouter } from "./modules/cupon/cupon.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { impresionRouter } from "./modules/impresion/impresion.routes.js";

/** Registro de los routers de cada módulo. */
export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/ciudades", ciudadRouter);
apiRouter.use("/clientes/:id/cupones", cuponesDeClienteRouter);
apiRouter.use("/clientes", clienteRouter);
apiRouter.use("/cupones/:id/imprimir", impresionRouter);
