ВАЖНО: для публикации на Cloudflare используй инструкцию CLOUDFLARE-DEPLOY.md.

В Cloudflare используется worker/index.js, а не server/index.js.
Frontend собирается командой npm run build.
Перед Deploy обязательно:
1. Создать D1 базу sondfy-db.
2. Создать R2 bucket sondfy-files.
3. В wrangler.toml заменить REPLACE_WITH_D1_DATABASE_ID на Database ID.
4. Выполнить D1 migration из раздела migrations.
5. Добавить Worker Secrets: JWT_SECRET (обязательно), AUDIUS_API_KEY (по желанию), SOUNDCLOUD_CLIENT_ID (по желанию), SPOTIFY_CLIENT_ID и SPOTIFY_CLIENT_SECRET (по желанию).
6. В GitHub/Cloudflare указать Build command: npm run build; Deploy command: npx wrangler deploy.

Подробные шаги находятся в CLOUDFLARE-DEPLOY.md.
Не загружай .env и не публикуй секреты в GitHub.
