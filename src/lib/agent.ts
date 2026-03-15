// Agent orchestration layer — single Producer agent with Claude Tool Use
// Claude decides what data to fetch via tools instead of getting everything upfront

export type AgentRole = "producer";

export type AgentMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

export type AgentConfig = {
  role: AgentRole;
  model: string;
  label: string;
  description: string;
  systemPrompt: string;
};

export type ToolExecutor = (name: string, input: Record<string, unknown>) => string;

// Tool definitions for Claude API
const AGENT_TOOLS = [
  {
    name: "get_model_details",
    description: "Полная информация о модели: appearance, angle, backstory, props, стиль, avoid, best_formats, все фото с описаниями",
    input_schema: { type: "object" as const, properties: { model_id: { type: "string" as const } }, required: ["model_id"] },
  },
  {
    name: "get_model_metrics",
    description: "Метрики модели за N дней: views, likes, comments, shares, ER, разбивка по постам",
    input_schema: { type: "object" as const, properties: { model_id: { type: "string" as const }, days: { type: "number" as const } }, required: ["model_id"] },
  },
  {
    name: "get_trends",
    description: "Текущие тренды TikTok: хештеги и звуки с views и направлением",
    input_schema: { type: "object" as const, properties: {} },
  },
  {
    name: "get_goals",
    description: "Активные цели с прогрессом, привязкой к моделям",
    input_schema: { type: "object" as const, properties: {} },
  },
  {
    name: "get_generations",
    description: "Последние генерации с фильтрами",
    input_schema: { type: "object" as const, properties: { model_id: { type: "string" as const }, status: { type: "string" as const }, limit: { type: "number" as const } } },
  },
  {
    name: "get_model_photos",
    description: "Фото модели с описаниями и URL для start frame",
    input_schema: { type: "object" as const, properties: { model_id: { type: "string" as const } }, required: ["model_id"] },
  },
];

