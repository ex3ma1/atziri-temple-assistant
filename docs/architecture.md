# Architecture — Atziri Temple Assistant

Связанный документ: [`knowledge-audit.md`](./knowledge-audit.md) — реестр правил (ID вида `PLACE-2`, `TIER-5`), на которые ссылается весь код.

## 1. Принципы

1. **Correctness over Intelligence.** Простая правильная рекомендация лучше умной, но неверной.
2. **Детерминизм.** Никакого ИИ в принятии решений: одинаковое состояние → одинаковая рекомендация. LLM/vision допустимы только для распознавания скриншотов (этап 5) и всегда дают *черновик*, требующий подтверждения.
3. **Rules engine независим от React.** Всё, кроме `components/` и `state/`, — чистый TypeScript без DOM; тестируется в Node.
4. **Легальность — только в движке.** UI и оптимизатор вызывают `checkPlacement`; дублировать правила запрещено.
5. **Два мира.** Спорные правила (уровни C/D) вычисляются в двух вариантах — `strict` и `lenient`. Рекомендации строятся по `strict`; разница показывается как «возможный бонус» / «риск».
6. **Прозрачность.** Каждая рекомендация содержит: причины, риски, альтернативы, уверенность, ссылки на правила. Ни одна bounded-оценка не называется «глобально оптимальной».
7. **Версионирование.** Данные привязаны к патчу 0.5.5. При другой версии игры — баннер и отказ от «authoritative».

## 2. Стек

| Слой | Выбор | Почему |
|---|---|---|
| UI | React 19 + TypeScript | требование ТЗ |
| Сборка | Vite 8 | требование ТЗ; простой деплой на GitHub Pages (`base` из `VITE_BASE`) |
| Карта | SVG | линии Path, мосты-соединения, подсветка, поворот 45° под игровой ромб |
| Стили | Plain CSS + CSS variables (тёмная тема) | без лишних зависимостей |
| Состояние | `useReducer` + чистый reducer (undo/redo = стек снапшотов) | reducer тестируется без React |
| Тесты | Vitest 5 (environment `node`) | быстрые unit-тесты движка |
| Хранение | LocalStorage | требование ТЗ |

## 3. Структура каталогов

```
src/
  data/
    rooms.0.5.5.json      # байт-в-байт копия knowledge/rooms.json (тест сверяет)
    errata.ts             # исправления DATA-1..6 с источниками
    interactions.ts       # таблица апгрейдов/конверсий/питания с уровнями уверенности
    meta.ts               # патч данных, список правил, источники
  domain/
    types.ts              # Dir, PathExits, Cell, TempleState, Card, RoomId…
    coords.ts             # направления, соседи, Foyer/Atziri, ключи клеток
    catalog.ts            # загрузка rooms.json + errata → RoomDef[], поиск, алиасы T1
    cards.ts              # кодирование карт ("garrison", "path:NES", "royal_access_chamber")
    state.ts              # фабрики пустого/примерного состояния, нормализация импорта
  graph/
    connections.ts        # рёбра графа (CONN-*) в strict/lenient
    reachability.ts       # BFS от Foyer (CONN-9)
    routes.ts             # стоимость маршрута, дерево Штейнера для Boss Rush
  placement/
    legality.ts           # checkPlacement(state, card, cell) → strict/lenient вердикты
    apply.ts              # applyPlacement → новое состояние + события (конверсии)
  upgrades/
    tiers.ts              # computeTiers (TIER-*), Commander/Thaumaturge/Flesh Surgeon
    conversions.ts        # CONV-*
  power/
    power.ts              # распространение питания (POWER-*) в двух мирах
  engine/
    derive.ts             # deriveTemple(state) → DerivedTemple (всё вычисленное)
  optimizer/
    common.ts             # кандидаты, симуляция, Recommendation, уверенность
    bossRush.ts           # лексикографическая оценка
    farming.ts            # компонентная оценка с весами профиля
    explain.ts            # тексты причин/рисков из ruleRefs
  persistence/
    storage.ts            # автосохранение (невалидное → в сохранения, не затирается)
    saves.ts              # именованные сохранения (LocalStorage)
    share.ts              # компактный код храма для ссылок #t=…
    io.ts                 # JSON import/export + валидация схемы
  state/
    store.ts              # reducer, actions, history (undo/redo)
  components/             # React: TempleGrid, GridCell, RoomCards, CardPicker,
                          # CellEditor, RecommendationPanel, Header, Legend…
  App.tsx, main.tsx, styles.css
tests/                    # Vitest: *.test.ts по модулям + golden-сценарии
docs/
```

