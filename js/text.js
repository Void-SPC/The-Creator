'use strict';
const TX = {
  ru: {
    title: 'Пальто ждёт гостей', sub: 'Сказка для зимнего вечера. Лучше со звуком.', start: 'Накрыть на стол', cont: 'Вернуться к столу', again: 'Начать сначала', loading: 'Кипятим чайник…',
    hint: 'Мышь или палец, чтобы рисовать и осматриваться. WASD, стрелки или касание снега, чтобы идти.',
    intro: ['В зимнем лесу стоит белый дом на колёсах. В нём живёт пальто.', 'Пальто пустое. Каждый вечер оно накрывает на шестерых, и каждый вечер пьёт чай одно.', 'Но сегодня пар над чашкой такой густой, что на нём можно рисовать.'],
    teas: { linden: 'Липовый чай', rowan: 'Чай с рябиной', star: 'Чай со звездой', honey: 'Чай с мёдом', sleep: 'Чай из сон-грибов' },
    prompt: { linden: 'Нарисуй в пару того, по кому соскучился', rowan: 'Нарисуй кого-нибудь громкого', star: 'Нарисуй кого-нибудь издалека', honey: 'Нарисуй кого-нибудь большого и доброго', sleep: 'Нарисуй кого-нибудь из сна' },
    tip: 'Обведи силуэт целиком: замкнутый контур надуется и обрастёт мехом.', tipEye: 'Коснись рисунка там, где будут глаза.', tooSmall: 'Пар рассеялся. Попробуй нарисовать покрупнее.',
    brush: 'Рисовать', eye: 'Глаза', undo: 'Отменить', clear: 'Стереть', lucky: 'Пусть чай решит', blow: 'Подуть', back: 'Не сейчас',
    named: 'Познакомься. Это…', nameOk: 'Очень приятно', reroll: 'Другое имя', namePh: 'Имя гостя',
    act: { rowan: 'Сорвать рябину', star: 'Поднять звезду', honey: 'Взять ложку лета', sleep: 'Собрать сон-грибы', brew: 'Заварить чай', feast: 'Сесть за стол', hug: 'Обнять: ' },
    got: { rowan: 'Рябина. Снегири не возражали.', star: 'Звезда. Упала в пруд ещё осенью и всё ждала, когда за ней придут.', honey: 'Мёд. Внутри него до сих пор июль.', sleep: 'Сон-грибы. Большой Кто-то даже не проснулся.' },
    goals: ['Один гость, и поляна уже другая. Но чай кончился. В лесу есть из чего заварить ещё: иди за искрами.', 'Двое! На гирлянде загорелся новый цвет. Искры знают, куда дальше.', 'Трое. У каждого своя песенка, и вместе выходит музыка.', 'Четверо. Остался один пустой пенёк.', 'Все пеньки заняты. Впервые. Пора садиться за стол.'],
    home: 'Пора к столу: чайник уже шумит.', feast: ['За столом не осталось пустых мест.', 'Никто не говорит ничего важного. Это и есть самое важное.'], dawnBtn: 'Встретить рассвет', photoBtn: 'Сделать снимок',
    dawn: ['Светает. А гости из пара до утра не держатся.', 'Пальто долго думало. А потом расстегнуло верхнюю пуговицу.', '«Забирайтесь. Тут как раз пусто»'],
    end: 'Пальто больше не пустое', endSub: n => `Внутри теперь ${plural(n, 'гость', 'гостя', 'гостей')}. Тепло, тесновато, кто-то поёт.`, stay: 'Ещё один вечер', after: 'Вечер. Все снова здесь. Чай теперь любой, зови кого хочешь.',
    sound: 'Звук', photo: 'Снимок', invite: 'Приглашения', lang: 'English', close: 'Закрыть', save: 'Сохранить', saveHint: 'Чтобы сохранить снимок, зажми его или нажми правой кнопкой.', saved: 'Снимок сохранён', cap: 'Пальто и компания',
    invTitle: 'Приглашения', invText: 'Любого гостя можно отправить другу. Скопируй приглашение, и у друга из пара выйдет точно такой же.', copy: 'Скопировать', copied: 'Скопировано', paste: 'Приглашение от друга', accept: 'Позвать', bad: 'Такое приглашение прочитать не получилось.', full: 'За столом уже очень тесно.', noGuests: 'Пока звать некого: сначала нарисуй первого гостя.', arrives: n => `${n} приходит по приглашению`,
    names: ['Бублик', 'Гаврюша', 'Тётя Пурга', 'Варежка', 'Почти Лось', 'Кузьма', 'Облако Петрович', 'Пельмешек', 'Фёкла', 'Господин Пф', 'Ушанка', 'Тихон', 'Шуршик', 'Нюша', 'Сугроб', 'Дядя Вьюга', 'Плюшка', 'Семён Паров', 'Ой', 'Мурашка', 'Батон', 'Лапоть', 'Ерофей', 'Зефирка'],
    lines: {
      any: ['Я точно помню, что я чей-то.', 'Можно я ещё постою рядом?', 'У тебя рукава тёплые. Даже пустые.', 'А когда чай?', 'Я сначала думал, что я облако.', 'Снег вкусный. Но чай вкуснее.', 'Ты хорошо рисуешь. Смотри, какой я.', 'Мне никуда не надо. Представляешь?', 'Обними ещё. Для науки.', 'Тут тихо, но не одиноко.'],
      linden: ['Я тоже по тебе соскучился.', 'Я пришёл сразу, как позвали.'], rowan: ['А ДАВАЙ СПОЁМ!', 'Я шёпотом не умею!'], star: ['Сверху твоё окно видно лучше всех.', 'У нас там красиво, но нет варенья.'], honey: ['Садись за меня, там не дует.', 'Во мне один июль и две пчелы.'], sleep: ['Не буди меня, я тебе снюсь.', 'В том сне ты тоже был в красном.'],
    },
  },
  en: {
    title: 'The Coat Is Expecting Guests', sub: 'A tale for a winter evening. Best with sound.', start: 'Set the table', cont: 'Back to the table', again: 'Start over', loading: 'Boiling the kettle…',
    hint: 'Mouse or finger to draw and look around. WASD, arrows or a tap on the snow to walk.',
    intro: ['In a winter forest stands a white house on wheels. A coat lives there.', 'The coat is empty. Every evening it sets the table for six, and every evening it drinks tea alone.', 'But tonight the steam above the cup is so thick you could draw on it.'],
    teas: { linden: 'Linden tea', rowan: 'Rowan tea', star: 'Star tea', honey: 'Honey tea', sleep: 'Dreamcap tea' },
    prompt: { linden: 'Draw someone you miss in the steam', rowan: 'Draw somebody loud', star: 'Draw somebody from far away', honey: 'Draw somebody big and kind', sleep: 'Draw somebody from a dream' },
    tip: 'Trace a whole silhouette: a closed outline puffs up and grows fur.', tipEye: 'Tap the drawing where the eyes should go.', tooSmall: 'The steam drifted apart. Try drawing something bigger.',
    brush: 'Draw', eye: 'Eyes', undo: 'Undo', clear: 'Wipe', lucky: 'Let the tea decide', blow: 'Blow', back: 'Not now',
    named: 'Meet…', nameOk: 'Lovely to meet you', reroll: 'Another name', namePh: 'Guest’s name',
    act: { rowan: 'Pick rowan berries', star: 'Lift the star', honey: 'Take a spoon of summer', sleep: 'Gather dreamcaps', brew: 'Brew tea', feast: 'Sit down together', hug: 'Hug ' },
    got: { rowan: 'Rowan berries. The bullfinches didn’t mind.', star: 'A star. It fell in the pond last autumn and has been waiting to be picked up.', honey: 'Honey. It is still July in there.', sleep: 'Dreamcaps. Somebody Big didn’t even wake up.' },
    goals: ['One guest, and the clearing already feels different. But the tea is gone. The forest has more to brew: follow the sparks.', 'Two! A new colour lit up on the garland. The sparks know where to go next.', 'Three. Each has a tune of their own, and together it’s music.', 'Four. One stump is still empty.', 'Every stump is taken. For the first time. Let’s sit down.'],
    home: 'Time to head back: the kettle is humming.', feast: ['There are no empty seats at the table.', 'Nobody says anything important. That is the important part.'], dawnBtn: 'Meet the dawn', photoBtn: 'Take a picture',
    dawn: ['It’s getting light. And guests made of steam don’t last till morning.', 'The coat thought for a long time. Then it undid its top button.', '“Climb in. There happens to be room.”'],
    end: 'The coat is not empty any more', endSub: n => `There ${n === 1 ? 'is 1 guest' : 'are ' + n + ' guests'} inside now. Warm, a bit crowded, someone is singing.`, stay: 'One more evening', after: 'Evening. Everyone is back. Any tea you like now, invite whoever you want.',
    sound: 'Sound', photo: 'Picture', invite: 'Invitations', lang: 'Русский', close: 'Close', save: 'Save', saveHint: 'To save the picture, long-press or right-click it.', saved: 'Picture saved', cap: 'The Coat and company',
    invTitle: 'Invitations', invText: 'Any guest can be sent to a friend. Copy an invitation, and exactly the same guest will step out of your friend’s steam.', copy: 'Copy', copied: 'Copied', paste: 'Invitation from a friend', accept: 'Invite', bad: 'That invitation couldn’t be read.', full: 'The table is very crowded already.', noGuests: 'Nobody to send yet: draw your first guest.', arrives: n => `${n} arrives by invitation`,
    names: ['Bagel', 'Mitten', 'Aunt Blizzard', 'Almost Moose', 'Mr. Pff', 'Dumpling', 'Earflap', 'Snowdrift', 'Barnaby', 'Cloud Jr.', 'Oops', 'Marshmallow', 'Uncle Gust', 'Crumb', 'Teacake', 'Humphrey', 'Loaf', 'Rustle', 'Gwendolyn', 'Tuft'],
    lines: {
      any: ['I’m sure I belong to somebody.', 'Can I stand next to you a bit longer?', 'Your sleeves are warm. Even empty.', 'So when is tea?', 'At first I thought I was a cloud.', 'Snow is tasty. Tea is tastier.', 'You draw well. Look at me.', 'I don’t have to be anywhere. Imagine that.', 'Hug me again. For science.', 'It’s quiet here, but not lonely.'],
      linden: ['I missed you too.', 'I came as soon as you called.'], rowan: ['LET’S SING!', 'I can’t whisper!'], star: ['Your window is the best one, seen from above.', 'It’s pretty up there, but there’s no jam.'], honey: ['Sit behind me, there’s no wind.', 'I contain one July and two bees.'], sleep: ['Don’t wake me, I’m dreaming you.', 'You wore red in that dream too.'],
    },
  },
};
function plural(n, a, b, c) { const d = n % 10, h = n % 100; return n + ' ' + (d === 1 && h !== 11 ? a : d >= 2 && d <= 4 && (h < 12 || h > 14) ? b : c); }
let LANG = /^(ru|uk|be|kk)/i.test(navigator.language || '') ? 'ru' : 'en'; try { LANG = localStorage.getItem('coat-lang') || LANG; } catch {}
const tr = () => TX[LANG];
