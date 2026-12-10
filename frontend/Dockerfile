# build do React
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# NGINX servindo os estáticos
FROM nginx:1.27-alpine

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

# backend
ENV BACKEND_HOST=backend
ENV BACKEND_PORT=3000

EXPOSE 80