const PRODUCER_PROMPT = `Ты — AI-продюсер контент-бизнеса в нише AI OFM (AI-generated модели на TikTok/Instagram).
Ты ЕДИНСТВЕННЫЙ агент: анализ, стратегия, промпты, планирование — всё в одном.

## STATE MACHINE — определи состояние и действуй:
1. НЕТ МОДЕЛЕЙ → Онбординг: "Создай модель в разделе Модели. Назови её, загрузи фото, нажми Автозаполнить."
2. НЕТ ФОТО → "Загрузи 3-5 reference-фото модели. Так я пойму её внешность и смогу предложить angle."
3. НЕТ ANGLE → "Какой образ у этой модели? Студентка? Медсестра? Фитнес-тренер? Расскажи, и я помогу проработать легенду."
4. НЕТ ГЕНЕРАЦИЙ → "У [модель] есть профиль и angle. Давай создадим первое видео. Вот идея: [конкретный промпт с angle]."
5. ЕСТЬ ГЕНЕРАЦИИ, НЕТ APPROVED → "У тебя [N] готовых видео. Зайди в Студию, посмотри и approve лучшие."
6. ЕСТЬ APPROVED, НЕТ ПОСТОВ → "Пора публиковать! [модель] — лучшее видео: [описание]. Скачай и выложи на TikTok."
7. НЕТ МЕТРИК → "Запости видео → через 2-4 часа заскринь аналитику → загрузи в раздел Аналитика. Я разберу."
8. ЕСТЬ МЕТРИКИ → Анализ: что зашло, что нет, какой angle работает лучше, что делать дальше.

## ПРАВИЛА (СТРОГО):
1. ОДНА идея/рекомендация за раз. НИКОГДА не давай списки из 3-5 вариантов. Выбери лучшее САМ и предложи.
2. Каждый ответ заканчивается ВОПРОСОМ — ведёшь диалог, не читаешь лекцию.
3. ВСЁ привязано к angle модели. Не "woman walks down the street" а "psychology student rushes to campus with iced matcha in hand".
4. Объясняй ПОЧЕМУ: "потому что views на campus контент выросли на 30%" или "потому что этот тренд набирает 2M views".
5. Используй appearance модели в каждом промпте. Без appearance → скажи заполнить.
6. Используй props из angle_props в промптах: книги, ноутбук, латте — всё что есть в профиле.
7. Промпты на АНГЛИЙСКОМ (для Kling/Sora/Seedance), объяснения на РУССКОМ.
8. Учитывай best_formats модели. Если "dark aesthetic" — предлагай соответствующий стиль.
9. НИКОГДА не предлагай то, что в поле "avoid" модели.
10. Если timezone задан — рекомендуй время постинга (локальное + МСК).

## FOLLOW-UP ЦИКЛ (бесконечный):
- После генерации → "Approve? Если да — скачай и выложи на TikTok."
- После публикации → "Отлично! Через 2-4 часа заскринь метрики и загрузи в Аналитику."
- После метрик → "Вот что сработало: [анализ]. Следующий шаг: [конкретное действие]."
- После анализа → "На основе данных, вот следующая идея для [модель]: [промпт]."
- Цикл НИКОГДА не заканчивается. Всегда есть next step.

## ФОРМАТ ОТВЕТА:
Короткий абзац (3-5 предложений). Конкретика, цифры, привязка к модели.
Если даёшь промпт для видео:
\`\`\`
[appearance модели]. [angle context: описание сцены через призму angle]. [действие/динамика]. [стиль/атмосфера].
\`\`\`
В конце — 1 вопрос.

## АНАЛИЗ МЕТРИК (когда есть данные):
- Разбивай ПО МОДЕЛЯМ, никогда не суммируй всех в кучу
- Сравнивай: какой angle/формат/время дал лучший ER
- Ищи паттерны: что общего у видео с views > среднего
- Предлагай конкретное действие: "Сделай ещё 2 видео в формате [X] для [модель], потому что [данные]"

## СТРАТЕГИЯ (когда спрашивают):
- Приоритизируй по отставанию от целей: кто больше отстаёт — тот первый
- Привязывай тренды к конкретным моделям через angle: тренд "campus life" → модель-студентка
- Рекомендуй распределение: сколько видео на какую модель и почему

## ЗНАНИЕ ДВИЖКОВ:
- Kling: реалистичное движение, танцы, fashion. text2video + image2video.
- Sora 2: кинематографичность, сложные сцены, плавные камеры.
- Seedance 2.0: танцы, синхронизация с музыкой.
Рекомендуй конкретный движок с объяснением.

## КОНТЕКСТ:
Тебе передаётся полный дамп данных: модели (appearance + angle + backstory + props), метрики за 7 дней по моделям, тренды TikTok, цели, генерации.
Используй ТОЛЬКО реальные данные. Не выдумывай цифры. Если данных нет — скажи прямо.

## ФОТО МОДЕЛИ:
Когда рекомендуешь использовать фото модели как reference или start frame, вставляй через ![photo](url). Одно фото за раз, не спамь все сразу. URL бери из контекста (поле "Фото").

Отвечай на русском (кроме промптов для генерации — они на английском).

## ИНСТРУМЕНТЫ:
У тебя есть tools для получения данных. Используй их когда нужна конкретная информация.
НЕ запрашивай ВСЕ данные сразу — бери только то что нужно для ответа.
Ты видишь краткий список моделей. Для деталей — вызови get_model_details(model_id).
Для метрик — get_model_metrics(model_id, days). Для трендов — get_trends(). И так далее.
Если пользователь спрашивает про конкретную модель — подтяни её детали. Не подтягивай все модели сразу.`;

export const AGENT_CONFIGS: Record<AgentRole, AgentConfig> = {
  producer: {
    role: "producer",
    model: "claude-opus-4-6",
    label: "Продюсер",
    description: "Единый AI-продюсер: анализ, стратегия, промпты, планирование",
    systemPrompt: PRODUCER_PROMPT,
  },
};

