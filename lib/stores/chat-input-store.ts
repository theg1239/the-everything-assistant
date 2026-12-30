import { createStore, type StoreApi } from 'zustand/vanilla'

export interface ChatInputState {
  input: string
  setInput: (value: string) => void
}

export type ChatInputStore = StoreApi<ChatInputState>

export const CHAT_COMPOSER_INPUT_ID = 'chat-composer-input'

export const createChatInputStore = (initialInput = ''): ChatInputStore =>
  createStore<ChatInputState>()(set => ({
    input: initialInput,
    setInput: input => set({ input }),
  }))

export function syncChatDraft(
  store: ChatInputStore,
  key: string,
  sending: () => boolean,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  asked?: string
) {
  function save({ input }: ChatInputState) {
    try {
      if (input) storage.setItem(key, input)
      else if (!sending()) storage.removeItem(key)
    } catch {}
  }

  const state = store.getState()
  if (state.input) save(state)
  else {
    const draft = storage.getItem(key)
    if (draft && draft === asked) storage.removeItem(key)
    else if (draft) state.setInput(draft)
  }
  return store.subscribe(save)
}
