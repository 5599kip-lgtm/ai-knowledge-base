# База знаний ИИ-инструментов

Единая система хранения, визуализации и актуализации ИИ-инструментов в открытом Markdown-формате.

## Быстрый старт

### 1. Публикация на GitHub и доступ с любых устройств (бесплатно)
1. Инициализируйте репозиторий в папке `ai-knowledge-base/` и отправьте на GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial AI Knowledge Base"
   git branch -M main
   git remote add origin <URL_ВАШЕГО_РЕПОЗИТОРИЯ>
   git push -u origin main
   ```
2. В настройках репозитория на GitHub откройте **Settings → Pages → Source: GitHub Actions**.
3. После каждого `git push` сайт с интерактивным графом, фильтрами и карточками автоматически собирается и обновляется по вашей ссылке `https://<username>.github.io/<repo>/`.

### 2. Подключение ИИ-Диспетчера (без платного API)
- **ChatGPT Plus / Claude Projects (телефон и браузер):**
  1. Подключите ваш GitHub-репозиторий (через GitHub-коннектор в проекте/чате).
  2. Скопируйте системную инструкцию из `vault/00_System/01_Промпт_ИИ_Диспетчера.md`.
  3. Укажите в качестве основного источника `AI_Encyclopedia_Full_RAG.md` (или `INDEX.md` + папку `vault/`).
- **В VS Code / Antigravity / Cursor / Claude Code:**
  Откройте эту папку — агенты автоматически прочитают `AGENTS.md`, `RULES.md` и `INDEX.md`.

### 3. Актуализация базы (ИИ-Ревизор)
- **На ПК (Antigravity / Cursor / VS Code с ChatGPT Plus):** дайте команду по инструкции `vault/00_System/02_Промпт_Ревизор_Обновления.md`.
- **Через Perplexity Pro:** используйте fallback-промпт из того же файла, затем передайте ответ агенту на ПК для обновления карточек.
- После правки любых `.md` файлов выполните:
  ```bash
  node scripts/build-kb.mjs
  ```
  Скрипт проверит ссылки, YAML-метаданные и обновит `AI_Encyclopedia_Full_RAG.md` + `web/public/data/kb.json`.

### 4. Локальный запуск веб-портала
```bash
cd web
npm install
npm run dev
```