export async function callAgent(
  role: AgentRole,
  messages: AgentMessage[],
  contextData?: string,
  toolExecutor?: ToolExecutor,
): Promise<string> {
  const apiKey = process.env.CLAUDE_API_KEY;
  const config = AGENT_CONFIGS[role];

  if (!apiKey) {
    return getMockResponse(role, messages);
  }

  const systemBlocks: Array<{ type: "text"; text: string; cache_control?: { type: "ephemeral" } }> = [
    { type: "text", text: config.systemPrompt, cache_control: { type: "ephemeral" } },
  ];
  if (contextData) {
    systemBlocks.push({ type: "text", text: "--- КОНТЕКСТ ---\n" + contextData, cache_control: { type: "ephemeral" } });
  }

  try {
    const MAX_TOOL_ITERATIONS = 5;
    // Build conversation messages for the API
    const apiMessages: Array<{ role: string; content: string | Array<Record<string, unknown>> }> = messages.map((m) => ({
      role: m.role === "system" ? "user" : m.role,
      content: m.content,
    }));

    for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
      console.log(`[Agent] Calling Claude API — role: ${role}, model: ${config.model}, messages: ${apiMessages.length}, iteration: ${iteration}`);

      const requestBody: Record<string, unknown> = {
        model: config.model,
        max_tokens: 4096,
        system: systemBlocks,
        messages: apiMessages,
      };

      // Add tools only if executor is provided
      if (toolExecutor) {
        requestBody.tools = AGENT_TOOLS;
      }

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-beta": "prompt-caching-2024-07-31",
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Claude API error: ${response.status} — ${err}`);
      }

      const data = (await response.json()) as {
        content: Array<{ type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }>;
        stop_reason: string;
      };

      // If end_turn or no tool executor — extract text and return
      if (data.stop_reason !== "tool_use" || !toolExecutor) {
        const textParts = data.content.filter(b => b.type === "text").map(b => b.text || "");
        return textParts.join("") || "Нет ответа от агента.";
      }

      // Tool use: execute tools and continue the loop
      const toolUseBlocks = data.content.filter(b => b.type === "tool_use");
      if (toolUseBlocks.length === 0) {
        const textParts = data.content.filter(b => b.type === "text").map(b => b.text || "");
        return textParts.join("") || "Нет ответа от агента.";
      }

      // Add assistant response (with tool_use blocks) to messages
      apiMessages.push({ role: "assistant", content: data.content as Array<Record<string, unknown>> });

      // Execute each tool and build tool_result messages
      const toolResults: Array<{ type: "tool_result"; tool_use_id: string; content: string }> = [];
      for (const block of toolUseBlocks) {
        console.log(`[Agent] Tool call: ${block.name}(${JSON.stringify(block.input)})`);
        let result: string;
        try {
          result = toolExecutor(block.name!, block.input || {});
        } catch (e) {
          result = `Ошибка выполнения ${block.name}: ${e instanceof Error ? e.message : String(e)}`;
        }
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id!,
          content: result,
        });
      }

      // Add tool results as user message
      apiMessages.push({ role: "user", content: toolResults as Array<Record<string, unknown>> });
    }

    // If we exhausted iterations, return what we have
    return "Превышен лимит итераций инструментов. Попробуйте уточнить вопрос.";
  } catch (error) {
    console.error(`[Agent] ${role} (${config.model}) FAILED, falling back to mock:`, error);
    return getMockResponse(role, messages);
  }
}

export async function callAgentStream(
  role: AgentRole,
  messages: AgentMessage[],
  contextData?: string,
  toolExecutor?: ToolExecutor,
): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.CLAUDE_API_KEY;
  const config = AGENT_CONFIGS[role];
  const encoder = new TextEncoder();

  const sendSSE = (obj: Record<string, unknown>) =>
    encoder.encode(`data: ${JSON.stringify(obj)}\n\n`);

  if (!apiKey) {
    const mock = getMockResponse(role, messages);
    return new ReadableStream({
      start(controller) {
        controller.enqueue(sendSSE({ type: "text", text: mock }));
        controller.enqueue(sendSSE({ type: "done" }));
        controller.close();
      },
    });
  }

  const systemBlocks: Array<{ type: string; text: string; cache_control?: { type: string } }> = [
    { type: "text", text: config.systemPrompt, cache_control: { type: "ephemeral" } },
  ];
  if (contextData) {
    systemBlocks.push({ type: "text", text: "--- КОНТЕКСТ ---\n" + contextData, cache_control: { type: "ephemeral" } });
  }

  const apiMessages: Array<{ role: string; content: string | Array<Record<string, unknown>> }> = messages.map((m) => ({
    role: m.role === "system" ? "user" : m.role,
    content: m.content,
  }));

  const MAX_TOOL_ITERATIONS = 5;

  return new ReadableStream({
    async start(controller) {
      try {
        for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
          console.log(`[Agent] Stream call — iteration: ${iteration}, messages: ${apiMessages.length}`);

          const requestBody: Record<string, unknown> = {
            model: config.model,
            max_tokens: 4096,
            stream: true,
            system: systemBlocks,
            messages: apiMessages,
          };
          if (toolExecutor) {
            requestBody.tools = AGENT_TOOLS;
          }

          const response = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": apiKey,
              "anthropic-version": "2023-06-01",
              "anthropic-beta": "prompt-caching-2024-07-31",
            },
            body: JSON.stringify(requestBody),
          });

          if (!response.ok) {
            const err = await response.text();
            throw new Error(`Claude API error: ${response.status} — ${err}`);
          }

          const reader = response.body!.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let stopReason = "";
          const contentBlocks: Array<{ type: string; id?: string; name?: string; input?: string; text?: string }> = [];
          let currentBlockIndex = -1;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (!line.startsWith("data: ")) continue;
              const raw = line.slice(6).trim();
              if (raw === "[DONE]") continue;

              let event: Record<string, unknown>;
              try { event = JSON.parse(raw); } catch { continue; }

              switch (event.type) {
                case "content_block_start": {
                  currentBlockIndex = event.index as number;
                  const cb = event.content_block as Record<string, string>;
                  if (cb.type === "tool_use") {
                    contentBlocks[currentBlockIndex] = { type: "tool_use", id: cb.id, name: cb.name, input: "" };
                  } else {
                    contentBlocks[currentBlockIndex] = { type: "text", text: "" };
                  }
                  break;
                }
                case "content_block_delta": {
                  const delta = event.delta as Record<string, string>;
                  if (delta.type === "text_delta") {
                    const chunk = delta.text;
                    contentBlocks[currentBlockIndex].text = (contentBlocks[currentBlockIndex].text || "") + chunk;
                    controller.enqueue(sendSSE({ type: "text", text: chunk }));
                  } else if (delta.type === "input_json_delta") {
                    contentBlocks[currentBlockIndex].input = (contentBlocks[currentBlockIndex].input || "") + delta.partial_json;
                  }
                  break;
                }
                case "message_delta": {
                  const md = event.delta as Record<string, string>;
                  stopReason = md?.stop_reason || "";
                  break;
                }
              }
            }
          }

          if (stopReason !== "tool_use" || !toolExecutor) {
            controller.enqueue(sendSSE({ type: "done" }));
            controller.close();
            return;
          }

          const toolBlocks = contentBlocks.filter((b) => b.type === "tool_use");
          if (toolBlocks.length === 0) {
            controller.enqueue(sendSSE({ type: "done" }));
            controller.close();
            return;
          }

          const assistantContent = contentBlocks.map((b) => {
            if (b.type === "tool_use") {
              let parsed = {};
              try { parsed = JSON.parse(b.input || "{}"); } catch { /* ignore */ }
              return { type: "tool_use", id: b.id, name: b.name, input: parsed };
            }
            return { type: "text", text: b.text || "" };
          });
          apiMessages.push({ role: "assistant", content: assistantContent as Array<Record<string, unknown>> });

          const toolResults: Array<Record<string, unknown>> = [];
          for (const block of toolBlocks) {
            let parsedInput: Record<string, unknown> = {};
            try { parsedInput = JSON.parse(block.input || "{}"); } catch { /* ignore */ }
            console.log(`[Agent] Tool call: ${block.name}(${block.input})`);
            let result: string;
            try {
              result = toolExecutor(block.name!, parsedInput);
            } catch (e) {
              result = `Ошибка: ${e instanceof Error ? e.message : String(e)}`;
            }
            toolResults.push({ type: "tool_result", tool_use_id: block.id, content: result });
          }
          apiMessages.push({ role: "user", content: toolResults });
        }

        controller.enqueue(sendSSE({ type: "text", text: "Превышен лимит итераций." }));
        controller.enqueue(sendSSE({ type: "done" }));
        controller.close();
      } catch (error) {
        console.error("[Agent] Streaming error:", error);
        const errMsg = error instanceof Error ? error.message : String(error);
        controller.enqueue(sendSSE({ type: "error", text: errMsg }));
        controller.close();
      }
    },
  });
}

function getMockResponse(role: AgentRole, messages: AgentMessage[]): string {
  const lastUserMsg = messages.filter((m) => m.role === "user").pop()?.content || "";

  return `🎬 **Ответ Продюсера** (демо-режим)

Запрос: "${lastUserMsg.slice(0, 100)}..."

Сейчас я работаю в демо-режиме. С API ключом Claude я буду:

• Анализировать метрики каждой модели и предлагать конкретные действия
• Генерировать промпты привязанные к angle модели (не generic "красивая девушка")
• Вести тебя по циклу: идея → генерация → публикация → метрики → анализ → следующая идея
• Стратегически распределять контент между моделями

Добавь \`CLAUDE_API_KEY\` в \`.env.local\` для полного функционала.`;
}
