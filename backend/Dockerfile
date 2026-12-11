FROM node:22-alpine AS production
WORKDIR /app
RUN addgroup -S parkpulse && adduser -S parkpulse -G parkpulse
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
USER parkpulse
ENV NODE_ENV=production
EXPOSE 5001
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:5001/api/health || exit 1
CMD ["node","src/server.js"]