Направление зависимостей: `components → state → optimizer → engine → {graph, placement, upgrades, power} → domain → data`. Обратных импортов нет.

## 4. Данные

* `rooms.0.5.5.json` — неизменённая копия knowledge-файла; тест `catalog.test.ts` проверяет идентичность с `Atziri_Temple_Assistant_knowledge/knowledge/rooms.json`. Расхождение = осознанная пересинхронизация.
* `errata.ts` — точечные исправления (DATA-1…6), каждое с `source` и `rule`.
* `interactions.ts` — **единственное** место, где описано, кто кого апгрейдит/конвертирует/питает:

```ts
type Confidence = 'A' | 'B' | 'C' | 'D';
interface UpgradeRule { target: RoomId; source: RoomId; maxCount: number; confidence: Confidence; rule: RuleId }
interface ConversionRule { from: RoomId; by: RoomId; to: RoomId; confidence: Confidence; rule: RuleId }
interface PowerRule { room: RoomId; maxGenerators: number; rule: RuleId }
// спец-правила тира: commanderCount (TIER-5), equalsNeighbourTier (TIER-6, TIER-7), manual (TIER-8, TIER-9)
```

Соединение комната–комната (CONN-4) выводится из этой же таблицы (пары апгрейда и конверсии), минус исключения (CONN-6).

## 5. Доменная модель

Совместима с `runtime-state-schema.md`; расширения помечены.

```ts
type Dir = 'N' | 'E' | 'S' | 'W';            // N → к Atziri, S → к Foyer
interface Cell {
  x: number; y: number;                        // 0..8
  kind: 'empty' | 'path' | 'room' | 'special';
  roomId?: string;                             // room/special id
  tier?: number;                               // тир, введённый пользователем (наблюдаемый)
  pathExits?: Dir[];                           // для path; undefined = форма неизвестна
  confirmedByUser: boolean;
  restrictedSlot?: boolean;                    // расширение: слот консоли Xipocado (PLACE-7)
  medallion?: 'quipolatl';                     // расширение: TIER-14
  completed?: boolean;                         // расширение: для RAC
}
interface TempleState {
  schemaVersion: 1;                            // расширение
  patch: string;                               // патч, под который собрано состояние
  gameVersion: string;                         // расширение: версия игры у пользователя
  grid: Cell[];                                // ровно 81
  foyer: { x: 4; y: 9 }; atziriEndpoint: { x: 4; y: -1 };
  architect?: { x: number; y: number; discovered: boolean } | null;  // зеркало клетки architect_chamber
  progression: { royalAccessUnlocked; royalAccessPlaced; royalAccessCompleted; atziriUnlocked: boolean };
  cards: string[];                             // ≤ 6: "garrison" | "path:NES" | "royal_access_chamber"
  medallions: Record<string, number>;
  energisedCrystals?: number; templeAreaLevel?: number;
  atlasNotables: string[];                     // "transcendent_progress"
  objective: 'boss_rush' | 'farming';
  farmingTarget?: 'balanced' | 'currency' | 'lineage_gems' | 'crafting' | 'experience';
}
```

**Тир клетки.** Для Sacrificial Chamber и Spymaster поле `tier` — источник истины (TIER-8/9). Для остальных движок вычисляет тир сам; введённый `tier` трактуется как *наблюдение из игры* и при расхождении показывается предупреждение (ошибка ввода или пробел в правилах — в обоих случаях полезно знать).

**Карты.** В состоянии — строки (как в схеме). `path:<EXITS>` с выходами в порядке N,E,S,W (11 допустимых форм: 2 прямые, 4 угла, 4 «T», 1 крест).

## 6. Движок

### 6.1 `deriveTemple(state)` — конвейер

```
cells ──► generator tiers (Thaumaturge/Sacrificial рядом) ──► power (2 мира)
      └─► edges (2 мира) ──► reachability from Foyer (2 мира)
power + edges ──► tiers всех комнат (Synthflesh раньше Flesh Surgeon)
──► DerivedTemple { edges, reachable, power, tiers{strict, lenient}, warnings, ruleRefs }
```

