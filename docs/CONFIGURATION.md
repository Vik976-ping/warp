# Настройка / Configuration

Все переменные необязательны.

| Переменная | По умолчанию | Назначение |
|------------|--------------|------------|
| `RATE_LIMIT_PER_MINUTE` | `20` | Сколько запросов в минуту на один IP принимает `/api/generate`. `0` — без ограничения. Счётчик хранится в памяти процесса: в Docker он точный, на Vercel/Netlify — для каждого инстанса отдельно. IP берётся из `cf-connecting-ip`, `x-real-ip` или `x-forwarded-for`, поэтому сервис нужно держать за прокси, который эти заголовки выставляет сам. |
| `CORS_ORIGIN` | `*` | Значение `Access-Control-Allow-Origin` для API. Для своего сайта укажите его адрес, например `https://warp.example.com`. |
| `MASQUE_SNI` | `4pda.to` | SNI в профилях MASQUE. |
| `CF_API_TIMEOUT_MS` | `10000` | Таймаут запроса к API Cloudflare. |
| `NEXT_PUBLIC_EXTRA_ENDPOINTS` | пусто | Свои endpoint в списке «Конечная точка» (см. ниже). Читается при сборке: после изменения проект нужно пересобрать. |

## Свои endpoint по странам

Страну выхода WARP определяет Cloudflare (ближайший к вам дата-центр), а не конфиг, поэтому подпись страны — это ваша пометка. Добавляйте только те endpoint, которые вы проверили: подключились и посмотрели, какой IP и страну показывает сайт проверки.

```bash
NEXT_PUBLIC_EXTRA_ENDPOINTS='[{"id":"nl-1","label":"Нидерланды #1","value":"203.0.113.5:2408","flag":"NL"}]'
```

Поля: `id` (латиница, цифры и дефис, до 32 символов), `label` (до 40 символов), `value` (`host:port`), `flag` (двухбуквенный код страны, необязательно). Некорректные записи пропускаются. Пример выше подставлен для иллюстрации, адрес `203.0.113.5` — из тестового диапазона.

Для Docker переменную нужно передать при сборке: `docker build --build-arg NEXT_PUBLIC_EXTRA_ENDPOINTS='...' .` и добавить в Dockerfile строки `ARG NEXT_PUBLIC_EXTRA_ENDPOINTS` и `ENV NEXT_PUBLIC_EXTRA_ENDPOINTS=$NEXT_PUBLIC_EXTRA_ENDPOINTS` перед `RUN npm run build`. На Vercel и Netlify достаточно добавить переменную в настройках проекта.

## Cloudflare Workers и Netlify

Встроенного ограничения запросов в этих обработчиках нет. На Cloudflare включите правило Rate Limiting в панели для пути `/api/generate`.
