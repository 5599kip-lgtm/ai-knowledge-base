---
tags: [task]
updated: 2026-12
---
# Аналитика данных, SQL и BI

## Оптимальный пайплайн решения
1. **Ad-hoc анализ файлов (CSV/XLSX/Parquet):** [[Julius AI]] (если данные не секретные) или генерация Python-скриптов в [[Cursor]] / [[Aider]].
2. **Text-to-SQL поверх БД (Postgres, ClickHouse):** [[WrenAI]] (с семантическим слоем и MCP) или [[Vanna.ai]] (кастомный Python/RAG-бот).
3. **Постоянные дашборды и отчётность:** [[Yandex DataLens]] (стандарт в РФ без VPN) или [[Metabase]] (self-hosted open-source BI).

## Частые ошибки
* Считать агрегации и джойны в окне LLM-чата без выполнения SQL или Python-кода.
* Подключать Text-to-SQL к сырым таблицам без описания бизнес-метрик.
