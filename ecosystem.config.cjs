// pm2: la app en producción es UN proceso (este back) que sirve el front compilado y la API por HTTPS
// en un solo puerto. Lo arma y lo (re)inicia ./desplegar.sh; ver DESPLIEGUE.md.
//
// Lo que depende de dónde está instalado (puerto, rutas del front y de los certificados) vive acá. Los
// secretos (DATABASE_URL, WS_PERSONAS_*) y la impresora quedan en .env. Lo que se define acá gana sobre
// el .env: node --env-file no pisa variables que ya vienen del entorno.

const { resolve } = require("node:path");

const raiz = resolve(__dirname, "..");

module.exports = {
  apps: [
    {
      name: "el-halcon-sorteos",
      cwd: __dirname,
      script: "dist/server.js",
      node_args: "--env-file-if-exists=.env",
      // Un solo proceso: los turnos se ordenan en la base, pero no hay nada que ganar con más.
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      // Si se cae enseguida (por ejemplo, MySQL todavía no arrancó al prender la PC), reintenta
      // con esperas crecientes en lugar de rendirse.
      exp_backoff_restart_delay: 500,
      max_memory_restart: "300M",
      kill_timeout: 12000, // el server cierra ordenado en hasta 10 s
      time: true,
      env: {
        NODE_ENV: "production",
        HOST: "0.0.0.0",
        PORT: "4200",
        FRONT_DIST: resolve(raiz, "el-halcon-sorteos-front/dist/el-halcon-sorteos-front/browser"),
        HTTPS_CERT: resolve(raiz, "certs/servidor.pem"),
        HTTPS_KEY: resolve(raiz, "certs/servidor-key.pem"),
        // Fotos y videos del carrusel de la pantalla de turnos: se cambian copiando archivos.
        PROMOCIONES_DIR: resolve(raiz, "promociones"),
        LOG_LEVEL: "info",
      },
    },
  ],
};
