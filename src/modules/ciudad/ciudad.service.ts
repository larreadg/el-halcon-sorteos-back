import * as ciudadModel from "./ciudad.model.js";

/** Lista corta y fija (las ciudades del país): sin paginar. */
export function listar() {
  return ciudadModel.listar();
}
