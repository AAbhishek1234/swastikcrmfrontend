FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm i --legacy-peer-deps

COPY . .

ARG NEXT_PUBLIC_BACKEND_URL=http://localhost:5000
ENV NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL
ENV NODE_ENV=production
ENV PORT=80

RUN npm run build

EXPOSE 80

CMD ["npm", "start"]
