export type BrawlerId = 'marta' | 'barney' | 'fitil' | 'doc' | 'sova' | 'bolt' | 'tuz' | 'harry';

export type Attack =
  | { kind: 'burst'; shots: number; gap: number; dmg: number; range: number; speed: number; r: number }
  | { kind: 'spread'; shots: number; arc: number; dmg: number; range: number; speed: number; r: number }
  | { kind: 'snipe'; dmg: number; farDmg: number; range: number; speed: number; r: number }
  | { kind: 'bounce'; dmg: number; range: number; speed: number; r: number; bounces: number }
  | { kind: 'cards'; shots: number; arc: number; dmg: number; range: number; speed: number; r: number }
  | { kind: 'lob'; dmg: number; range: number; time: number; radius: number; heal: number };

export type Super =
  | { kind: 'lasso'; dmg: number; range: number; stun: number }
  | { kind: 'charge'; dmg: number; range: number; speed: number }
  | { kind: 'keg'; dmg: number; range: number; radius: number; time: number }
  | { kind: 'elixir'; heal: number; range: number; radius: number; time: number; life: number }
  | { kind: 'eagle'; dmg: number; range: number; r: number; speed: number }
  | { kind: 'smoke'; time: number; dmg: number; radius: number; range: number }
  | { kind: 'fortress'; time: number; range: number }
  | { kind: 'turret'; hp: number; dmg: number; range: number; every: number; place: number };

export interface BrawlerDef {
  id: BrawlerId;
  name: string;
  role: string;
  /** What they are: a human, a beast, a machine, a thing that woke up. */
  nature: string;
  quote: string;
  story: string[];
  hp: number;
  speed: number;
  reload: number;
  /** Total damage needed to fill the super. */
  superNeed: number;
  attackName: string;
  attackText: string;
  superName: string;
  superText: string;
  attack: Attack;
  super: Super;
  color: string;
  /** Glory needed to unlock. */
  unlock: number;
}

/** Shared by every biography: why a bomb, a bottle and a safe can walk at all. */
export const LORE =
  'Три года назад под городком Пороховая Падь рванула шахта «Последняя Надежда». Из разлома поднялась золотая пыль, и всё, чего она коснулась, проснулось: бомбы, бутылки, сейфы, даже паровозный котёл. Теперь шахта выплёвывает самородки прямо на улицы, и каждая банда считает их своими.';