Зависимости ацикличны: тир Generator не зависит от питания; Flesh Surgeon зависит от тира Synthflesh, а Synthflesh — только от *присутствия* Flesh Surgeon.

### 6.2 Граф (`graph/`)

Узлы: 81 клетка + виртуальные `FOYER (4,9)` и `ATZIRI (4,−1)`. Рёбра между соседями:

| Пара | strict | lenient | Правило |
|---|---|---|---|
| Path–Path, Path–Foyer | да | да | CONN-1, GRID-5 |
| Path–комната (не Generator) | да | да | CONN-2 |
| Path–Generator | выход Path → Generator | то же | CONN-3 |
| Комната–комната | пара из таблицы взаимодействий, кап не превышен | пара из таблицы | CONN-4, CONN-7 |
| LB–Commander | нет | нет | CONN-6 |
| (4,0)–Atziri | любое содержимое, кроме Generator | любое | GRID-6, U11 |
| Architect–сосед | Path/комната | то же | GRID-8 |
| Restricted/Treasure Vault–комната | нет | нет | CONN-8 |

Достижимость — BFS от Foyer. Статус клетки: `connected` (strict), `uncertain` (только lenient), `disconnected`.

### 6.3 Легальность (`placement/legality.ts`)

```ts
checkPlacement(state, card, cell): { strict: Verdict; lenient: Verdict }
interface Verdict { legal: boolean; passed: RuleRef[]; violations: { rule: RuleId; message: string }[] }
```

Проверки по порядку: PLACE-1 (пусто, в сетке) → PLACE-7 (Restricted только на слот) → PLACE-5 (уникальность) → PLACE-6 (Spymaster) → якорь: PLACE-2 (Path: выход к Path/Foyer), PLACE-3 (комната: Path/Foyer или партнёр по взаимодействию), PLACE-4 (Generator: выход Path к нему) → PLACE-8 (strict: якорь связан с Foyer).

Оптимизатор рекомендует **только** `strict.legal`. Кандидаты, легальные лишь в `lenient`, выводятся отдельным списком «не проверено».

### 6.4 Применение (`placement/apply.ts`)

`applyPlacement(state, card, cell) → { state, events }` — чистая функция. Применяет конверсии CONV-1..3 (Garrison рядом со Spymaster → Legion Barracks и т. п.), уникальные флаги прогрессии (RAC размещён), возвращает события для объяснения («Garrison (3,4) превратится в Legion Barracks»). Порядок-зависимые случаи CONV-4 помечаются `uncertain`.

### 6.5 Тиры (`upgrades/tiers.ts`)

Для каждой комнаты: `base (1 или 2) + Σ_types min(count, maxCount) + min(generators, powerCap) + quipolatl`, затем кап (3, или 4 с Transcendent Progress). Спец-правила: Commander = clamp(число Garrison+TB, 1, 3); Thaumaturge = max(1, тир соседнего SC); Flesh Surgeon = max(1, тир соседнего Synthflesh); Sacrificial/Spymaster = ввод пользователя. Результат — `{ strict, lenient }` и список вкладов (для объяснений: «+1 от Commander (4,3)»).

### 6.6 Питание (`power/power.ts`)

BFS от каждого Generator только по Path-клеткам (POWER-5), старт — Path с выходом к Generator (POWER-6).

| Параметр | strict | lenient |
|---|---|---|
| Дальность | T1 3 / T2 4 / T3 5 / T4 **5** | T1 3 / T2 4 / T3 5 / T4 **6** |
| Счёт | комната ≤ N шагов от Generator | N path-клеток + соседняя комната |
| Переход Path→Path / Path→комната | только нарисованные выходы с обеих сторон | любые соседние |
| Через Foyer | нет | да |
| Generator не связан с Foyer | не питает | питает |

Комната «запитана», если запитана в strict; «возможно запитана» — только в lenient.

### 6.7 Маршруты (`graph/routes.ts`)

Стоимость клетки для будущего маршрута: пусто = 1, существующий Path = 0, существующая проходимая комната = 0.5 (комнаты проходимы, CONN-10, но медленнее — STRAT-BR-1), Generator/занятые непроходимые = ∞. Терминалы: Foyer-сеть (стоимость 0), Atziri (через (4,0)), Architect (если нужен ключ), RAC (если размещён). Для ≤ 4 терминалов на 83 узлах считается **точное** узловое дерево Штейнера (Dreyfus–Wagner) — дёшево и детерминированно.

