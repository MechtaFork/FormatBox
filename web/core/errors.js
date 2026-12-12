// Ошибка задания словами для человека. Свои коды (err.<код> в переводе) показываются своим текстом; сообщение
// браузера или библиотеки (по-английски, «The source image could not be decoded.») - не сырьём, а понятным видом:
// 'broken' - файл повреждён или не того формата, 'failed' - остальное. Сырой текст остаётся в подсказке.
const BROKEN = /decod|corrupt|invalid|malformed|truncat|unexpected end|end of (file|data)|bad (header|magic|signature|file)|not a valid|unsupported (image|file|format)|unrecognized|signature/i;
export const errorKind = (msg) => (BROKEN.test(String(msg || '')) ? 'broken' : 'failed');
// Текст для окна: свой код - его перевод, иначе вид ('broken' / 'failed'). t - перевод программы.
export function errorText(t, msg) {
  const raw = String(msg || '');
  return raw && t(`err.${raw}`) !== `err.${raw}` ? t(`err.${raw}`) : t(`err.${errorKind(raw)}`);
}
