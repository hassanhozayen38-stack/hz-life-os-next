FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server.mjs finance-share.mjs native-updates.mjs birthdays.mjs contacts.mjs devices.mjs legal.mjs ./
COPY web ./web
ENV NODE_ENV=production WEB_ROOT=/app/web
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