## 7. Оптимизатор (этап 3)

```ts
interface Recommendation {
  roomId: string; card: string; x: number; y: number; score: number;
  scoreBreakdown: { key: string; value: number; label: string }[];
  reasons: string[]; risks: string[];
  alternatives: { x: number; y: number; score: number; reason: string }[];
  unverified: { x: number; y: number; why: string }[];   // lenient-only
  ruleRefs: RuleId[];
  confidence: 'high' | 'medium' | 'low';
  label: 'best-found';                                     // никогда 'optimal'
}
```

Общий цикл: все клетки → `checkPlacement` (strict) → `applyPlacement` → `deriveTemple` → оценка → сортировка → объяснение. 81 клетка × дешёвая оценка — полный перебор одного хода, без эвристического обрезания.

### 7.1 Boss Rush — лексикографический ключ (без скрытых весов)

Фаза (`optimizer/bossRush.ts`, детерминированно по прогрессии): RAC размещён → цели {RAC, Atziri}; RAC пройден / дверь открыта → {Atziri}; RAC-карта на руках → {Atziri} + выбор слота; иначе → {Architect, Atziri} (если Architect не отмечен — только Atziri и просьба отметить, GRID-7). Предупреждение при AL < 75 (CARD-6).

Маршрут — **точное** узловое дерево Штейнера (Dreyfus–Wagner, `graph/routes.ts`): пустая клетка = 1 размещение, Path = 0, комната = 0.005, Restricted = 0.01, Architect = 0.02, Generator непроходим; ходы между двумя построенными клетками — только по реальным связям (CONN-*); +1e-6·|x−4| — тай-брейк к центральному столбцу. Дробные части никогда не перевешивают одно размещение, поэтому дерево минимизирует размещения в первую очередь.

| Карта | Ключи по порядку (больше = лучше) |
|---|---|
| Path | не отрезает цель · снижение числа размещений · нет петли · сколько клеток дороги можно строить следующим ходом · близость к столбцу E |
| Комната | не отрезает цель · не на дороге (STRAT-BR-1/4) · не удлиняет дорогу · нет петли (STRAT-BR-2) · соседство с дорогой как «буфер» (STRAT-BR-2) · близость к E |
| Restricted | связуемо · минимум размещений, чтобы связать всё (для RAC: RAC + Atziri, PROG-2/3) · близость к E |

Финальный тай-брейк — индекс клетки (детерминизм). Если ход ничего не даёт — честное «Optional» и совет, что карту можно не ставить (CARD-1/7).

### 7.2 Farming — компоненты с видимыми весами

`score = ΔV_strict + 0.2 × новые клетки под комнаты (только для Path)`, где `V` — сумма ценностей **активных** (связанных с Foyer, CONN-9) комнат, а ценность комнаты = Σ `вес(профиль, категория) × уровень(комната, тир, категория)` из `src/data/farmingValues.ts` (уровни 0–3 по задокументированному содержимому комнат, §3.12 аудита). ΔV раскладывается на «своя комната» и «другие комнаты» (апгрейды, питание, повторное подключение). Diminishing returns (DESTAB-5) — ×0.9^(n−3) для категорий-модификаторов с 4-й копии. Разница lenient−strict показывается как «возможно +X» и в ранжировании идёт только вторым ключом. Restricted-карты: сначала минимум размещений до слота, затем ценность. Цены не используются; веса профилей видны в разборе оценки.

### 7.2a Пошаговый режим

* `recommendCard(state, card)` — полный перебор легальных клеток для одного хода.
* `recommendHand(state)` — лучший ход каждой карты; ★ — карта с наибольшим `handValue` (Boss Rush: прогресс дороги; Farming: очки).
* После **Confirm placement** reducer ставит флаг `autoAdvance`, приложение выбирает ★-карту, и рекомендация пересчитывается по новому состоянию.

### 7.3 Уверенность

`high` — все задействованные правила A/B, нет lenient-разницы; `medium` — есть C-правила или lenient-разница в оценке; `low` — выбор зависит от D-правил или введённое состояние противоречит вычисленному. При несовпадении версии игры — максимум `low` + баннер.

## 8. Состояние и хранение

