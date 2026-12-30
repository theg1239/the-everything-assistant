// Keep the registry out of plain replies, including a stream ending at the first "<".
export const answerStart = /^ {0,3}<\/?(?:[A-Z]|$)/m
export const hasAnswerTag = (text: string) => answerStart.test(text)
