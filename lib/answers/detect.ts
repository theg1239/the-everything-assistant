// Keep the registry out of plain replies, including a stream ending at the first "<".
export const hasAnswerTag = (text: string) => /^ {0,3}<\/?(?:[A-Z]|$)/m.test(text)