* `state/store.ts`: `useReducer`; действия — `cell/*` (в т. ч. `cell/paint` — кисть режима Edit, `cell/remove` — снять плитку, при `toHand` карта возвращается в руку через `cardForCell` и сразу выбирается), `card/*` (в т. ч. `card/place`), `temple/*`, `ui/*` (в т. ч. `ui/brush`), `history/undo|redo`. Перекраска тем же содержимым — no-op (не засоряет историю); `cell/remove` не откатывает конверсии, которые вызвала плитка, — для точного отката последнего хода есть undo. `reducer` — обёртка над `coreReducer`: изменения храма из списка `UNDOABLE` кладут предыдущий снапшот в `history.past` (≤ 100, новый ход очищает `future`). UI-действия и предпочтения (цель, профиль, настройки) в историю не попадают и при undo не откатываются (`keepPreferences`). Отказанные ходы (тот же объект `temple`) не записываются.
* `persistence/storage.ts`: автосохранение текущего храма (debounce 250 мс). Если сохранённые данные не проходят валидацию (например, после обновления данных игры), они переносятся в именованные сохранения (`keepUnrestored`, идемпотентно) до того, как автосохранение их перезапишет; пользователь видит предупреждение.
* `persistence/saves.ts`: именованные сохранения (`atziri-temple-assistant.saves.v1`), перезапись по имени без учёта регистра. Невалидные записи не скрываются и не удаляются при записи: показываются с причиной и доступны для скачивания. Отказ браузера записать (квота) возвращается как `ok: false`.
* `persistence/share.ts`: ссылка `#t=<код>` — base64url от компактного JSON (`v:1`, только непустые клетки токенами `<idx>:<содержимое><флаги>`, рука, прогресс, цель/профиль/уровень/notables/версия). Декодирование собирает обычный TempleState и пропускает его через `parseTempleState` — ссылка проверяется так же строго, как JSON-файл. При открытии ссылки hash удаляется из адреса, загрузка отменяется Ctrl+Z.
* `persistence/io.ts`: экспорт/импорт JSON; валидация 81 клетки, ID комнат (неизвестный ID → ошибка, без «похожего» сопоставления — тест 19), нормализация Foyer-сверху → Foyer-снизу. Ошибки называют клетку как в приложении (`Cell F1: …`).

## 9. Интерфейс

```
┌ Header: название · бейдж патча · Boss Rush | Farming · вид ◇/□ · сохранения ┐
├──────────────────────── Temple Grid (SVG) ───────────┬── Room Cards (6) ────┤
│  ромб как в игре: Foyer ↙, Atziri ↗                 │  выбор/замена/удаление│
│  Path-линии, мосты-соединения, тиры (I–IV),          ├── Recommendation ────┤
│  подсветка рекомендации и легальных клеток           │  клетка, почему,      │
│                                                      │  эффекты, риски,      │
│                                                      │  [Confirm], альтерн.  │
└──────────────────────────────────────────────────────┴───────────────────────┘
```

* **Режим «План»**: выбрать карту → рекомендация + подсветка → Confirm → карта уходит из руки, пересчёт. Клик по постройке (в т. ч. при выбранной карте — карта снимается с выбора) → описание клетки + **Back to hand** / **Remove** (клавиша Delete).
* **Режим «Редактор» (Copy from game)**: палитра-кисть (формы Path в ориентации вида, комнаты и Architect/Restricted игровыми иконками, поиск по названию, ластик, Restricted-слот) → клики по клеткам красят; правый клик стирает. Панель **Cell** — свойства выбранной клетки (наблюдаемый тир, Quipolatl, Completed, слот). На пустом храме в «Плане» — заметная кнопка **Copy my temple**.
* Иконки комнат — игровые (`public/rooms/<roomId>.webp`, 59×59, © GGG, получены через PoE2DB) на цветном ободке категории; при ошибке загрузки — собственный значок (цвет категории + сокращение).
* **Temples** (диалог): сохранения, Share link, Export/Import, New temple. Undo/Redo — кнопки ↶ ↷ в шапке и Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z).
* Игровые термины — на английском, как в клиенте игры.
* Подпись плитки (наведение или выбор): как игровая подсказка — имя тира («Bronzeworks»), затем «F9 · Smithy · Tier I» (тир — по правилам), для неподключённых «· not linked».

## 10. Распознавание скриншотов (этап 5, v1)

Всё локально в браузере (canvas), картинка никуда не отправляется. Модуль `src/recognition/` — чистый TS на RGBA-растре, тестируется в Node на синтетических «консолях».

