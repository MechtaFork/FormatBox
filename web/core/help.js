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
    { list: [
      'Нажмите «Добавить файлы» или перетащите файлы прямо в окно - на стартовом экране, на рамку или в любое место. Можно сразу несколько.',
      'Файлы встают в «Очередь» слева. Щелчок по файлу выбирает его, Ctrl+щелчок - добавляет ещё один к выбору (так настраиваются сразу несколько файлов одного вида).',
      'Справа панель настроек выбранного файла: в поле «Во что» выберите формат результата, ниже - его настройки. Изменение применяется ко всем выбранным файлам одного вида.',
      'Над очередью - «Готовые наборы»: один щелчок ставит формат и настройки под задачу.',
      'Кнопка «Начать» в панели запускает выбранные файлы, «Начать всё» внизу - все файлы очереди по порядку. Полоска показывает ход работы.',
      '«Отменить» у файла или «Отменить всё» внизу останавливают работу. «Убрать» удаляет файл из очереди, «Убрать готовые» - все готовые, отменённые и с ошибкой.',
      'Готово: в браузере появится кнопка «Скачать», в программе для ПК - «Показать в папке».',
    ] },
    'Куда кладётся результат. В браузере - скачивание (папку загрузок выбирает браузер). В программе для ПК - «Рядом с файлом» с тем же именем и новым расширением; кнопка «Выбрать папку…» направляет всё в одну папку. Имена не перетираются: если такой файл уже есть, к имени добавляется номер.',
    'Логотип FormatBox в верхней строке возвращает на стартовый экран, очередь при этом сохраняется.',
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
      ['Enter / пробел', 'выбрать файл в очереди (когда он в фокусе)'],
      ['Ctrl + щелчок', 'добавить файл к выбору или убрать из него'],
      ['Delete', 'убрать выбранные файлы из очереди (кроме идущих)'],
      ['Tab', 'перейти к следующей кнопке или полю'],
      ['Esc', 'закрыть справку или окно'],
      ['F1', 'открыть эту справку'],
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
    { list: [
      'Press "Add files" or drop files right into the window - on the start screen, on the frame or anywhere. Several at once are fine.',
      'Files go to the "Queue" on the left. A click selects a file, Ctrl+click adds one more to the selection (this way several files of one kind are set up together).',
      'On the right is the settings panel of the selected file: pick the result format in "Convert to", its settings are below. A change applies to all selected files of one kind.',
      'Above the queue are "Presets": one click sets the format and settings for a task.',
      'The "Start" button in the panel runs the selected files, "Start all" at the bottom runs the whole queue in order. A bar shows the progress.',
      '"Cancel" on a file or "Cancel all" at the bottom stop the work. "Remove" takes a file out of the queue, "Clear finished" - all finished, canceled and failed ones.',
      'Done: in the browser a "Download" button appears, in the desktop app - "Show in folder".',
    ] },
    'Where the result goes. In the browser - a download (the browser chooses the downloads folder). In the desktop app - "Next to the file" with the same name and a new extension; "Choose folder…" sends everything to one folder. Names are never overwritten: if such a file exists, a number is added.',
    'The FormatBox logo in the top bar returns to the start screen, the queue is kept.',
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
      ['Enter / Space', 'select a file in the queue (when it has focus)'],
      ['Ctrl + click', 'add a file to the selection or take it out'],
      ['Delete', 'remove the selected files from the queue (except running ones)'],
      ['Tab', 'go to the next button or field'],
      ['Esc', 'close the help or a dialog'],
      ['F1', 'open this help'],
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
