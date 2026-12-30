'use client'

import { useState, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { useSession } from 'next-auth/react'
import { useDashboard } from './use-dashboard'
import { resetUserLimits } from '@/app/actions/admin'
import { sendBroadcast, updateBroadcast, deleteBroadcast } from '@/app/actions/broadcast'
import { motion } from 'framer-motion'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import SystemHealth from './components/system-health'
import MgmtLayout from './components/mgmt-layout'
import MgmtTabBar from './components/mgmt-tabbar'
import Overview from './components/overview'

import { BroadcastDialog } from '@/components/broadcast-dialog'
import type { BroadcastSlide, PastBroadcast, LatestBroadcastResponse } from '@/types/api/broadcast'
import {
  errorMessage,
  type BroadcastSlideField,
  type Dashboard,
  type History,
  type MgmtTab,
  type MgmtUser,
} from './types'

const TokenUsage = dynamic(() => import('./components/token-usage'))
const UsersList = dynamic(() => import('./components/users-list'))
const UserMessages = dynamic(() => import('./components/user-messages'))
const MessagesViewerDialog = dynamic(() => import('./components/messages-viewer'))
const SystemStatistics = dynamic(() => import('./components/system-statistics'))
const BroadcastForm = dynamic(() => import('./components/broadcast-form'))
const PastBroadcasts = dynamic(() => import('./components/past-broadcasts'))
const UserRateLimiting = dynamic(() => import('./components/user-rate-limiting'))

const emptySlide = (): BroadcastSlide => ({ title: '', text: '', image: '' })

interface Props {
  actorId: string
  email: string
  initial: Dashboard & { history: History }
  broadcasts: LatestBroadcastResponse[]
}

export default function ManagementClient({ actorId, email, initial, broadcasts }: Props) {
  const { data: session } = useSession()
  const authorized = session?.user?.id === actorId && session?.user?.email === email
  const [loading, setLoading] = useState(false)
  const [broadcastSlides, setBroadcastSlides] = useState<BroadcastSlide[]>([emptySlide()])
  const [pastBroadcasts, setPastBroadcasts] = useState<PastBroadcast[]>(() =>
    broadcasts.map(row => ({ ...row, sentBy: email }))
  )
  const [editingBroadcast, setEditingBroadcast] = useState<string | null>(null)
  const [editSlides, setEditSlides] = useState<BroadcastSlide[]>([])
  const [showPreview, setShowPreview] = useState(false)
  const [showEditPreview, setShowEditPreview] = useState(false)
  const [usageOpen, setUsageOpen] = useState(true)
  const [viewerChat, setViewerChat] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<MgmtTab>('overview')
  const [resettingUserId, setResettingUserId] = useState<string | null>(null)

  const {
    data: dashboard,
    error,
    denied,
  } = useDashboard(initial, activeTab === 'tokens' || activeTab === 'stats', authorized)
  const { status: data, history, details, ...live } = dashboard
  const stats = { ...live, toolCallStats: details?.toolCallStats ?? [], detailedStats: details }
  const usage = { ...live, ...history, detailedStats: details }
  const [selectedUser, setSelectedUser] = useState<MgmtUser | null>(null)
  const [usersOpen, setUsersOpen] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const isMobile = window.matchMedia && window.matchMedia('(max-width: 768px)').matches
      setUsageOpen(!isMobile)
    }
  }, [])

  const updateSlide = (
    slides: BroadcastSlide[],
    index: number,
    field: BroadcastSlideField,
    value: string
  ): BroadcastSlide[] =>
    slides.map((slide, i) => (i === index ? { ...slide, [field]: value } : slide))

  const handleSlideChange = (index: number, field: BroadcastSlideField, value: string) => {
    setBroadcastSlides(updateSlide(broadcastSlides, index, field, value))
  }

  const addSlide = () => {
    setBroadcastSlides([...broadcastSlides, emptySlide()])
  }

  const removeSlide = (index: number) => {
    if (broadcastSlides.length > 1) {
      const newSlides = broadcastSlides.filter((_, i) => i !== index)
      setBroadcastSlides(newSlides)
    }
  }

  const handleSendBroadcast = async () => {
    setLoading(true)
    try {
      const result = await sendBroadcast({ slides: broadcastSlides })
      if (!result.ok) throw new Error('Broadcast failed')
      setPastBroadcasts(prev => [{ ...result.data, sentBy: email }, ...prev].slice(0, 50))
      toast.success('Broadcast sent')
      setBroadcastSlides([emptySlide()])
    } catch (err) {
      toast.error(errorMessage(err, 'Broadcast failed'))
    } finally {
      setLoading(false)
    }
  }

  const handleEditBroadcast = (broadcast: PastBroadcast) => {
    setEditingBroadcast(broadcast.id)
    setEditSlides([...broadcast.slides])
  }

  const handleSaveEditedBroadcast = async () => {
    if (!editingBroadcast) return
    setLoading(true)
    try {
      const result = await updateBroadcast({ id: editingBroadcast, slides: editSlides })
      if (!result.ok) throw new Error('Failed to update broadcast')
      setPastBroadcasts(prev =>
        prev.map(row => (row.id === editingBroadcast ? { ...result.data, sentBy: email } : row))
      )
      toast.success('Broadcast updated successfully')
      setEditingBroadcast(null)
      setEditSlides([])
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update broadcast'))
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteBroadcast = async (id: string) => {
    if (!confirm('Are you sure you want to delete this broadcast? This action cannot be undone.')) {
      return
    }
    setLoading(true)
    try {
      const result = await deleteBroadcast({ id })
      if (!result.ok) throw new Error('Failed to delete broadcast')
      setPastBroadcasts(prev => prev.filter(row => row.id !== id))
      toast.success('Broadcast deleted successfully')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete broadcast'))
    } finally {
      setLoading(false)
    }
  }

  const handleEditSlideChange = (index: number, field: BroadcastSlideField, value: string) => {
    setEditSlides(updateSlide(editSlides, index, field, value))
  }

  const addEditSlide = () => {
    setEditSlides([...editSlides, emptySlide()])
  }

  const removeEditSlide = (index: number) => {
    if (editSlides.length > 1) {
      const newSlides = editSlides.filter((_, i) => i !== index)
      setEditSlides(newSlides)
    }
  }

  const handleResetUserRateLimits = async (user: MgmtUser) => {
    const label = user.email || user.name || user.id
    if (!confirm(`Reset rate limits for ${label}?`)) return
    setResettingUserId(user.id)
    try {
      const result = await resetUserLimits(user.id)
      if (!result.ok) throw new Error('Failed to reset rate limits')
      toast.success('User rate limits reset')
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to reset rate limits'))
    } finally {
      setResettingUserId(null)
    }
  }

  if (!authorized || denied) return <p>Admin access required.</p>

  return (
    <MgmtLayout
      title="mgmt"
      subtitle="monitor system health, tokens, broadcasts, and users"
      nav={<MgmtTabBar active={activeTab} onChange={setActiveTab} />}
    >
      {error && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <div className="rounded-lg bg-destructive/10 backdrop-blur-sm border border-destructive/20 p-4">
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              <span className="font-medium">error: {error}</span>
            </div>
          </div>
        </motion.div>
      )}

      <div className="space-y-6">
        {viewerChat && (
          <MessagesViewerDialog chatId={viewerChat} onClose={() => setViewerChat(null)} />
        )}

        {activeTab === 'overview' && (
          <div className="space-y-6">
            <SystemHealth data={data} />
            <Overview stats={stats} usage={usage} />
          </div>
        )}

        {activeTab === 'tokens' && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
          >
            <TokenUsage
              usage={usage}
              usageOpen={usageOpen}
              setUsageOpen={setUsageOpen}
              openMessagesViewer={setViewerChat}
            />
          </motion.div>
        )}

        {activeTab === 'broadcasts' && (
          <div className="space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
            >
              <BroadcastForm
                broadcastSlides={broadcastSlides}
                handleSlideChange={handleSlideChange}
                addSlide={addSlide}
                removeSlide={removeSlide}
                setShowPreview={setShowPreview}
                handleSendBroadcast={handleSendBroadcast}
                loading={loading}
              />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
            >
              <PastBroadcasts
                pastBroadcasts={pastBroadcasts}
                editingBroadcast={editingBroadcast}
                setEditingBroadcast={setEditingBroadcast}
                editSlides={editSlides}
                setEditSlides={setEditSlides}
                handleEditBroadcast={handleEditBroadcast}
                handleDeleteBroadcast={handleDeleteBroadcast}
                handleEditSlideChange={handleEditSlideChange}
                addEditSlide={addEditSlide}
                removeEditSlide={removeEditSlide}
                showEditPreview={showEditPreview}
                setShowEditPreview={setShowEditPreview}
                handleSaveEditedBroadcast={handleSaveEditedBroadcast}
                loading={loading}
              />
            </motion.div>
          </div>
        )}

        {activeTab === 'stats' && stats && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
          >
            {details ? (
              <SystemStatistics stats={stats} />
            ) : (
              <Loader2 aria-label="Loading stats" className="animate-spin" />
            )}
          </motion.div>
        )}

        {activeTab === 'users' && (
          <div className="space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
            >
              <UserRateLimiting data={data} />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18 }}
            >
              <div className="rounded-lg border border-border/20 p-4 bg-black/10">
                <h3 className="lowercase font-medium mb-2">users</h3>
                <UsersList
                  onSelectUser={u => {
                    setSelectedUser(u)
                    setUsersOpen(true)
                  }}
                  onResetRateLimits={handleResetUserRateLimits}
                  resettingUserId={resettingUserId}
                />
              </div>
            </motion.div>

            {usersOpen && selectedUser && (
              <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4">
                <div
                  className="absolute inset-0 bg-black/50"
                  onClick={() => {
                    setUsersOpen(false)
                    setSelectedUser(null)
                  }}
                />
                <div className="relative w-full max-w-3xl bg-background rounded-lg p-4">
                  <UserMessages
                    user={selectedUser}
                    onClose={() => {
                      setUsersOpen(false)
                      setSelectedUser(null)
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <BroadcastDialog
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        payload={{
          slides:
            broadcastSlides.filter(
              slide => slide.title.trim() || slide.text.trim() || slide.image.trim()
            ).length > 0
              ? broadcastSlides.filter(
                  slide => slide.title.trim() || slide.text.trim() || slide.image.trim()
                )
              : [
                  {
                    title: 'Preview',
                    text: 'No content to preview yet. Add a title, text, or image to see the preview.',
                    image: '/onboarding-artwork/artwork.webp',
                  },
                ],
        }}
      />

      <BroadcastDialog
        isOpen={showEditPreview}
        onClose={() => setShowEditPreview(false)}
        payload={{
          slides:
            editSlides.filter(
              slide => slide.title.trim() || slide.text.trim() || slide.image.trim()
            ).length > 0
              ? editSlides.filter(
                  slide => slide.title.trim() || slide.text.trim() || slide.image.trim()
                )
              : [
                  {
                    title: 'Preview',
                    text: 'No content to preview yet. Add a title, text, or image to see the preview.',
                    image: '/onboarding-artwork/artwork.webp',
                  },
                ],
        }}
      />
    </MgmtLayout>
  )
}
