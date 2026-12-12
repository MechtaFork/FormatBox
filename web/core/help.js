// «Как пользоваться» - текст справки (ru/en). Окно справки строит web/app/help.js.
// Законы tests/core/help.test.js: справка называет каждый формат, каждый набор, каждый вид «В 3D из картинки»,
// оба инструмента; страница (tests/web/menu.spec.js) - каждое поле панели по его подписи.
// Раздел: { id, title, text: [абзац | { list: [строки] } | { keys: [[клавиша, что делает]] }] }

const RU = [
  { id: 'what', title: 'Что это', text: [
    'FormatBox превращает файлы из одного формата в другой: видео, звук, картинки, документы, архивы и 3D-модели. Всё работает у вас на компьютере, без интернета: файлы никуда не отправляются, а исходный файл никогда не меняется - результат всегда новый файл.',
    'Есть две версии: в браузере (страница) и программа для ПК. Программа умеет больше: настоящий ffmpeg для больших видео, LibreOffice для документов, сохранение рядом с исходным файлом.',
  ] },
  { id: 'start', title: 'Как начать', text: [
    'На главном экране три дороги: «Конвертер» (файлы в другой формат), «Видеоредактор» (склеить и смонтировать видео) и «Инструменты» (особые превращения карточками). Вверху окна те же три вкладки, логотип FormatBox возвращает на главный экран, очередь при этом сохраняется.',
    { list: [
      'Перетащите файлы в большую зону «Перетащите файлы сюда» или нажмите «Выбрать файлы». Можно сразу несколько. Потом - «Добавить ещё».',
      'Строка «Конвертировать [любой файл] в [формат]»: нажмите кнопку формата - откроется сетка форматов по видам с поиском (можно писать «jpeg», «музыка», «3d»). Выбранный формат получат все новые файлы, которым он подходит. «Часто нужно» - готовые пары вроде MP4 → MP3 или HEIC → JPG: щелчок ставит пару и открывает выбор файлов.',
      'В очереди у каждого файла - его формат и стрелка к кнопке «во что»: щелчок открывает ту же сетку форматов, только доступных этому файлу. «Всё в [формат]» над очередью меняет цель сразу у всех файлов.',
      '«Настройки» у файла (или щелчок по строке) раскрывают его настройки прямо под ним: готовые наборы, предпросмотр, поля формата. Ctrl+щелчок добавляет ещё файл к выбору - поле меняется у всех выбранных файлов одного вида. «Свернуть» закрывает настройки.',
      '«Конвертировать» в настройках запускает этот файл, «Конвертировать все» внизу - всю очередь по порядку. Полоска показывает ход работы.',
      '«Отменить» у файла или «Отменить всё» останавливают работу. × убирает файл из очереди, «Убрать готовые» - все готовые, отменённые и с ошибкой.',
      'Готово: в браузере появится кнопка «Скачать», в программе для ПК - «Показать в папке».',
    ] },
    'Куда кладётся результат. В браузере - скачивание (папку загрузок выбирает браузер). В программе для ПК - «Рядом с файлом» с тем же именем и новым расширением; кнопка «Выбрать папку…» направляет всё в одну папку. Имена не перетираются: если такой файл уже есть, к имени добавляется номер.',
    'Старые названия кнопок для тех, кто привык: «Добавить файлы» - это «Выбрать файлы», «Начать» - «Конвертировать», «Начать всё» - «Конвертировать все», «Убрать» - ×, «Очередь» - список «Файлы», «Во что» - кнопка формата у файла, «Готовые наборы» - в настройках файла.',
  ] },
  { id: 'tools', title: 'Инструменты', text: [
    'Вкладка «Инструменты» - карточки особых превращений. Нажмите карточку, выберите файл - он встанет в очередь уже с нужными настройками, они откроются сами.',
    { list: [
      'Для 3D-печати: «Текст в 3D» (окно: текст и высота букв, результат STL, 3MF или OBJ), «Литофания», «Брелок», «Табличка», «Формочка для печенья», «Трафарет» - из картинки.',
      'Картинки и видео: «Убрать фон» (ровный фон - прозрачный PNG), «Водяной знак» (подпись поверх картинки), «Склеить видео» - открывает видеоредактор; выбранные в очереди видео сразу встают на дорожку.',
      'Готовые наборы - те же, что в настройках файла: «Для телефона», «Discord 10 МБ», «Почта 20 МБ» и другие (раздел «Готовые наборы»).',
    ] },
  ] },
  { id: 'editor', title: 'Видеоредактор', text: [
    'Небольшой монтажный стол: склеить несколько видео и фото, обрезать, наложить музыку и подписи, поставить переходы и получить один MP4.',
    { list: [
      '«+ Видео и фото» - клипы встают на дорожку «Видео» друг за другом. Фото по умолчанию идёт 3 секунды. Можно перетащить файлы прямо в редактор.',
      'Порядок клипов - перетаскиванием клипа по дорожке. Края клипа тянутся мышью - так обрезается начало и конец. Точные числа - в «Свойствах» справа: «Начало, с», «Конец, с», у фото - «Длина, с».',
      'На клипе видео - полоса кадров, под ней волна его звука; у музыки - своя волна (высота - громкость). Масштаб - кнопками − и + или Ctrl+колёсико.',
      '«Магнит (N)» (кнопка с подковой): клип, край или подпись, отпущенные ближе 8 пикселей к краю другого клипа или к отметке, встают ровно туда; жёлтая линия показывает, к чему прилипло.',
      'Ножницы - «Разрезать под отметкой (S)» - делят клип под красной отметкой времени на два. Корзина - «Удалить выбранное (Del)» - убирает выбранное; клипы видео сдвигаются встык, звук и подписи после них едут вместе с ними.',
      'Выбрать несколько - Ctrl+щелчок (или Shift+щелчок) по клипам, всё сразу - Ctrl+A, снять - Esc.',
      'Дорожки - сколько угодно: под шапками слева кнопки «+ Поверх», «+ Звук», «+ Текст». У каждой дорожки: глаз - «Скрыть дорожку», динамик - «Заглушить дорожку», замок - «Запереть дорожку» (клипы не двигаются и не правятся). Имя дорожки - её свойства: «Громкость дорожки, %» и «Удалить дорожку».',
      '«+ Поверх» - видео или фото поверх главной дорожки (картинка в картинке) с места отметки: «Место X, %», «Место Y, %» (центр в кадре), «Размер, %», «Непрозрачность, %». Клип и звук можно перетащить мышью на другую дорожку того же вида.',
      'Клип в свойствах: «Повтор» (копия следом), «Стоп-кадр» (кадр под отметкой на 2 с), «Повернуть», «Отразить ↔» и «Отразить ↕», «Назад (реверс)», «Кривая скорости» (Монтаж, Герой, Пуля, Рывок, Разгон, Торможение), срезать с краёв в процентах; у главного клипа - место, размер и непрозрачность, у «поверх» - «Наложение» (Умножение, Экран и др.) и «Хромакей» (убрать зелёный или синий фон, «Сила хромакея, %»).',
      '«Стабилизация» (видеоклип): убирает дрожание съёмки с рук. В ПК-версии - два прохода vidstab (дрожание меньше примерно на 80 %), в браузере и у клипа «назад» - более простой deshake; результат виден в готовом видео, просмотр показывает как снято.',
      '«Убрать фон (ИИ)» - ПК-версия, видеоклип поверх: нейросеть U²-Net (u2netp, скачивается один раз) убирает фон кадр за кадром на этом компьютере, клип переходит на прозрачную копию, сквозь неё видна главная дорожка. Отмена - Ctrl+Z.',
      'Прямо в просмотре: щелчок выбирает клип или «поверх» под мышью, тянуть - сдвинуть, колёсико над выбранным - крупнее или мельче.',
      'Цвет (в свойствах клипа и «поверх»): «Фильтр» - готовый набор («Яркий», «Тёплый», «Холодный», «Чёрно-белый», «Нуар», «Сепия», «Винтаж», «Кино», «Выцветший», «Закат», «Мята», «Пастель») и его «Сила фильтра, %»; ползунки «Яркость», «Контраст», «Насыщенность», «Температура», «Оттенок», «Тени», «Света» (от -100 до 100, двойной щелчок - 0) складываются с фильтром. «LUT (.cube)…» - своя цветовая таблица из файла .cube (как в DaVinci и Premiere) с «Сила LUT, %»; «Убрать LUT» и «Сбросить цвет» возвращают как было. Просмотр и экспорт считают цвет одинаково.',
      'Ключевые кадры (анимация): поставьте отметку времени, в свойствах нажмите «◆ Ключевой кадр», передвиньте отметку и поменяйте место, размер, «Наклон, °», непрозрачность или громкость - между ключами всё плавно перейдёт, в экспорте так же. Ключи видны ромбиками на клипе (щелчок - отметка на ключ), свойство с ключами помечено ромбиком. Кнопки «Предыдущий ключ» (◀) и «Следующий ключ» (▶) переходят по ключам; «Плавность» ключа под отметкой - «Ровно», «Медленный старт», «Медленный конец», «Плавно», «Без перехода»; «Сбросить анимацию» убирает все ключи. Ключ прилип к своему кадру: обрезка, разрез и скорость его не сдвигают.',
      '«Отделить звук» (в свойствах клипа) кладёт звук клипа отдельным куском на дорожку звука - там же и той же длины; у самого клипа звук выключается.',
      '«Скорость» клипа - от ×0,25 до ×4. «Переход в клип» - 24 перехода: «Затухание», «Через чёрный», «Через белый», «Растворение», «Шторка влево», «Шторка вправо», «Шторка вверх», «Шторка вниз», «Сдвиг влево», «Сдвиг вправо», «Сдвиг вверх», «Сдвиг вниз», «Мягко влево», «Мягко вправо», «Мягко вверх», «Мягко вниз», «Круг из центра», «Круг к центру», «Круглая диафрагма», «Прямоугольная диафрагма», «По кругу», «Раскрытие по вертикали», «Раскрытие по горизонтали», «По диагонали»; «Длина перехода, с» - клипы на это время накладываются. Просмотр рисует переход так же, как экспорт. «Эффекты» клипа - ползунки силы от 0 (выключен) до 100: «Размытие», «Свечение», «Зерно», «Виньетка», «Пиксели», «Кассета (VHS)», «Тряска»; «Убрать эффекты» выключает все сразу. «+ Стикер» - окно «Стикеры и фигуры»: «Прямоугольник», «Скруглённый», «Круг», «Звезда», «Сердце», «Стрелка», «Облачко», «Галочка», «Крестик», «Вспышка» и «Смайл» (12 смайлов); «Цвет фигуры» - образцами, и у уже поставленной фигуры тоже. Стикер ложится «поверх» в отметку времени: его можно двигать, увеличивать, поворачивать и анимировать ключами, как картинку; в сохранённом проекте он открывается сам, файл искать не нужно. «Звук» у видео и музыки: «Низы, дБ», «Середина, дБ», «Верха, дБ» (от -12 до +12), «Голос» - «Свой», «Бурундук», «Великан», «Робот», «Эхо», «Телефон»; «Шумоподавление» (сильнее - глушит и более громкий шум) и «Выровнять громкость» (-14 LUFS, как у площадок видео). Эквалайзер, «Эхо» и «Телефон» слышно и в просмотре; остальное - в готовом видео, об этом пишет подсказка в свойствах. Скорость клипа меняет темп без смены высоты звука. Проект сохраняется сам через секунду после каждой правки; пустой редактор показывает «Недавние проекты» - щелчок открывает. Файлов в проекте нет (только имена): чего не хватает, видно в свойствах (ничего не выбрано) - «Найти файлы...» и выбрать их, клипы узнаются по имени. «Кадр»: 16:9, 9:16, 1:1, 4:5, 21:9 или «Свой» - тогда, когда ничего не выбрано, в свойствах «Холст» есть «Ширина кадра» и «Высота кадра» (от 256 до 4096). Там же «Фон» - что видно, где клип не закрывает кадр (вертикальное видео в 16:9): «Чёрный», «Цвет» («Цвет фона» образцами), «Размытый клип» («Размытие фона») или «Картинка...». «Метки ритма» у музыки находят доли - на клипе появляются черты, и магнит клеит к ним края клипов (нарезка под бит); «Убрать метки» их снимает.',
      '«+ Музыка» - кусок звука на дорожке «Звук»: его можно сдвинуть по времени («С какой секунды»), задать «Громкость, %», «Нарастание, с» и «Затухание, с». Громкость звука самого видео - в его свойствах.',
      'Стиль подписи: «Шаблон» («Заголовок», «Субтитры», «Неон», «Комикс», «Минимал», «Цитата», «Ярлык», «Кино»), шрифты «Без засечек», «С засечками», «Моноширинный», «Округлый», «Узкий», «Плакатный», «Рукописный», «Комиксный»; кнопки «Жирный», «Курсив», «Влево», «По центру», «Вправо»; «Место X, %» и «Место Y, %» (или тянуть подпись мышью в просмотре, колёсико - размер); «Обводка» и «Толщина обводки» (0 - без обводки), «Тень» и «Размытие тени» («Без тени»), «Подложка» и «Непрозрачность подложки, %» («Без подложки»). «Появление» и «Исчезновение»: «Затухание», «Вверх», «Вниз», «Влево», «Вправо», «Выскок», «Наезд», «Длина анимации, с» - в просмотре и в экспорте одинаково.',
      '«+ Текст» - подпись на дорожке «Текст»: «Текст подписи», «Показать с, с», «До, с», «Размер», «Цвет», «Место» («Сверху», «По центру», «Снизу») и «Шрифт». Края подписи тоже тянутся мышью.',
      '«Кадр»: 16:9 (обычное видео), 9:16 (для телефона, вертикальное), 1:1 (квадрат). Картинка вписывается целиком, по краям - чёрные поля.',
      '«Отменить» и «Повторить» (Ctrl+Z, Ctrl+Y) - любая правка. «Сохранить» кладёт файл проекта .fbproj (без самих видео), «Открыть» возвращает его - потом добавьте те же файлы, клипы найдут их по имени.',
      '«Экспорт MP4» собирает видео (это может занять время) и скачивает его; на кнопке - ход в процентах, рядом ✕ «Остановить экспорт». Кнопка с ползунками слева от неё - «Настройки экспорта» (запоминаются): «Формат» - «MP4 (видео)», «WEBM (видео)», «MOV (видео)», «GIF (без звука)», «MP3 (только звук)», «WAV (только звук)», «M4A (только звук)»; «Разрешение» - «Как у проекта», 720p, 1080p, 1440p, 4K (по короткой стороне, длинная - не больше 4096); «Кадров в секунду» - от 24 до 60; «Качество» - «Высокое», «Обычное», «Меньше файл»; ниже - каким выйдет готовое видео. У GIF размер и частота с потолком (480 точек по короткой стороне, 12,5 к/с), иначе файл огромный; на кнопке тогда «Экспорт GIF». В ПК-версии экспорт идёт родным ffmpeg - в разы быстрее, 4K60 без ожидания; готовое кладётся рядом с первым клипом («имя-edit.mp4») или в выбранную папку, чужой файл не перетирается. Видео больше 1080p в ПК-версии в просмотре заменяется лёгкой копией 540p (она делается один раз и хранится в кэше программы) - перемотка плавная, а экспорт всё равно из исходника. Просмотр - кнопкой ▶ или пробелом, ползунок и стрелки двигают время.',
    ] },
  ] },
  { id: 'photo', title: 'Фоторедактор', text: [
    'Вкладка «Фоторедактор» (или карточка на стартовом экране): одно фото - кадр, цвет, ретушь, слои - и готовый JPG, PNG или WEBP. Исходник не меняется, готовое - новый файл «имя-photo.jpg».',
    { list: [
      '«+ Фото» или перетащите фото в окно. Внизу - имя и итоговый размер; «Сбросить всё» возвращает фото как было (Ctrl+Z отменит и это).',
      '«Кадр»: «Пропорция» («Свободная», «Как у фото», 1:1, 4:5, 3:2, 4:3, 16:9, 9:16) - рамка во всё фото; углы, стороны и саму рамку можно тянуть мышью. «Выпрямить, °» поворачивает до 45° без пустых углов. «↺ Повернуть», «↻ Повернуть», «Отразить ↔», «Отразить ↕», «Сбросить кадр».',
      '«Цвет»: «Фильтр» (те же 12 наборов, что в видеоредакторе) и «Сила фильтра, %», ползунки «Яркость», «Контраст», «Насыщенность», «Температура», «Оттенок», «Тени», «Света»; «Кривая» - «Тени (чёрная точка)», «Середина», «Света (белая точка)»; «LUT (.cube)…», «Сбросить цвет».',
      '«Ретушь»: «Точечное восстановление» - включите и щёлкайте по пятнам: круг («Размер круга») заполнится тем, что вокруг; «Убрать точки». «Резкость», «Шумоподавление» (края остаются чёткими), «Размытие фона», «Виньетка», «Зерно». «Убрать фон» делает фон прозрачным. «Как искать фон» (ПК-версия): «ИИ - быстро» (нейросеть u2netp, 4,4 МБ) и «ИИ - аккуратно» (u2net, 168 МБ) находят человека или предмет на любом фоне прямо на компьютере - модель скачивается один раз при первом включении, с ходом и «Отмена»; без интернета работает «Однотонный фон (по краям)» - фон по цвету краёв кадра (в браузере - только он).',
      '«Слои»: «+ Текст», «+ Стикер», «+ Фигура» («Прямоугольник», «Овал», «Линия», «Стрелка») и «Рисовать» (кисть, каждый штрих - свой слой). Слой тянется мышью прямо на фото, колёсико - крупнее или мельче, Delete - убрать; в списке - «Выше», «Ниже», «Убрать слой»; у слоя - цвет, «Непрозрачность, %», «Наклон, °», у текста - шрифт, «Жирный», «Курсив», «Обводка», «Фон».',
      'Кнопка с половинкой (рядом с ↶ ↷) - «Сравнить с исходником»: пока держите её, видно фото без правок.',
      '«Экспорт»: «Формат» JPG, PNG или WEBP, «Качество» (не у PNG), «Размер» - «Как есть», «Увеличить ×2» (в ПК-версии с галочкой «ИИ-увеличение (Real-ESRGAN)» - нейросеть дорисовывает чёткие детали на видеокарте, модель 43 МБ скачивается при первом сохранении; без неё и в браузере - плавное увеличение) или длинная сторона 4096…800. В JPG нет прозрачности - убранный фон станет белым. Кнопка «Экспорт JPG» сохраняет файл (браузер - скачивает, ПК - кладёт рядом с фото).',
      '«Пачка…»: те же правки (цвет, кадр, поворот, эффекты, слои; без точек восстановления) применяются к нескольким фото - каждое сохраняется так же, как одно. Пропорция кадра держится на фото любого размера.',
      'Клавиши: Ctrl+Z / Ctrl+Y - отменить / повторить (без предела), Delete - убрать выбранный слой, Esc - снять выбор и инструмент.',
    ] },
  ] },
  { id: 'ai', title: 'ИИ офлайн', text: [
    'Кнопка «ИИ» в панели редактора открывает «ИИ офлайн» справа (вместо «Свойств»). Всё считается на этом компьютере, без интернета: видео и звук никуда не уходят.',
    { list: [
      '«Субтитры из речи» (в программе для ПК): FormatBox собирает звук всего монтажа и отдаёт его бесплатной программе whisper.cpp. Готовые строки встают на новую дорожку подписей со стилем «Субтитры» - их можно править, как любую подпись. Ход - на кнопке, рядом «Остановить».',
      'whisper.cpp не входит в FormatBox. Если его нет, панель пишет об этом: скачайте whisper-bin-x64.zip со страницы выпусков whisper.cpp на GitHub, распакуйте и нажмите «Указать whisper-cli…». Путь запоминается.',
      '«Модель» - файл ggml-*.bin: FormatBox ищет их в папке .cache\\whisper в профиле и рядом с whisper-cli. base - быстрее, large-v3-turbo - точнее, но медленнее. «Язык речи» - «Определить» или язык из списка.',
      '«Разрезать по сценам» (в свойствах видеоклипа): программа просматривает клип по кадрам и режет его там, где меняется план - каждая сцена становится своим клипом; ровное движение и плавное затемнение не режутся, сцены не короче 0,6 с. Всё считается на компьютере, работает и в браузере; повторное нажатие останавливает поиск, Ctrl+Z возвращает клип целым.',
      '«Кадр по человеку (ИИ)» (ПК-версия, свойства видеоклипа): кадр становится вертикальным 9:16, клип заполняет его, а «камера» едет за главным предметом - нейросеть u2netp смотрит кадр каждые 0,5 с, путь сглажен, края кадра не пустеют. Модель (4,4 МБ) скачивается при первом нажатии; результат - ключи места клипа, их можно поправить; Ctrl+Z отменяет всё.',
      '«Вырезать паузы»: тихие куски дольше выбранного («Паузы длиннее» 0,4-1,5 с) вырезаются со сдвигом, по краям остаётся 0,15 с воздуха. Тишина ищется по громкости звука, поэтому работает и в браузере; под громкой музыкой пауз не слышно.',
      '«Эээ», «ммм» - после «Субтитры из речи» вырезаются и слова-паразиты (э, эм, ммм, хм, uh, um). Время отдельных слов у whisper примерное - проверьте результат; Ctrl+Z возвращает всё одной правкой.',
      '«Текст речи» - монтаж по тексту: щелчок по фразе переводит отметку к ней, ✕ «Вырезать фразу» убирает этот кусок из видео (звук, подписи и всё после него сдвигаются). Если клипы двигали после распознавания, панель просит распознать заново.',
      '«Сохранить SRT» кладёт все подписи файлом .srt (для YouTube и плееров); «Открыть SRT» добавляет строки из .srt на новую дорожку подписей.',
    ] },
  ] },
  { id: 'presets', title: 'Готовые наборы', text: [
    'Наборы видны, когда выбраны файлы одного вида. Набор ставит формат и настройки - их можно поправить в панели.',
    { list: [
      'Видео: «Для телефона» - MP4 не больше 1280×720, звук 128 кбит/с; «Discord 10 МБ» и «Почта 20 МБ» - MP4, сжатый до этого размера; «Звук из видео» - только звук в MP3; «GIF» - короткая анимация 480×270, 12 кадров в секунду.',
      'Звук: «MP3 192» - MP3 192 кбит/с; «CD 16 бит» - WAV 16 бит, 44,1 кГц, стерео, с дизерингом; «Звук NES» и «Звук Game Boy» - звук как у старой приставки (подходит и для видео: берётся его звук).',
      'Картинки: «Для сайта» - WEBP до 1920×1080 без EXIF; «До 1 МБ» - JPG, сжатый до 1 МБ; «Иконка ICO» - иконка сразу с размерами 16-256.',
      'Документы: «В PDF». Архивы: «В ZIP». 3D: «STL с починкой» - STL с закрытыми дырами и правильными нормалями.',
    ] },
  ] },
  { id: 'video', title: 'Видео', text: [
    'Читает MP4, MKV, WEBM, MOV, AVI, GIF, MPG, TS, FLV, WMV, 3GP. Сохраняет в MP4, WEBM, MKV, MOV, AVI, GIF или только звук (MP3, WAV, FLAC, OGG, OPUS, M4A, AIFF).',
    { list: [
      '«Не больше, МБ» - сжать до размера: программа сама подбирает битрейт по длительности и делает два прохода. Если размер недостижим, будет ошибка «Нельзя сжать до такого размера».',
      '«Пикселей не больше» - ограничить разрешение (640×360 ... 3840×2160 или своё число); пропорции сохраняются.',
      '«Изменить размер»: «В процентах» (поле «Проценты») или «Ширина и высота» (поля «Ширина», «Высота»); при обоих размерах - «Как вписать»: «Вписать целиком», «Заполнить с обрезкой», «Растянуть / ужать».',
      '«Обрезать края, %» - срезать кадр слева, сверху, справа, снизу.',
      '«Кусок, секунды» - оставить отрезок с ... по ...; «Поворот», «Отразить слева направо», «Отразить сверху вниз».',
      '«Убрать звук», «Скорость» (замедлить или ускорить вместе со звуком), «Кадров в секунду», «Качество» (ползунок; без «Не больше, МБ»).',
      'Склеить несколько видео - меню «Инструменты» → «Склеить видео» (выберите два видео или больше Ctrl+щелчком).',
    ] },
    'Справа под настройками видео можно посмотреть. В браузере видео обрабатывает ffmpeg.wasm: при первом видео он загружается один раз (31 МБ, из самой страницы). Очень большие файлы браузеру не по силам - программа предупредит и посоветует версию для ПК.',
  ] },
  { id: 'audio', title: 'Звук', text: [
    'Читает MP3, WAV, FLAC, OGG, OPUS, M4A, AAC, AIFF, WMA. Сохраняет в MP3, WAV, FLAC, OGG, OPUS, M4A, AIFF.',
    { list: [
      '«Битрейт звука, кбит/с» или «Качество» - для сжатых форматов; «Не больше, МБ» - для MP3, OGG, OPUS, M4A (WAV и FLAC до размера не сжимаются).',
      '«Разрядность» (8, 16, 24 бита, 32 бита float) и «Дизеринг» (нет, треугольный TPDF, с формой шума) - для WAV, AIFF, FLAC.',
      '«Частота» (8-96 кГц), «Каналы» (моно или стерео), «Кусок, секунды», «Скорость».',
      '«Звук приставки»: NES (8 бит), Game Boy, 16 бит (Sega/SNES) - звук огрубляется как у старой приставки.',
      '«Переиграть на приставке»: мелодия, бас и барабаны переводятся в ноты и играются заново квадратом, треугольником и шумом, как на NES. Галочками «Мелодия», «Бас», «Барабаны» выбираются голоса. «Послушать 10 с» - пробный кусок до полной работы.',
    ] },
  ] },
  { id: 'image', title: 'Картинки', text: [
    'Читает PNG, JPG, WEBP, AVIF, BMP, ICO, HEIC (снимки iPhone), TIFF, SVG. Сохраняет в PNG, JPG, WEBP, BMP, ICO и в AVIF - если браузер умеет его сохранять.',
    { list: [
      '«Не больше, МБ», «Пикселей не больше», «Изменить размер», «Как вписать», «Обрезать края, %», «Поворот», отражения, «Качество» - как у видео.',
      '«Удалить EXIF и другие сведения» - убрать место съёмки, модель камеры и прочее (включено по умолчанию).',
      '«Убрать фон» (для PNG, WEBP, AVIF, ICO): фон по краям становится прозрачным; «Похожесть цвета фона» - насколько далеко от цвета края ещё считается фоном.',
      '«Водяной знак»: «Текст», «Прозрачность», «Замостить» - повторить знак по всей картинке.',
      '«Размеры иконки» для ICO: галочки 16, 24, 32, 48, 64, 128, 256 - все попадут в один файл.',
      'Под настройками - «Предпросмотр» результата с его размером в байтах; «Как было» разворачивает исходник для сравнения.',
    ] },
  ] },
  { id: 'to3d', title: 'Картинка в 3D', text: [
    'У картинки в поле «В 3D из картинки» выберите, что сделать, а в «Во что» - формат модели (STL, 3MF, OBJ, PLY, GLB). Модель всегда замкнутая - её можно сразу печатать.',
    { list: [
      '«Литофания плоская», «Литофания изогнутая», «Цилиндр-ночник» - светлые места тоньше, тёмные толще; на просвет видна картинка. Задаются «Ширина, мм», «Тоньше всего, мм», «Толще всего, мм».',
      '«Рельеф по карте высот» - светлое выше, тёмное ниже.',
      '«Силуэт», «Брелок» (с ушком), «Табличка», «Формочка для печенья» (с бортиком), «Трафарет» - контур картинки выдавливается на «Высота, мм».',
      '«Цветных слоёв (смена пластика)» - 2-4 слоя по высоте под смену пластика, как в HueForge (для рельефа, таблички и силуэта).',
      'Отдельно: меню «Инструменты» → «Текст в 3D» - надпись (кириллица тоже) превращается в объёмные буквы заданной высоты.',
    ] },
  ] },
  { id: 'mesh', title: '3D-модели и G-code', text: [
    'Читает и сохраняет STL (двоичный и текстовый), OBJ, 3MF, PLY, GLB.',
    { list: [
      '«Починить сетку» - закрыть дыры, развернуть нормали наружу, убрать лишние оболочки и самопересечения.',
      '«Оставить полигонов, %» - упростить модель, форма сохраняется.',
      '«Единицы файла» - мм, дюймы или см: если модель пришла в дюймах, она станет нужного размера.',
      '«Пластик», «Заполнение, %», «Цена за кг» - под моделью считаются объём, габариты, вес, длина нити и цена печати (оценка).',
      'Над цифрами - картинка модели; строка «Замкнута» или «Есть дыры» сразу говорит, годится ли модель для печати.',
      'G-code (GCODE): «Смена пластика на высотах, мм» - через запятую, например 2, 4.4; перед этими слоями вставится пауза M600 для смены цвета.',
    ] },
  ] },
  { id: 'docs', title: 'Документы', text: [
    'Читает PDF, DOCX, ODT, RTF, DOC, MD, HTML, TXT. Сохраняет в PDF, DOCX, ODT, MD, HTML, TXT; RTF - только в программе для ПК.',
    'В браузере документы переводит встроенный модуль (текст, заголовки, списки, таблицы, картинки). Программа для ПК, если на компьютере есть LibreOffice, отдаёт работу ему - так точнее сохраняется вёрстка; строка «LibreOffice: есть» или «нет» в панели, рядом кнопки «Скачать LibreOffice» и «Проверить снова».',
  ] },
  { id: 'archives', title: 'Архивы', text: [
    'Читает ZIP, 7Z, RAR, TAR, TAR.GZ (GZ), TAR.XZ (XZ), TAR.BZ2 (BZ2). Сохраняет в ZIP, 7Z, TAR, TAR.GZ.',
    'В панели - «Внутри архива»: список файлов с размерами; «Извлечь всё» - достать файлы. Чтобы перепаковать архив, выберите другой формат в «Во что».',
  ] },
  { id: 'look', title: 'Вид, темы и язык', text: [
    'Тема и язык - в верхней строке и на стартовом экране: «Стекло», «Строгая», «Светлая», «Ночная», «Тёплая» (как в Paint Pro); русский или английский. Выбор запоминается.',
    'Узкое окно и телефон: очередь и панель встают друг под другом, кнопки переносятся.',
  ] },
  { id: 'keys', title: 'Клавиши', text: [
    { keys: [
      ['Enter / пробел', 'раскрыть или свернуть настройки файла в очереди (когда он в фокусе)'],
      ['Ctrl + щелчок', 'добавить файл к выбору или убрать из него'],
      ['Delete', 'убрать выбранные файлы из очереди (кроме идущих)'],
      ['Tab', 'перейти к следующей кнопке или полю'],
      ['Esc', 'закрыть справку или окно'],
      ['F1', 'открыть эту справку'],
      ['Пробел', 'видеоредактор: играть / пауза'],
      ['S', 'видеоредактор: разрезать клип под отметкой (и в русской раскладке - «ы»)'],
      ['J / K / L', 'видеоредактор: назад / стоп / вперёд; повторное J или L - вдвое быстрее (до ×8)'],
      ['N', 'видеоредактор: магнит вкл. / выкл.'],
      ['Ctrl + A / Esc', 'видеоредактор: выбрать всё / снять выбор'],
      ['Ctrl + Z / Ctrl + Y', 'видеоредактор: отменить / повторить'],
      ['Ctrl + S', 'видеоредактор: сохранить проект'],
      ['Ctrl + + / Ctrl + −', 'видеоредактор: масштаб шкалы'],
      ['← / →', 'видеоредактор: время на 0,1 с (с Shift - на 1 с)'],
      ['Home / End', 'видеоредактор: в начало / в конец'],
    ] },
  ] },
  { id: 'faq', title: 'Частые вопросы', text: [
    { list: [
      'Файлы уходят в интернет? Нет. Всё считается на вашем компьютере, даже в браузере.',
      'Исходный файл изменится? Нет, результат всегда новый файл.',
      'Почему «Нельзя сжать до такого размера»? Для такой длины видео или звука размер слишком мал: уменьшите разрешение («Пикселей не больше») или возьмите отрезок («Кусок, секунды»).',
      'Почему у WAV нет «Не больше, МБ»? WAV и FLAC хранят звук без потерь, их размер зависит только от длины, частоты и разрядности. Выберите MP3 или OGG.',
      'Почему у GIF нет «Не больше, МБ»? GIF подгоняется пикселями и кадрами в секунду.',
      'Почему нет AVIF в списке? Браузер Chromium (и программа для ПК) не умеет сохранять AVIF; читать AVIF можно.',
      'Большое видео в браузере не идёт? Памяти страницы мало - откройте его в программе для ПК.',
    ] },
  ] },
];

