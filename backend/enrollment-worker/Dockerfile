FROM oven/bun:latest

WORKDIR /app

COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile || bun install

COPY . .

CMD ["sh", "-c", "bun db:push && bun db:seed && bun src/index.ts"]
