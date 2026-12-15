import { z } from "zod";

/**
 * Mensajes de validación de Zod en español. Configuración global: se carga primero desde
 * src/config/env.ts (que importan la app y los scripts) y desde el setup de vitest, antes de
 * cualquier validación. Los mensajes propios de cada schema no cambian.
 */
z.config(z.locales.es());
