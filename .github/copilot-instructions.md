# AI Content Studio — Инструкции для Copilot

## Обязательный workflow при старте чата
1. Прочитай `/memories/repo/kling-studio.md` — там полный контекст проекта, архитектура, roadmap, iteration log
2. Если пользователь даёт задачу — сразу создай план и начинай работать
3. Не предлагай варианты — выбирай оптимальный и делай
4. В конце каждой крупной итерации обнови `/memories/repo/kling-studio.md`:
   - Состояние модулей в таблице
   - Roadmap (что готово / что осталось)  
   - Iteration log (новая строка)

## Проект
- Путь: `c:\Users\betty\shortcut\kling-studio`
- Стек: Next.js 16.1.6, React 19, Tailwind v4, TypeScript, SQLite, Lucide
- Dev: `npm run dev` из директории проекта
- UI на русском

## Стиль кода
- TypeScript strict — никаких `any`
- Все компоненты в `src/components/`, все API-хелперы в `src/lib/`
- API routes в `src/app/api/`
- CSS: использовать CSS-переменные из globals.css (--bg, --text, --accent и т.д.)
- Tailwind классы + CSS-классы из globals.css (card, btn, badge и т.д.)
- React 19 features: `useEffectEvent`, `startTransition`