const EN = [
  { id: 'what', title: 'What it is', text: [
    'FormatBox turns files from one format into another: video, audio, pictures, documents, archives and 3D models. Everything runs on your computer, offline: files are never uploaded, and the source file is never changed - the result is always a new file.',
    'There are two versions: in the browser (the page) and the desktop app. The app can do more: real ffmpeg for big videos, LibreOffice for documents, saving next to the source file.',
  ] },
  { id: 'start', title: 'Getting started', text: [
    'The main screen has three roads: «Converter» (files to another format), «Video editor» (join and cut videos) and «Tools» (special conversions as cards). The same three tabs sit at the top of the window; the FormatBox logo takes you back to the main screen and keeps the queue.',
    { list: [
      'Drop files into the big «Drop files here» area or press «Choose files». Several at once is fine. Later - «Add more».',
      'The «Convert [any file] to [format]» line: press a format button to open the format grid by kind with search (type «jpeg», «music», «3d»). New files that can take that format get it. «Popular» - ready pairs like MP4 → MP3 or HEIC → JPG: a click sets the pair and opens the file chooser.',
      'In the queue each file shows its format and an arrow to the «to» button: a click opens the same grid, only with formats this file can become. «All to [format]» above the queue changes the target of every file.',
      '«Settings» on a file (or a click on its row) opens its settings right under it: presets, preview, format fields. Ctrl+click adds another file to the selection - a field then changes for every selected file of the same kind. «Collapse» closes the settings.',
      '«Convert» in the settings runs this file, «Convert all» at the bottom runs the whole queue in order. A bar shows the progress.',
      '«Cancel» on a file or «Cancel all» stop the work. × removes a file from the queue, «Clear finished» removes done, canceled and failed files.',
      'Done: in the browser a «Download» button appears, in the desktop app - «Show in folder».',
    ] },
    'Where the result goes. In the browser - a download (the browser picks the folder). In the desktop app - «Next to the file» with the same name and a new extension; «Choose folder…» sends everything to one folder. Names are never overwritten: if such a file exists, a number is added.',
    'Old button names for those used to them: «Add files» is «Choose files», «Start» is «Convert», «Start all» is «Convert all», «Remove» is ×, «Queue» is the «Files» list, «Convert to» is the format button of a file, «Presets» are in the file settings.',
  ] },
  { id: 'tools', title: 'Tools', text: [
    'The «Tools» tab holds cards of special conversions. Press a card, choose a file - it joins the queue with the right settings already set, and they open by themselves.',
    { list: [
      'For 3D printing: «Text to 3D» (a dialog: text and letter height, result STL, 3MF or OBJ), «Lithophane», «Keychain», «Sign», «Cookie cutter», «Stencil» - from a picture.',
      'Images and video: «Remove background» (flat background - transparent PNG), «Watermark» (text over a picture), «Join videos» - opens the video editor; videos selected in the queue go straight onto the track.',
      'Presets - the same as in the file settings: «For phone», «Discord 10 MB», «Email 20 MB» and others (see «Presets»).',
    ] },
  ] },
  { id: 'editor', title: 'Video editor', text: [
    'A small editing desk: join several videos and photos, trim them, add music and captions, set transitions and get one MP4.',
    { list: [
      '«+ Video and photos» - clips line up on the «Video» track one after another. A photo lasts 3 seconds by default. You can also drop files right into the editor.',
      'Clip order - drag a clip along the track. Drag a clip edge to trim its start or end. Exact numbers are in «Properties» on the right: «Start, s», «End, s», for a photo - «Length, s».',
      'A video clip shows a strip of frames with the wave of its sound below; music shows its own wave (the height is the loudness). Zoom - the − and + buttons or Ctrl+wheel.',
      '«Magnet (N)» (the horseshoe button): a clip, an edge or a caption let go closer than 8 pixels to another clip edge or to the playhead lands exactly there; a yellow line shows what it snapped to.',
      'Scissors - «Split at the playhead (S)» - cut the clip under the red time mark in two. The bin - «Delete the selection (Del)» - removes the selection; video clips close the gap, sound and captions after them move along.',
      'Select several - Ctrl+click (or Shift+click) on clips, everything - Ctrl+A, nothing - Esc.',
      'Tracks - as many as you like: «+ Overlay», «+ Audio», «+ Text» below the track heads on the left. Each track has an eye - «Hide track», a speaker - «Mute track» and a lock - «Lock track» (clips do not move or change). The track name opens its properties: «Track volume, %» and «Delete track».',
      '«+ Overlay» - a video or photo over the main track (picture in picture) from the playhead: «Position X, %», «Position Y, %» (centre in the frame), «Size, %», «Opacity, %». A clip or sound can be dragged onto another track of the same kind.',
      'Clip properties: «Duplicate» (a copy right after), «Freeze frame» (the frame under the playhead for 2 s), «Rotate», «Flip ↔» and «Flip ↕», «Reverse», «Speed curve» (Montage, Hero, Bullet, Jump cut, Flash in, Flash out), crop from the edges in percent; the main clip has position, size and opacity, an overlay has «Blend» (Multiply, Screen and more) and «Chroma key» (remove a green or blue background, «Chroma key strength, %»).',
      'Stabilize (video clip): removes camera shake of hand-held footage. In the desktop app two vidstab passes (shake drops by about 80 %), in the browser and on a reversed clip - the simpler deshake; the result shows in the finished video, the preview stays as filmed.',
      'Remove background (AI), desktop app, overlay video clip: the U²-Net network (u2netp, downloaded once) removes the background frame by frame on this computer, the clip switches to a transparent copy and the main track shows through. Undo - Ctrl+Z.',
      'Right in the preview: a click selects the clip or overlay under the mouse, drag to move it, the wheel over the selection makes it bigger or smaller.',
      'Color (in the properties of a clip or overlay): «Filter» - a ready look («Vivid», «Warm», «Cool», «Black and white», «Noir», «Sepia», «Vintage», «Film», «Faded», «Sunset», «Mint», «Pastel») with «Filter strength, %»; the sliders «Brightness», «Contrast», «Saturation», «Temperature», «Tint», «Shadows», «Highlights» (from -100 to 100, double click - 0) add to the filter. «LUT (.cube)…» loads your own color table from a .cube file (as in DaVinci and Premiere) with «LUT strength, %»; «Remove LUT» and «Reset color» bring it back. The preview and the export compute color the same way.',
      'Keyframes (animation): put the time mark, press «◆ Keyframe» in the properties, move the mark and change the position, size, «Tilt, °», opacity or volume - everything moves smoothly between keyframes, the export too. Keyframes show as diamonds on the clip (a click moves the mark to it); a property with keyframes is marked with a diamond. «Previous keyframe» (◀) and «Next keyframe» (▶) jump between them; «Easing» of the keyframe under the mark - «Linear», «Ease in», «Ease out», «Ease in and out», «Hold»; «Reset animation» removes all keyframes. A keyframe sticks to its frame: trimming, splitting and speed do not move it.',
      '«Detach audio» (in the clip properties) puts the clip sound on an audio track as a separate piece - same place, same length; the clip itself goes silent.',
      'Clip «Speed» - from ×0.25 to ×4. «Transition into clip» - 24 transitions: «Fade», «Through black», «Through white», «Dissolve», «Wipe left», «Wipe right», «Wipe up», «Wipe down», «Slide left», «Slide right», «Slide up», «Slide down», «Smooth left», «Smooth right», «Smooth up», «Smooth down», «Circle open», «Circle close», «Circle crop», «Rectangle crop», «Radial», «Vertical open», «Horizontal open», «Diagonal»; «Transition length, s» - the clips overlap for that time. The preview draws a transition the same way as the export. Clip «Effects» - strength sliders from 0 (off) to 100: «Blur», «Glow», «Grain», «Vignette», «Pixelate», «Tape (VHS)», «Shake»; «Remove effects» turns them all off at once. «+ Sticker» opens «Stickers and shapes»: «Rectangle», «Rounded», «Circle», «Star», «Heart», «Arrow», «Speech bubble», «Check mark», «Cross», «Burst» and «Emoji» (12 emoji); «Shape color» - by swatches, also for a shape already placed. A sticker goes «over» at the playhead: move, scale, rotate and animate it with keyframes like a picture; a saved project reopens it by itself, no file to look for. «Sound» of a video or music: «Bass, dB», «Mid, dB», «Treble, dB» (from -12 to +12), «Voice» - «Own», «Chipmunk», «Giant», «Robot», «Echo», «Telephone»; «Noise reduction» (stronger also removes louder noise) and «Even out loudness» (-14 LUFS, like video platforms). The equalizer, «Echo» and «Telephone» are heard in the preview too; the rest - in the finished video, a hint in the properties says so. Clip speed changes the tempo without changing the pitch. The project saves itself a second after every edit; the empty editor shows «Recent projects» - a click opens one. A project holds no files (only names): what is missing shows in the properties (nothing selected) - «Find files...» and pick them, clips are matched by name. «Frame»: 16:9, 9:16, 1:1, 4:5, 21:9 or «Custom» - then, with nothing selected, the «Canvas» properties have «Frame width» and «Frame height» (256 to 4096). «Background» there sets what shows where the clip does not cover the frame (a vertical video in 16:9): «Black», «Color» («Background color» by swatches), «Blurred clip» («Background blur») or «Picture...». «Beat marks» on music find the beats - marks appear on the clip and the magnet snaps clip edges to them (cut to the beat); «Remove marks» clears them.',
      '«+ Music» - a piece of sound on the «Audio» track: move it in time («Starts at, s»), set «Volume, %», «Fade in, s» and «Fade out, s». The volume of a video\'s own sound is in its properties.',
      'Caption style: «Template» («Title», «Subtitles», «Neon», «Comic», «Minimal», «Quote», «Tag», «Cinema»), fonts «Sans», «Serif», «Monospace», «Rounded», «Condensed», «Poster», «Script», «Comic»; buttons «Bold», «Italic», «Left», «Center», «Right»; «Position X, %» and «Position Y, %» (or drag the caption in the preview, the wheel changes the size); «Outline» and «Outline width» (0 - no outline), «Shadow» and «Shadow blur» («No shadow»), «Background» and «Background opacity, %» («No background»). «Entrance» and «Exit»: «Fade», «Up», «Down», «Left», «Right», «Pop», «Zoom», «Animation length, s» - the same in the preview and in the export.',
      '«+ Text» - a caption on the «Text» track: «Caption text», «Show from, s», «Until, s», «Size», «Colour», «Position» («Top», «Centre», «Bottom») and «Font». Caption edges can be dragged too.',
      '«Frame»: 16:9 (usual video), 9:16 (vertical, for phones), 1:1 (square). The picture fits whole, with black bars at the sides.',
      '«Undo» and «Redo» (Ctrl+Z, Ctrl+Y) - any change. «Save» writes a .fbproj project file (without the videos), «Open» brings it back - then add the same files and the clips find them by name.',
      '«Export MP4» builds the video (it may take a while) and downloads it; the button shows the progress, next to it ✕ «Stop export». The slider button left of it is «Export settings» (remembered): «Format» - «MP4 (video)», «WEBM (video)», «MOV (video)», «GIF (no sound)», «MP3 (sound only)», «WAV (sound only)», «M4A (sound only)»; «Resolution» - «As the project», 720p, 1080p, 1440p, 4K (by the short side, the long side at most 4096); «Frames per second» - 24 to 60; «Quality» - «High», «Normal», «Smaller file»; below - what the finished video will be. GIF size and rate are capped (480 points on the short side, 12.5 fps), otherwise the file is huge; the button then says «Export GIF». The desktop version exports with native ffmpeg - many times faster, 4K60 without the wait; the result goes next to the first clip («name-edit.mp4») or into the chosen folder, never over another file. In the desktop version, video above 1080p is previewed from a light 540p copy (made once, kept in the program cache) - seeking is smooth, and the export still comes from the original. Preview - the ▶ button or Space; the slider and arrow keys move the time.',
    ] },
  ] },
  { id: 'photo', title: 'Photo editor', text: [
    'The Photo editor tab (or its card on the start screen): one photo - crop, color, retouch, layers - and a finished JPG, PNG or WEBP. The original never changes; the result is a new file name-photo.jpg.',
    { list: [
      '+ Photo or drop a photo into the window. The name and final size are shown below; Reset all brings the photo back (Ctrl+Z undoes even that).',
      'Crop: Ratio (Free, As the photo, 1:1, 4:5, 3:2, 4:3, 16:9, 9:16) - the frame over the photo; drag its corners, sides or the frame itself. Straighten, ° rotates up to 45° without empty corners. ↺ Rotate, ↻ Rotate, Flip ↔, Flip ↕, Reset crop.',
      'Color: Filter (the same 12 looks as in the video editor) and Filter strength, %, sliders Brightness, Contrast, Saturation, Temperature, Tint, Shadows, Highlights; Curve - Shadows (black point), Midtones, Highlights (white point); LUT (.cube)…, Reset color.',
      'Retouch: Spot heal - turn it on and click spots: the circle (Circle size) fills with what is around; Remove spots. Sharpen, Noise reduction (edges stay crisp), Background blur, Vignette, Grain. Remove background makes the background transparent. How to find the background (desktop app): AI - fast (u2netp network, 4.4 MB) and AI - precise (u2net, 168 MB) find the person or object on any background right on the computer - the model downloads once the first time, with progress and Cancel; without internet, Plain background (by the edges) works - the background by the color of the frame edges (the only mode in the browser).',
      'Layers: + Text, + Sticker, + Shape (Rectangle, Oval, Line, Arrow) and Draw (brush, each stroke is its own layer). Drag a layer right on the photo, wheel - bigger or smaller, Delete - remove; the list has Up, Down, Remove layer; a layer has color, Opacity, %, Tilt, °; text also has font, Bold, Italic, Outline, Background.',
      'The half-filled button (next to ↶ ↷) is Compare with the original: while you hold it, the photo is shown without edits.',
      'Export: Format JPG, PNG or WEBP, Quality (not for PNG), Size - As is, Upscale ×2 (in the desktop app with the AI upscale (Real-ESRGAN) box the network draws sharp details on the graphics card, the 43 MB model downloads on the first save; without it and in the browser - smooth enlargement) or a long side of 4096…800. JPG has no transparency - a removed background turns white. The Export JPG button saves the file (the browser downloads it, the desktop app puts it next to the photo).',
      'Batch…: the same edits (color, crop, rotation, effects, layers; not the heal spots) go to several photos - each one is saved like a single photo. The crop ratio holds on photos of any size.',
      'Keys: Ctrl+Z / Ctrl+Y - undo / redo (unlimited), Delete - remove the selected layer, Esc - drop the selection and the tool.',
    ] },
  ] },
  { id: 'ai', title: 'Offline AI', text: [
    'The AI button in the editor bar opens Offline AI on the right (in place of Properties). Everything runs on this computer, offline: video and sound go nowhere.',
    { list: [
      'Subtitles from speech (desktop app): FormatBox renders the sound of the whole edit and passes it to the free whisper.cpp. The lines land on a new caption track with the Subtitles style - edit them like any caption. Progress is on the button, with Stop next to it.',
      'whisper.cpp is not part of FormatBox. If it is missing, the panel says so: download whisper-bin-x64.zip from the whisper.cpp releases page on GitHub, unpack it and press Choose whisper-cli…. The path is remembered.',
      'Model is a ggml-*.bin file: FormatBox looks in .cache\\whisper in your profile and next to whisper-cli. base is faster, large-v3-turbo is more accurate but slower. Speech language: Detect or a language from the list.',
      'Split by scenes (in the video clip properties): the app looks through the clip frame by frame and cuts it where the shot changes - every scene becomes its own clip; steady motion and a smooth fade are not cut, scenes are at least 0.6 s. Everything runs on the computer, also in the browser; pressing again stops the search, Ctrl+Z gives the whole clip back.',
      'Frame by person (AI) (desktop app, video clip properties): the frame becomes vertical 9:16, the clip fills it and the "camera" follows the main subject - the u2netp network looks at the frame every 0.5 s, the path is smoothed, the frame edges never go empty. The model (4.4 MB) downloads on the first press; the result is clip position keyframes you can adjust; Ctrl+Z undoes it all.',
      'Cut pauses: quiet parts longer than the chosen length (Pauses longer than 0.4-1.5 s) are cut with a ripple, keeping 0.15 s of air at each edge. Silence is found by loudness, so it also works in the browser; pauses under loud music are not heard.',
      'Filler words (um, uh) - after Subtitles from speech, fillers (uh, um, er, hmm, э, ммм) are cut too. Word timing from whisper is approximate - check the result; Ctrl+Z brings everything back in one step.',
      'Speech text - edit by text: click a phrase to move the playhead there, ✕ Cut the phrase removes that part of the video (sound, captions and everything after it shift). If clips were moved after recognition, the panel asks to recognize again.',
      'Save SRT saves all captions as an .srt file (for YouTube and players); Open SRT adds lines from an .srt file on a new caption track.',
    ] },
  ] },
  { id: 'presets', title: 'Presets', text: [
    'Presets show up when files of one kind are selected. A preset sets the format and settings - you can adjust them in the panel.',
    { list: [
      'Video: "For phone" - MP4 up to 1280×720, audio 128 kbit/s; "Discord 10 MB" and "Email 20 MB" - MP4 compressed to that size; "Audio from video" - just the audio as MP3; "GIF" - a short animation 480×270, 12 frames per second.',
      'Audio: "MP3 192" - MP3 at 192 kbit/s; "CD 16 bit" - WAV 16 bit, 44.1 kHz, stereo, dithered; "NES sound" and "Game Boy sound" - sound like an old console (works for video too: its audio is taken).',
      'Pictures: "For the web" - WEBP up to 1920×1080 without EXIF; "Up to 1 MB" - JPG compressed to 1 MB; "ICO icon" - an icon with sizes 16-256 at once.',
      'Documents: "To PDF". Archives: "To ZIP". 3D: "STL, repaired" - STL with holes closed and normals fixed.',
    ] },
  ] },
  { id: 'video', title: 'Video', text: [
    'Reads MP4, MKV, WEBM, MOV, AVI, GIF, MPG, TS, FLV, WMV, 3GP. Saves to MP4, WEBM, MKV, MOV, AVI, GIF or audio only (MP3, WAV, FLAC, OGG, OPUS, M4A, AIFF).',
    { list: [
      '"At most, MB" - compress to a size: the bitrate is picked from the duration, with two passes. If the size cannot be reached, you get the error "Cannot squeeze to this size".',
      '"Pixels at most" - limit the resolution (640×360 ... 3840×2160 or your own number); proportions are kept.',
      '"Resize": "By percent" (the "Percent" field) or "Width and height" (the "Width", "Height" fields); with both sizes - "Fit": "Fit inside", "Fill and crop", "Stretch / squeeze".',
      '"Crop edges, %" - cut the frame on the left, top, right, bottom.',
      '"Part, seconds" - keep a piece from ... to ...; "Rotate", "Mirror left-right", "Mirror top-bottom".',
      '"Remove audio", "Speed" (slower or faster, audio too), "Frames per second", "Quality" (a slider; without "At most, MB").',
      'Join several videos - "Tools" menu → "Join videos" (select two videos or more with Ctrl+click).',
    ] },
    'The video can be watched below the settings. In the browser video is processed by ffmpeg.wasm: it loads once with the first video (31 MB, from the page itself). Very big files are too much for a browser - the app warns and suggests the desktop version.',
  ] },
  { id: 'audio', title: 'Audio', text: [
    'Reads MP3, WAV, FLAC, OGG, OPUS, M4A, AAC, AIFF, WMA. Saves to MP3, WAV, FLAC, OGG, OPUS, M4A, AIFF.',
    { list: [
      '"Audio bitrate, kbit/s" or "Quality" - for compressed formats; "At most, MB" - for MP3, OGG, OPUS, M4A (WAV and FLAC cannot be compressed to a size).',
      '"Bit depth" (8, 16, 24 bit, 32 bit float) and "Dither" (none, triangular TPDF, noise shaped) - for WAV, AIFF, FLAC.',
      '"Sample rate" (8-96 kHz), "Channels" (mono or stereo), "Part, seconds", "Speed".',
      '"Console sound": NES (8 bit), Game Boy, 16 bit (Sega/SNES) - the sound is made rough like an old console.',
      '"Replay on a console": melody, bass and drums are turned into notes and played again with square, triangle and noise, like the NES. The "Melody", "Bass", "Drums" boxes choose the voices. "Listen 10 s" - a trial piece before the full run.',
    ] },
  ] },
  { id: 'image', title: 'Pictures', text: [
    'Reads PNG, JPG, WEBP, AVIF, BMP, ICO, HEIC (iPhone photos), TIFF, SVG. Saves to PNG, JPG, WEBP, BMP, ICO and to AVIF - if the browser can save it.',
    { list: [
      '"At most, MB", "Pixels at most", "Resize", "Fit", "Crop edges, %", "Rotate", mirroring, "Quality" - as for video.',
      '"Remove EXIF and other details" - drop the location, camera model and so on (on by default).',
      '"Remove background" (for PNG, WEBP, AVIF, ICO): the background at the edges becomes transparent; "Background color match" - how far from the edge color still counts as background.',
      '"Watermark": "Text", "Opacity", "Tile" - repeat the mark over the whole picture.',
      '"Icon sizes" for ICO: boxes 16, 24, 32, 48, 64, 128, 256 - all go into one file.',
      'Below the settings is a "Preview" of the result with its size in bytes; "Original" unfolds the source to compare.',
    ] },
  ] },
  { id: 'to3d', title: 'Picture to 3D', text: [
    'For a picture, choose what to make in "3D from the picture", and the model format in "Convert to" (STL, 3MF, OBJ, PLY, GLB). The model is always closed - ready to print.',
    { list: [
      '"Flat lithophane", "Curved lithophane", "Cylinder night light" - light areas thinner, dark thicker; the picture shows against the light. Set "Width, mm", "Thinnest, mm", "Thickest, mm".',
      '"Relief from a height map" - light is higher, dark is lower.',
      '"Silhouette", "Keychain" (with a loop), "Sign", "Cookie cutter" (with a rim), "Stencil" - the outline of the picture is extruded to "Height, mm".',
      '"Color layers (filament change)" - 2-4 layers by height for filament changes, like HueForge (for relief, sign and silhouette).',
      'Separately: "Tools" menu → "Text to 3D" - a line of text (Cyrillic too) becomes solid letters of the given height.',
    ] },
  ] },
  { id: 'mesh', title: '3D models and G-code', text: [
    'Reads and saves STL (binary and text), OBJ, 3MF, PLY, GLB.',
    { list: [
      '"Repair the mesh" - close holes, turn normals outwards, drop extra shells and self-intersections.',
      '"Keep polygons, %" - simplify the model, the shape is kept.',
      '"File units" - mm, inches or cm: a model that came in inches gets the right size.',
      '"Filament", "Infill, %", "Price per kg" - below the model you see volume, size, weight, filament length and print cost (an estimate).',
      'Above the numbers is a picture of the model; the "Watertight" or "Has holes" line tells at once whether it is fit to print.',
      'G-code (GCODE): "Filament change at heights, mm" - comma separated, e.g. 2, 4.4; an M600 pause is inserted before those layers to change the color.',
    ] },
  ] },
  { id: 'docs', title: 'Documents', text: [
    'Reads PDF, DOCX, ODT, RTF, DOC, MD, HTML, TXT. Saves to PDF, DOCX, ODT, MD, HTML, TXT; RTF - only in the desktop app.',
    'In the browser documents are converted by a built-in module (text, headings, lists, tables, pictures). The desktop app hands the work to LibreOffice if it is installed - the layout is kept more exactly; the panel shows "LibreOffice: found" or "not found" with the "Get LibreOffice" and "Check again" buttons.',
  ] },
  { id: 'archives', title: 'Archives', text: [
    'Reads ZIP, 7Z, RAR, TAR, TAR.GZ (GZ), TAR.XZ (XZ), TAR.BZ2 (BZ2). Saves to ZIP, 7Z, TAR, TAR.GZ.',
    'The panel shows "Inside the archive": the files with sizes; "Extract all" takes the files out. To repack an archive, pick another format in "Convert to".',
  ] },
  { id: 'look', title: 'Look, themes and language', text: [
    'Theme and language are in the top bar and on the start screen: "Glass", "Formal", "Light", "Night", "Warm" (as in Paint Pro); Russian or English. The choice is remembered.',
    'Narrow window and phone: the queue and the panel stack, buttons wrap.',
  ] },
  { id: 'keys', title: 'Keys', text: [
    { keys: [
      ['Enter / Space', 'open or close the settings of a file in the queue (when it has focus)'],
      ['Ctrl + click', 'add a file to the selection or take it out'],
      ['Delete', 'remove the selected files from the queue (except running ones)'],
      ['Tab', 'go to the next button or field'],
      ['Esc', 'close the help or a dialog'],
      ['F1', 'open this help'],
      ['Space', 'video editor: play / pause'],
      ['S', 'video editor: split the clip under the mark (any keyboard layout)'],
      ['J / K / L', 'video editor: back / stop / forward; press J or L again - twice as fast (up to ×8)'],
      ['N', 'video editor: magnet on / off'],
      ['Ctrl + A / Esc', 'video editor: select all / clear the selection'],
      ['Ctrl + Z / Ctrl + Y', 'video editor: undo / redo'],
      ['Ctrl + S', 'video editor: save the project'],
      ['Ctrl + + / Ctrl + −', 'video editor: timeline zoom'],
      ['← / →', 'video editor: move time by 0.1 s (with Shift - 1 s)'],
      ['Home / End', 'video editor: to the start / to the end'],
    ] },
  ] },
  { id: 'faq', title: 'Questions', text: [
    { list: [
      'Are files uploaded? No. Everything is computed on your computer, even in the browser.',
      'Will the source file change? No, the result is always a new file.',
      'Why "Cannot squeeze to this size"? The size is too small for that length of video or audio: lower the resolution ("Pixels at most") or take a piece ("Part, seconds").',
      'Why does WAV have no "At most, MB"? WAV and FLAC are lossless, their size depends only on length, sample rate and bit depth. Pick MP3 or OGG.',
      'Why does GIF have no "At most, MB"? A GIF is fitted by pixels and frames per second.',
      'Why is AVIF missing from the list? Chromium (and the desktop app) cannot save AVIF; reading AVIF works.',
      'A big video does not go in the browser? The page has little memory - open it in the desktop app.',
    ] },
  ] },
];

export const HELP = { ru: RU, en: EN };

export function helpSections(lang) { return HELP[lang] || HELP.en; }

// Весь текст раздела одной строкой (для поиска в законах)
export function sectionText(s) {
  return [s.title, ...s.text.map((p) => (typeof p === 'string' ? p : p.list ? p.list.join(' ') : p.keys.map((k) => k.join(' ')).join(' ')))].join(' ');
}

export function helpText(lang) { return helpSections(lang).map(sectionText).join(' '); }
