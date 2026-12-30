import * as z from 'zod'

export const broadcastSlideSchema = z.object({
  title: z.string().min(1, 'Slide title is required'),
  text: z.string().min(1, 'Slide text is required'),
  image: z.string().min(1, 'Slide image is required'),
})

export type BroadcastSlide = z.infer<typeof broadcastSlideSchema>

export const broadcastSlidesSchema = z.array(broadcastSlideSchema)

export const broadcastPayloadSchema = z.object({
  slides: broadcastSlidesSchema.min(1, 'At least one slide is required').max(20),
})

export type BroadcastPayload = z.infer<typeof broadcastPayloadSchema>

export const broadcastUpdateSchema = broadcastPayloadSchema.extend({
  id: z.string().min(1, 'Broadcast ID is required').max(128),
})

export type BroadcastUpdatePayload = z.infer<typeof broadcastUpdateSchema>

export const broadcastDeleteSchema = z.object({
  id: z.string().min(1, 'Broadcast ID is required').max(128),
})

export type BroadcastDeletePayload = z.infer<typeof broadcastDeleteSchema>

export type LatestBroadcastResponse = BroadcastPayload & {
  id: string
  createdAt: string
}

export type PastBroadcast = LatestBroadcastResponse & { sentBy: string }
