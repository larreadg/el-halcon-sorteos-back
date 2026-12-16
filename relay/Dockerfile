# Relay de la pantalla de turnos pública. El contexto lo arma relay/desplegar.ps1:
#   package.json, package-lock.json  (este directorio)
#   dist/      back compilado (npm run build); se ejecuta solo dist/relay/servidor.js
#   front/     front compilado (dist/el-halcon-sorteos-front/browser)
#   audios/    audios/tickets y audios/efectos del back
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY dist ./dist
COPY front ./front
COPY audios ./audios
USER node
EXPOSE 3002
CMD ["node", "dist/relay/servidor.js"]
