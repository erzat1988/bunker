# Virtuozzo PaaS немесе кез келген Docker хостинг үшін. Тек бір дана іске қосыңыз.
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js game.js content.js ./
COPY public ./public
COPY pana ./pana
COPY party ./party
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
