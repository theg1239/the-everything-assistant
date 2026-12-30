const crypto = require('crypto')
const { readPlainTextStream, readUIStream } = require('./ui-stream')

class APIClient {
  constructor(baseUrl, apiKey) {
    this.baseUrl = baseUrl
    this.apiKey = apiKey
    this.signingSecret = process.env.MAIN_APP_SIGNING_SECRET || process.env.WA_SIGNING_SECRET
  }

  async sendChatRequest(userQuestion, userContext = {}, conversationHistory = []) {
    try {
      const messages = []

      const recentHistory = conversationHistory.slice(-5)
      for (const historyItem of recentHistory) {
        messages.push({
          role: historyItem.role,
          content: historyItem.content,
          id: `wa-history-${historyItem.timestamp}-${Math.random().toString(36).slice(2, 8)}`,
        })
      }

      messages.push({
        role: 'user',
        content: userQuestion,
        id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
      })

      console.log(
        `Sending ${messages.length} messages (${recentHistory.length} history + 1 current)`
      )

      const body = JSON.stringify({
        messages,
        source: 'whatsapp',
        userContext,
      })

      const timestamp = Date.now().toString()
      const signature =
        this.signingSecret && userContext.phoneNumber
          ? crypto
              .createHmac('sha256', this.signingSecret)
              .update(`${timestamp}.${body}`)
              .digest('hex')
          : undefined

      const requestInit = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, text/plain',
          'X-WABA-UI-STREAM': '1',
          Authorization: `Bearer ${this.apiKey}`,
          'User-Agent': 'WhatsApp-Bot-Service/1.0.0',
        },
        body,
        signal: AbortSignal.timeout(30000),
      }

      if (signature) {
        requestInit.headers['X-WA-Timestamp'] = timestamp
        requestInit.headers['X-WA-Signature'] = signature
        requestInit.headers['X-WA-Phone'] = userContext.phoneNumber
      }

      const response = await fetch(`${this.baseUrl}/api/whatsapp-bot`, requestInit)

      if (!response.ok) {
        throw new Error(`API request failed: ${response.status} ${response.statusText}`)
      }

      const result = await this.parseStreamingResponse(response)

      if (
        (!result.text || result.text.includes("couldn't generate a proper response")) &&
        recentHistory.length > 0
      ) {
        console.log('Retrying request without conversation history...')
        return await this.sendChatRequest(userQuestion, userContext, [])
      }

      return result
    } catch (error) {
      console.error('API request failed:', error)
      throw error
    }
  }

  async parseStreamingResponse(response) {
    try {
      const contentType = (response.headers.get('content-type') || '').toLowerCase()
      if (contentType.includes('text/event-stream')) {
        const parsed = await readUIStream(response.body)
        return {
          text:
            parsed.text ||
            "I received your message but couldn't generate a proper response. Please try again.",
          reasoning: parsed.reasoning || '',
          toolResults: parsed.toolResults || [],
          error: parsed.error || null,
        }
      }

      const plainText = await readPlainTextStream(response.body)
      return {
        text:
          plainText ||
          "I received your message but couldn't generate a proper response. Please try again.",
        reasoning: '',
        toolResults: [],
        error: null,
      }
    } catch (error) {
      console.error('Failed to parse streaming response:', error)
      return {
        text: 'Sorry, I encountered an error processing your request. Please try again later.',
        reasoning: '',
        toolResults: [],
        error: error.message,
      }
    }
  }

  async healthCheck() {
    try {
      const response = await fetch(`${this.baseUrl}/api/whatsapp-bot`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'User-Agent': 'WhatsApp-Bot-Service/1.0.0',
        },
        signal: AbortSignal.timeout(5000),
      })

      return response.ok
    } catch (error) {
      console.error('Health check failed:', error)
      return false
    }
  }

  async sendFeedback(interactionId, feedback) {
    try {
      const response = await fetch(`${this.baseUrl}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
          'User-Agent': 'WhatsApp-Bot-Service/1.0.0',
        },
        body: JSON.stringify({
          interactionId,
          feedback,
          source: 'whatsapp',
        }),
        signal: AbortSignal.timeout(10000),
      })

      return response.ok
    } catch (error) {
      console.error('Failed to send feedback:', error)
      return false
    }
  }
}

module.exports = APIClient
