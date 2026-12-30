export const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export const isOldWord = ({ name, type }: { name: string; type: string }) =>
  /\.doc$/i.test(name) || type === 'application/msword'

export const isWord = ({ name, type }: { name: string; type: string }) =>
  /\.docx$/i.test(name) || type === WORD
