import { Router } from "express";
import { listarCiudades } from "./ciudad.controller.js";

export const ciudadRouter = Router();

ciudadRouter.get("/", listarCiudades);
