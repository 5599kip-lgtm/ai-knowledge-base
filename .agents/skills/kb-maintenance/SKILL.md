---
name: kb-maintenance
description: >-
  Use when adding, updating, or auditing AI tool cards in vault/02_Tools/,
  rebuilding AI_Encyclopedia_Full_RAG.md and web/public/data/kb.json, or archiving
  solved pipelines into projects/.
---

# Обслуживание Базы знаний ИИ-инструментов

## Шаги
1. Перед правками проверь `INDEX.md` и `RULES.md`.
2. У каждой карточки в `vault/02_Tools/` заполни обязательные YAML-поля:
   `id`, `type`, `category`, `secondary_category`, `tool_type`, `domains`, `tasks`, `pricing`, `rf_access`, `updated`, `tags`.
3. Готовые пайплайны и кейсы сохраняй в `projects/` по шаблону `projects/_TEMPLATE.md`, не смешивая их с `vault/02_Tools/`.
4. После любых правок выполни валидацию и пересборку из корня репозитория:
   `node scripts/build-kb.mjs`
   Убедись, что нет предупреждений о битых `[[вики-ссылках]]` и пустых полях.
5. Если менялся интерфейс `web/`, проверь сборку:
   `cd web && npm run build`
