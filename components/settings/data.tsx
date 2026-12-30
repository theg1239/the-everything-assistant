'use client'

import { useState } from 'react'
import { Archive, Loader2, Trash2 } from 'lucide-react'
import { readJson } from '@/lib/http'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import {
  chatBulkActionResponseSchema,
  chatSummariesResponseSchema,
  type ChatSummary,
} from '@/types/api/chats'

export default function DataSettings({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [isArchiving, setIsArchiving] = useState(false)
  const [showArchivedChats, setShowArchivedChats] = useState(false)
  const [archivedChats, setArchivedChats] = useState<ChatSummary[]>([])
  const [loadingArchived, setLoadingArchived] = useState(false)
  const [restoringChats, setRestoringChats] = useState<Set<string>>(new Set())
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [confirmDeleteArchived, setConfirmDeleteArchived] = useState(false)
  const [isDeletingArchived, setIsDeletingArchived] = useState(false)
  const handleDeleteAllChats = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      setTimeout(() => setConfirmDelete(false), 3000)
      return
    }

    setIsDeleting(true)
    setConfirmDelete(false)
    try {
      const response = await fetch('/api/chats?action=delete-all', {
        method: 'DELETE',
      })
      if (response.ok) {
        const result = await readJson(response, chatBulkActionResponseSchema)
        window.dispatchEvent(new CustomEvent('chatsDeleted', { detail: result }))
        toast.success(`${result.count} chats deleted successfully`)
        onOpenChange(false)
      } else {
        throw new Error('Failed to delete chats')
      }
    } catch (error) {
      console.error('Error deleting chats:', error)
      toast.error('Failed to delete chats. Please try again.')
    } finally {
      setIsDeleting(false)
    }
  }
  const handleArchiveAllChats = async () => {
    if (!confirmArchive) {
      setConfirmArchive(true)
      setTimeout(() => setConfirmArchive(false), 3000)
      return
    }

    setIsArchiving(true)
    setConfirmArchive(false)
    try {
      const response = await fetch('/api/chats?action=archive-all', {
        method: 'PATCH',
      })
      if (response.ok) {
        const result = await readJson(response, chatBulkActionResponseSchema)
        window.dispatchEvent(new CustomEvent('chatsArchived', { detail: result }))
        toast.success(`${result.count} chats archived successfully`)
        onOpenChange(false)
      } else {
        throw new Error('Failed to archive chats')
      }
    } catch (error) {
      console.error('Error archiving chats:', error)
      toast.error('Failed to archive chats. Please try again.')
    } finally {
      setIsArchiving(false)
    }
  }

  const handleManageArchivedChats = async () => {
    setShowArchivedChats(true)
    setLoadingArchived(true)

    try {
      const response = await fetch('/api/chats?archived=true&limit=50')
      if (response.ok) {
        const chats = await readJson(response, chatSummariesResponseSchema)
        setArchivedChats(chats)
      }
    } catch (error) {
      console.error('Error fetching archived chats:', error)
    } finally {
      setLoadingArchived(false)
    }
  }
  const handleRestoreChat = async (chatId: string) => {
    setRestoringChats(prev => new Set([...prev, chatId]))
    try {
      const response = await fetch(`/api/chats/${chatId}?action=restore`, {
        method: 'PATCH',
      })

      if (response.ok) {
        setArchivedChats(prev => prev.filter(chat => chat.id !== chatId))
        window.dispatchEvent(new CustomEvent('chatsArchived'))
        toast.success('Chat restored successfully')
      } else {
        throw new Error('Failed to restore chat')
      }
    } catch (error) {
      console.error('Error restoring chat:', error)
      toast.error('Failed to restore chat. Please try again.')
    } finally {
      setRestoringChats(prev => {
        const newSet = new Set(prev)
        newSet.delete(chatId)
        return newSet
      })
    }
  }

  const handleDeleteAllArchivedChats = async () => {
    if (!confirmDeleteArchived) {
      setConfirmDeleteArchived(true)
      setTimeout(() => setConfirmDeleteArchived(false), 3000)
      return
    }

    setIsDeletingArchived(true)
    setConfirmDeleteArchived(false)
    try {
      const response = await fetch('/api/chats?action=delete-archived', {
        method: 'DELETE',
      })
      if (response.ok) {
        const result = await readJson(response, chatBulkActionResponseSchema)
        setArchivedChats([])
        toast.success(`${result.count} archived chats deleted successfully`)
      } else {
        throw new Error('Failed to delete archived chats')
      }
    } catch (error) {
      console.error('Error deleting archived chats:', error)
      toast.error('Failed to delete archived chats. Please try again.')
    } finally {
      setIsDeletingArchived(false)
    }
  }

  return (
    <div className={cn('space-y-6', showArchivedChats && 'h-full flex flex-col')}>
      <div className={showArchivedChats ? 'flex-1 flex flex-col' : ''}>
        <h3 className="text-lg md:text-xl font-semibold mb-4">data controls</h3>
        <div className={cn('space-y-4', showArchivedChats && 'flex-1 flex flex-col')}>
          {!showArchivedChats ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
                <div className="flex items-start sm:items-center gap-3">
                  <Archive className="w-4 h-4 flex-shrink-0 mt-0.5 sm:mt-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm md:text-base">archived chats</p>
                    <p className="text-xs md:text-sm text-muted-foreground">
                      manage your archived conversations
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleManageArchivedChats}
                  className="w-full sm:w-auto flex-shrink-0"
                >
                  manage
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-border">
                <div className="flex items-start sm:items-center gap-3">
                  <Archive className="w-4 h-4 flex-shrink-0 mt-0.5 sm:mt-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm md:text-base">archive all chats</p>
                    <p className="text-xs md:text-sm text-muted-foreground">
                      move all conversations to archive
                    </p>
                  </div>
                </div>{' '}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleArchiveAllChats}
                  disabled={isArchiving}
                  className={cn(
                    'w-full sm:w-auto flex-shrink-0',
                    confirmArchive ? 'bg-orange-500/10 border-orange-500/30 text-orange-600' : ''
                  )}
                >
                  {isArchiving ? (
                    <>
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                      archiving...
                    </>
                  ) : confirmArchive ? (
                    'confirm?'
                  ) : (
                    'archive all'
                  )}
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-lg border border-destructive/20">
                <div className="flex items-start sm:items-center gap-3">
                  <Trash2 className="w-4 h-4 text-destructive flex-shrink-0 mt-0.5 sm:mt-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm md:text-base">delete all chats</p>
                    <p className="text-xs md:text-sm text-muted-foreground">
                      permanently delete all conversations
                    </p>
                  </div>
                </div>{' '}
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleDeleteAllChats}
                  disabled={isDeleting}
                  className={cn(
                    'w-full sm:w-auto flex-shrink-0',
                    confirmDelete ? 'bg-red-600 hover:bg-red-700' : ''
                  )}
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                      deleting...
                    </>
                  ) : confirmDelete ? (
                    'confirm?'
                  ) : (
                    'delete all'
                  )}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-col h-full space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border">
                <h4 className="font-medium text-lg">archived chats</h4>
                <div className="flex gap-2">
                  {archivedChats.length > 0 && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={handleDeleteAllArchivedChats}
                      disabled={isDeletingArchived}
                      className={cn(
                        'flex-shrink-0',
                        confirmDeleteArchived ? 'bg-red-600 hover:bg-red-700' : ''
                      )}
                    >
                      {isDeletingArchived ? (
                        <>
                          <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                          deleting...
                        </>
                      ) : confirmDeleteArchived ? (
                        'confirm delete all?'
                      ) : (
                        <>
                          <Trash2 className="w-3 h-3 mr-1" />
                          delete all
                        </>
                      )}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowArchivedChats(false)}
                    className="flex-shrink-0"
                  >
                    back
                  </Button>
                </div>
              </div>

              {loadingArchived ? (
                <div className="flex items-center justify-center flex-1 min-h-[200px]">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
              ) : archivedChats.length === 0 ? (
                <div className="flex items-center justify-center flex-1 min-h-[200px] text-muted-foreground">
                  <div className="text-center">
                    <Archive className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p className="font-medium mb-1 text-sm md:text-base">no archived chats found</p>
                    <p className="text-xs md:text-sm">archived conversations will appear here</p>
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
                  <div className="grid gap-2">
                    {archivedChats.map(chat => (
                      <div
                        key={chat.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-lg border border-border hover:bg-muted/30 transition-colors"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate text-sm md:text-base mb-1">
                            {chat.title}
                          </p>
                          <div className="flex items-center gap-4 text-xs md:text-sm text-muted-foreground">
                            <span>Created: {new Date(chat.createdAt).toLocaleDateString()}</span>
                            <span>Archived: {new Date(chat.updatedAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRestoreChat(chat.id)}
                          disabled={restoringChats.has(chat.id)}
                          className="w-full sm:w-auto flex-shrink-0"
                        >
                          {restoringChats.has(chat.id) ? (
                            <>
                              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                              restoring...
                            </>
                          ) : (
                            'restore'
                          )}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
