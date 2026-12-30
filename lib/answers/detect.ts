export const answerStart = /^ {0,3}<\/?(?:[A-Z]|$)/m
export const hasAnswerTag = (text: string) => answerStart.test(text)