1. **Ввод**: Ctrl+V в любом месте приложения (картинка из буфера), перетаскивание или выбор файла → `ScreenshotImport`.
2. **Геометрия** (`consoleGeometry`): измерена на захвате 16:9 (2000×1125) PoE2 0.5.5 — доска по центру по горизонтали, масштаб от высоты экрана, без перспективы (аффинно): E5 = (W/2, 545·s), шаг east = (54, 46)·s, north = (54, −46)·s, s = H/1125. Ручная подстройка (сдвиг/масштаб) — если UI-масштаб или пропорции экрана другие.
3. **Комната или нет**: у плитки с комнатой светлая рамка — яркость «камня между коридорами» выше медианной клетки на ≥ `FRAME_MIN`. Иконка сравнивается только если в центре есть детали (`DETAIL_MIN`).
4. **Какая комната**: маскированная NCC с иконками из `public/rooms` (K×K = 20×20, несколько размеров/сдвигов/сжатие 0.86), по яркости и по контурам (контуры устойчивее к серой «неактивной» отрисовке), три перевода в серый (luma / mean / max). Второй взгляд — **центр иконки** (радиус `INNER` = 0.55) в полном разрешении: у наград-хранилищ общая шипастая рамка, отличаются они только символом внутри (до этого у Uniques Vault пять кандидатов шли вровень ~0.5). Итог по комнате — среднее «вся иконка» и «центр». Уверенность — от счёта и отрыва от второго варианта.
5. **Path**: яркость коридоров в 4 стороны за пределами полуширины перекрёстка относительно камня между ними (`ARM_MIN`) + светлый центр (`HUB_MIN`); 2–4 выхода → форма, иначе «форма неизвестна».
6. **Черновик** (`draftTemple`): ячейки `confirmedByUser: false`, Architect уникален (слабейшие совпадения → второй вариант), через `parseTempleState` — тот же формат, что ручной ввод (тест 18); клетки с уверенностью < 0.5 — список «check» и подсветка (тест 17). Рука и настройки не меняются.

7. **Обучение на исправлениях** (`learned.ts`): после «Use this temple» запоминаются комнатные клетки импорта (догадка + патч K×K с экрана в найденном окне иконки). Если пользователь затем ставит на такую клетку другую комнату, патч сохраняется в LocalStorage как дополнительный шаблон этой комнаты (круглая маска; ≤ 6 на комнату, ≤ 240 всего; «Forget» в окне импорта). Так распознавание подстраивается под разрешение, UI-масштаб и серую отрисовку неактивных комнат конкретного пользователя. Карты, поставленные на клетки, которые на скриншоте были пустыми, не обучают (это планирование, а не исправление).
8. Иконки на плитках сидят чуть выше центра (≈ 7 px при 1125p) — вертикальный поиск смещён вверх; это подняло совпадения серых наград с 0.5 до 0.77–0.83.

Ограничения v1: карты руки не читаются (форма Path на значке карты слишком мелкая — вводятся вручную); серые значки наград (Restricted) узнаются неуверенно и всегда помечаются для проверки; пороги откалиброваны на одном скриншоте — нужны ещё захваты в исходном разрешении.

## 11. Тестирование

* Unit-тесты по модулям; имя теста содержит ID правила (`PLACE-2: …`).
* Golden-сценарии из `mvp-test-plan.md` с ожиданиями из аудита (§8).
* `catalog.test.ts` — идентичность данных с knowledge pack и применение errata.
* Перед каждым этапом: `npm test`, `npm run typecheck`, `npm run build`.

## 12. Деплой

GitHub Pages через GitHub Actions: `VITE_BASE=/<repo>/ npm run build` → `dist/`. Приложение полностью статическое.

## 13. Этапы

- [x] **Этап 0** — аудит knowledge, архитектура
- [x] **Этап 1** — интерфейс: сетка 9×9, редактор клеток, карты, тиры/направления Path, Boss Rush/Farming, автосохранение
- [x] **Этап 2** — rules engine: связи, легальность, конверсии, тиры, Generator, тесты
- [x] **Этап 3** — оптимизатор: Boss Rush, Farming, объяснения, пошаговый пересчёт
- [x] **Этап 4** — сохранения, undo/redo, импорт/экспорт JSON, ссылки «поделиться», игровые иконки комнат
- [~] **Этап 5** — распознавание скриншотов с подтверждением: v1 (сетка) готова; карты руки и серые награды — после новых образцов
