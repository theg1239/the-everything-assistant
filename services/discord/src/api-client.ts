import { readPlainTextStream, readUIStream } from './ui-stream'

interface ConversationHistory {
  role: 'user' | 'assistant'
  content: string
  timestamp: number
}

interface APIResponse {
  text: string
  reasoning?: string
  toolResults: unknown[]
  error?: string
}

export interface UserContext {
  source?: string
  userId?: string
  username?: string
  channelId?: string
  guildId?: string
}

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

class APIClient {
  private baseUrl: string
  private apiKey: string

  constructor(baseUrl: string, apiKey: string) {
    this.baseUrl = baseUrl
    this.apiKey = apiKey
  }

  async sendChatRequest(
    userQuestion: string,
    userContext: UserContext = {},
    conversationHistory: ConversationHistory[] = []
  ): Promise<APIResponse> {
    try {
      console.log(`sending message: ${userQuestion.substring(0, 50)}...`)

      const requestBody = {
        message: userQuestion,
        source: 'discord',
        userId: userContext.userId,
        userContext: {
          username: userContext.username,
          channelId: userContext.channelId,
          guildId: userContext.guildId,
        },
        conversationHistory: conversationHistory.slice(-5).map(msg => ({
          role: msg.role,
          content: msg.content,
          timestamp: msg.timestamp,
        })),
      }

      console.log(`sending discord request with ${conversationHistory.length} history messages`)

      const response = await fetch(`${this.baseUrl}/api/whatsapp-bot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, text/plain',
          'X-WABA-UI-STREAM': '1',
          Authorization: `Bearer ${this.apiKey}`,
          'User-Agent': 'the-everything-assistant-bot/1.0.0',
        },
        body: JSON.stringify(requestBody),
      })

      if (!response.ok) {
        throw new Error(`API request failed: ${response.status} ${response.statusText}`)
      }

      const result = await this.parseStreamingResponse(response)

      if (
        (!result.text || result.text.includes("couldn't generate a proper response")) &&
        conversationHistory.length > 0
      ) {
        console.log('retrying request without conversation history...')
        return await this.sendChatRequest(userQuestion, userContext, [])
      }
      return result
    } catch (error) {
      console.error('API request failed:', error)
      throw error
    }
  }

  private async parseStreamingResponse(response: Response): Promise<APIResponse> {
    try {
      const contentType = (response.headers.get('content-type') || '').toLowerCase()
      if (contentType.includes('text/event-stream')) {
        const parsed = await readUIStream(response.body)
        return {
          text:
            parsed.text ||
            "I received your message but couldn't generate a proper response. Please try again.",
          reasoning: parsed.reasoning,
          toolResults: parsed.toolResults,
          error: parsed.error,
        }
      }

      const plainText = await readPlainTextStream(response.body)
      return {
        text:
          plainText ||
          "I received your message but couldn't generate a proper response. Please try again.",
        reasoning: '',
        toolResults: [],
        error: undefined,
      }
    } catch (error) {
      console.error('Failed to parse streaming response:', error)
      return {
        text: 'Sorry, I encountered an error processing your request. Please try again later.',
        reasoning: '',
        toolResults: [],
        error: errorMessage(error),
      }
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/whatsapp-bot`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'User-Agent': 'the-everything-assistant-bot/1.0.0',
        },
      })

      return response.ok
    } catch (error) {
      console.error('Health check failed:', error)
      return false
    }
  }

  async sendFeedback(interactionId: string, feedback: unknown): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
          'User-Agent': 'the-everything-assistant-bot/1.0.0',
        },
        body: JSON.stringify({
          interactionId,
          feedback,
          source: 'discord',
        }),
      })

      return response.ok
    } catch (error) {
      console.error('Failed to send feedback:', error)
      return false
    }
  }
}

export default APIClient