export const BRAWLERS: Record<BrawlerId, BrawlerDef> = {
  marta: {
    id: 'marta', name: 'Марта', role: 'Стрелок', nature: 'Человек, шериф', color: '#2f8fd8', unlock: 0,
    quote: 'Закон в этом городе ростом метр шестьдесят. Со шляпой выше.',
    story: [
      'Марта получила звезду шерифа в девятнадцать: прежний шериф сбежал в ночь взрыва, а звезду оставил на перилах салуна.',
      'В первую же неделю она посадила за решётку собственного брата Туза. Он вышел через час, обыграв тюремщика в карты. С тех пор она ловит его лассо при каждой встрече, а он каждый раз оставляет ей в кармане даму червей.',
      'Марта знает, кто взорвал шахту. Но доказательство заперто внутри Гарри, а Гарри забыл код.',
    ],
    hp: 3800, speed: 3.15, reload: 1.55, superNeed: 5200,
    attackName: 'Шесть доводов', attackText: 'Выпускает весь барабан: шесть пуль подряд по прямой.',
    superName: 'Именем закона', superText: 'Лассо ловит врага, подтягивает его и оглушает.',
    attack: { kind: 'burst', shots: 6, gap: 0.075, dmg: 340, range: 8.6, speed: 14, r: 0.13 },
    super: { kind: 'lasso', dmg: 700, range: 8.2, stun: 1.0 },
  },
  barney: {
    id: 'barney', name: 'Бизон Барни', role: 'Громила', nature: 'Зверь, бизон-бандит', color: '#c0392b', unlock: 0,
    quote: 'Дверь была закрыта. Была.',
    story: [
      'Железную дорогу проложили прямо через пастбище его стада. Барни вышел на рельсы поговорить с машинистом. Паровоз потом чинили два месяца.',
      'Так началась его карьера: одиннадцать ограбленных поездов, ни одного купленного билета. Деньги он не тратит, а выкупает на них землю обратно, акр за акром.',
      'Гудок паровоза до сих пор приводит его в бешенство. Болт это знает и гудит нарочно.',
    ],
    hp: 5800, speed: 3.05, reload: 1.65, superNeed: 6400,
    attackName: 'Двустволка', attackText: 'Веер картечи. Вблизи сносит почти любого.',
    superName: 'Напролом', superText: 'Несётся рогами вперёд, расшвыривает врагов и ломает ящики.',
    attack: { kind: 'spread', shots: 7, arc: 0.62, dmg: 280, range: 5.1, speed: 13, r: 0.13 },
    super: { kind: 'charge', dmg: 1100, range: 7.5, speed: 12 },
  },
  fitil: {
    id: 'fitil', name: 'Дед Фитиль', role: 'Подрывник', nature: 'Ходячая бомба', color: '#f0932b', unlock: 0,
    quote: 'Я не вспыльчивый. Я медленно горю.',
    story: [
      'Сорок лет пролежал на складе шахты с биркой «брак, не взрывается». В ту ночь взорвалось всё, кроме него. Обидно было до слёз.',
      'Золотая пыль дала ему ноги, усы и мечту: однажды рвануть так, чтобы звёзды вздрогнули. А пока он тренируется на динамите и воспитывает молодые шашки, каждую зовёт внучком.',
      'Фитиль на макушке тлеет уже три года. Док Микстура обещает его потушить, но дед не даёт: «Без огонька и жить незачем».',
    ],
    hp: 3300, speed: 2.95, reload: 1.75, superNeed: 5000,
    attackName: 'Внучок', attackText: 'Бросает шашку динамита через стены. Рвёт всех в круге.',
    superName: 'Пороховая бочка', superText: 'Огромный взрыв отбрасывает врагов и крушит даже скалы.',
    attack: { kind: 'lob', dmg: 1350, range: 7.3, time: 0.7, radius: 1.6, heal: 0 },
    super: { kind: 'keg', dmg: 2300, range: 7.3, radius: 2.5, time: 0.95 },
  },
  harry: {
    id: 'harry', name: 'Несгораемый Гарри', role: 'Защитник', nature: 'Банковский сейф', color: '#3f8f8a', unlock: 10,
    quote: 'Во мне что-то есть. Не помню что.',
    story: [
      'Двадцать лет Гарри стоял в банке Пороховой Пади и слушал чужие секреты. Когда пыль его разбудила, банк как раз грабили. Он встал и вышел вместе с выручкой.',
      'От взрыва у него отшибло память: код от собственной дверцы он забыл. Внутри что-то стучит, и Гарри вежливо стучит в ответ.',
      'Барни пробовал открыть его рогами. Туз пробовал на слух. Гарри никого не гонит: ему одиноко, а взломщики хотя бы заходят в гости.',
    ],
    hp: 5600, speed: 2.9, reload: 1.6, superNeed: 5600,
    attackName: 'Мелочь', attackText: 'Швыряет горсть тяжёлых монет широким веером.',
    superName: 'Банк закрыт', superText: 'Захлопывается: 3 секунды неуязвим и отбивает пули обратно.',
    attack: { kind: 'spread', shots: 5, arc: 0.5, dmg: 330, range: 5.8, speed: 11.5, r: 0.17 },
    super: { kind: 'fortress', time: 3, range: 3 },
  },
  doc: {
    id: 'doc', name: 'Док Микстура', role: 'Лекарь', nature: 'Бутылка эликсира', color: '#27a06a', unlock: 30,
    quote: 'Принимать внутрь. Меня не принимать.',
    story: [
      'Шарлатан Элайджа Крамп продавал в Пади «Чудо-эликсир от всего»: вода, перец и краска. Последняя бутылка упала в разлом и впитала столько золотой пыли, что стала лечить по-настоящему.',
      'Очнувшись, она надела цилиндр хозяина и продолжила дело честно. Крамп сбежал, а его долги остались, и полгорода до сих пор требует с Дока вернуть деньги.',
      'С каждой вылеченной раной эликсира внутри чуть меньше. Док об этом никому не говорит.',
    ],
    hp: 4300, speed: 3.05, reload: 1.5, superNeed: 4600,
    attackName: 'Склянка', attackText: 'Разбивается о землю: врагам больно, своим лечение.',
    superName: 'Чудо-эликсир', superText: 'Облако лечит банду и замедляет врагов внутри.',
    attack: { kind: 'lob', dmg: 850, range: 6.6, time: 0.6, radius: 1.35, heal: 650 },
    super: { kind: 'elixir', heal: 750, range: 6.6, radius: 2.7, time: 0.6, life: 4 },
  },
  tuz: {
    id: 'tuz', name: 'Туз', role: 'Убийца', nature: 'Человек, бандит и шулер', color: '#b03060', unlock: 50,
    quote: 'Я не жульничаю. Я экономлю удачу.',
    story: [
      'Младший брат шерифа Марты. В двенадцать выиграл лошадь, в пятнадцать салун, в шестнадцать проиграл и то и другое, зато узнал, как это делается.',
      'В ночь взрыва он сидел в шахте за карточным столом. Все игроки сгинули, а Туз вышел с пятью тузами в рукаве и привычкой растворяться в дыму. Кто был пятым за столом, он не рассказывает.',
      'Лицо прячет под платком, чтобы сестре не пришлось его узнавать.',
    ],
    hp: 3200, speed: 3.4, reload: 1.35, superNeed: 4800,
    attackName: 'Краплёные карты', attackText: 'Три карты летят вперёд и возвращаются, задевая врагов дважды.',
    superName: 'Дымовая завеса', superText: 'Исчезает в дыму на 3,5 секунды. Первый удар из дыма вдвое сильнее.',
    attack: { kind: 'cards', shots: 3, arc: 0.34, dmg: 330, range: 5.6, speed: 12, r: 0.2 },
    super: { kind: 'smoke', time: 3.5, dmg: 600, radius: 1.8, range: 2 },
  },
  sova: {
    id: 'sova', name: 'Зоркая Сова', role: 'Снайпер', nature: 'Зверь, старая сова', color: '#8e5bd0', unlock: 80,
    quote: 'Я тебя увидела ещё вчера.',
    story: [
      'Сова живёт на водонапорной башне и помнит Падь ещё без домов. Она одна видела, кто поджёг фитиль в шахте, но говорит только загадками, и Марту это бесит.',
      'Винтовку ей подарил старый охотник, который двадцать лет промахивался по ней. На прикладе двадцать зарубок: по одной за каждый его промах.',
      'Ночью она не спит из принципа, днём просто из вредности. Буря приходит, когда она расправляет крылья, и никто не знает, совпадение ли это.',
    ],
    hp: 3000, speed: 3.1, reload: 2.0, superNeed: 5000,
    attackName: 'Дальний выстрел', attackText: 'Чем дальше летит пуля, тем больнее бьёт.',
    superName: 'Крыло бури', superText: 'Призрачная сова проносится сквозь стены и бьёт всех на пути.',
    attack: { kind: 'snipe', dmg: 900, farDmg: 1800, range: 11, speed: 19, r: 0.15 },
    super: { kind: 'eagle', dmg: 1500, range: 14, r: 0.95, speed: 13 },
  },
  bolt: {
    id: 'bolt', name: 'Болт', role: 'Механик', nature: 'Паровой робот', color: '#d9772b', unlock: 120,
    quote: 'Ту-ту. Это была угроза.',
    story: [
      'Когда-то Болт был котлом паровоза № 7, того самого, что встретился с Барни. Обломки свезли на свалку у шахты, а утром свалка собрала себя сама и попросила масла.',
      'Он до сих пор живёт по расписанию: в 12:00 гудит, в 12:05 извиняется. Турель собрал из запасных деталей и считает своим вагоном.',
      'Больше всего Болт хочет снова выйти на рельсы. Каждый раз, когда через станцию летит поезд, он снимает трубу в знак уважения.',
    ],
    hp: 3900, speed: 3.0, reload: 1.7, superNeed: 5200,
    attackName: 'Бешеная шестерня', attackText: 'Отскакивает от стен и находит врага за углом.',
    superName: 'Прицепной вагон', superText: 'Ставит паровую турель, которая сама стреляет по врагам.',
    attack: { kind: 'bounce', dmg: 1150, range: 11, speed: 11, r: 0.24, bounces: 3 },
    super: { kind: 'turret', hp: 3000, dmg: 230, range: 6.6, every: 0.32, place: 3.5 },
  },
};

export const BRAWLER_IDS = Object.keys(BRAWLERS) as BrawlerId[];
export const MAX_LEVEL = 9;
export const levelMul = (level: number) => 1 + (level - 1) * 0.05;
/** Coins to go from `level` to the next one. */
export const upgradeCost = (level: number) => [0, 60, 120, 200, 320, 480, 700, 1000, 1400][level] ?? 0;
